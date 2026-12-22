-- Apply in a staging copy first. Existing CDC/CDA tables remain unchanged.
begin;
create table public.cdc_workspace_members (
  cdc_id uuid not null references public.cdcs(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('admin','chairman','secretary','treasurer','financial_secretary','pro','executive')),
  primary key (cdc_id,user_id)
);
create table public.cdc_workspace_records (
  id uuid primary key default gen_random_uuid(),
  cdc_id uuid not null references public.cdcs(id),
  cda_id uuid references public.cdas(id),
  kind text not null check (kind in ('project','document','complaint','levy','payment','expense','meeting','notice','discussion','reply','notification')),
  title text not null check (length(title) between 1 and 200),
  details jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','active','closed','sent')),
  created_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.cdc_workspace_records(cdc_id,kind,created_at desc);
create table public.cdc_workspace_audit (
  id bigint generated always as identity primary key,
  cdc_id uuid not null references public.cdcs(id),
  record_id uuid,
  actor uuid not null references auth.users(id),
  action text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.cdc_workspace_audit(cdc_id,created_at desc);
alter table public.cdc_workspace_members enable row level security;
alter table public.cdc_workspace_records enable row level security;
alter table public.cdc_workspace_audit enable row level security;
revoke all on public.cdc_workspace_members, public.cdc_workspace_records, public.cdc_workspace_audit from anon, authenticated;
grant select on public.cdc_workspace_members, public.cdc_workspace_records, public.cdc_workspace_audit to authenticated;

create function public.cdc_ws_role(p_cdc uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.cdc_workspace_members where cdc_id=p_cdc and user_id=auth.uid()
$$;
create function public.cdc_ws_can_write(p_role text,p_kind text) returns boolean
language sql immutable set search_path = '' as $$
 select coalesce(p_role='admin' or case
 when p_kind in ('levy','payment','expense') then p_role in ('treasurer','financial_secretary')
 when p_kind in ('meeting','document') then p_role='secretary'
 when p_kind in ('notice','notification') then p_role in ('pro','secretary','financial_secretary')
 when p_kind in ('project','complaint') then p_role in ('chairman','secretary')
 when p_kind in ('discussion','reply') then p_role in ('chairman','secretary','treasurer','financial_secretary','pro','executive')
 else false end,false)
$$;
create function public.cdc_ws_can_read(p_role text,p_kind text) returns boolean
language sql immutable set search_path = '' as $$
 select p_role is not null and (p_kind not in ('payment','expense','notification') or p_role in ('admin','chairman','treasurer','financial_secretary','secretary','pro'))
$$;
create policy ws_members_read on public.cdc_workspace_members for select to authenticated
 using (user_id=auth.uid());
create policy ws_records_read on public.cdc_workspace_records for select to authenticated
 using (public.cdc_ws_can_read(public.cdc_ws_role(cdc_id),kind));
create policy ws_audit_read on public.cdc_workspace_audit for select to authenticated
 using (public.cdc_ws_role(cdc_id) in ('admin','chairman','secretary'));
create function public.cdc_ws_workspaces() returns table(cdc_id uuid,name text,role text)
language sql stable security definer set search_path = '' as $$
 select c.id,c.name,m.role from public.cdc_workspace_members m join public.cdcs c on c.id=m.cdc_id
 where m.user_id=auth.uid() order by c.name
$$;

create function public.cdc_ws_cdas(p_cdc uuid) returns table(id uuid,name text)
language sql stable security definer set search_path = '' as $$
 select c.id,c.name from public.cdas c where c.cdc_id=p_cdc and public.cdc_ws_role(p_cdc) is not null order by c.name
$$;

-- Read-only view of the original CDC records. No legacy rows are copied or changed.
create function public.cdc_ws_legacy(p_cdc uuid) returns table(kind text,record jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare r text := public.cdc_ws_role(p_cdc);
begin
 if r is null then raise exception 'Workspace membership required'; end if;
 if r in ('admin','chairman','secretary') then
   return query select 'executive'::text,to_jsonb(t) from public.cdc_executives t where t.cdc_id=p_cdc;
   return query select 'meeting'::text,to_jsonb(t) from public.cdc_meetings t where t.cdc_id=p_cdc;
   return query select 'document'::text,to_jsonb(t)-'file_path' from public.cdc_documents t where t.cdc_id=p_cdc;
 end if;
 if r in ('admin','chairman','treasurer','financial_secretary','secretary') then
   return query select 'levy'::text,to_jsonb(t) from public.cdc_levies t join public.cdas c on c.id=t.cda_id where c.cdc_id=p_cdc;
 end if;
 return query select 'project'::text,to_jsonb(t) from public.cdc_projects t where t.cdc_id=p_cdc;
 return query select 'notice'::text,to_jsonb(t) from public.cdc_announcements t where t.cdc_id=p_cdc and (t.published or r in ('admin','secretary','pro'));
 return query select 'discussion'::text,to_jsonb(t) from public.cdc_discussions t where t.cdc_id=p_cdc;
end $$;

create function public.cdc_ws_directory(p_cdc uuid,p_kind text,p_id uuid,p_values jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r text := public.cdc_ws_role(p_cdc); result uuid; action_name text;
begin
 if r is null or r not in ('admin','secretary') then raise exception 'Directory permission required'; end if;
 if p_kind='cda' then
   if coalesce(trim(p_values->>'name'),'')='' then raise exception 'CDA name required'; end if;
   if p_id is null then
     insert into public.cdas(cdc_id,name,address) values(p_cdc,trim(p_values->>'name'),p_values->>'address') returning id into result;
   else
     update public.cdas set name=trim(p_values->>'name'),address=p_values->>'address' where id=p_id and cdc_id=p_cdc returning id into result;
   end if;
 elsif p_kind='executive' then
   if coalesce(trim(p_values->>'full_name'),'')='' or coalesce(trim(p_values->>'position'),'')='' or nullif(p_values->>'tenure_start','') is null then raise exception 'Name, position and tenure start required'; end if;
   if nullif(p_values->>'tenure_end','')::date < (p_values->>'tenure_start')::date then raise exception 'Invalid tenure dates'; end if;
   if p_id is null then
     insert into public.cdc_executives(cdc_id,full_name,position,phone,email,tenure_start,tenure_end)
     values(p_cdc,trim(p_values->>'full_name'),trim(p_values->>'position'),p_values->>'phone',p_values->>'email',(p_values->>'tenure_start')::date,nullif(p_values->>'tenure_end','')::date) returning id into result;
   else
     update public.cdc_executives set full_name=trim(p_values->>'full_name'),position=trim(p_values->>'position'),phone=p_values->>'phone',email=p_values->>'email',
       tenure_start=(p_values->>'tenure_start')::date,tenure_end=nullif(p_values->>'tenure_end','')::date
     where id=p_id and cdc_id=p_cdc returning id into result;
   end if;
 else raise exception 'Invalid directory kind'; end if;
 if result is null then raise exception 'Record not found'; end if;
 insert into public.cdc_workspace_audit(cdc_id,record_id,actor,action,snapshot)
 values(p_cdc,result,auth.uid(),'directory_'||p_kind,jsonb_build_object('title',coalesce(p_values->>'name',p_values->>'full_name')));
 return result;
end $$;

create function public.cdc_ws_members(p_cdc uuid) returns table(user_id uuid,email text,role text)
language plpgsql stable security definer set search_path = '' as $$
begin
 if public.cdc_ws_role(p_cdc) is distinct from 'admin' then raise exception 'Administrator permission required'; end if;
 return query select m.user_id,u.email::text,m.role from public.cdc_workspace_members m join auth.users u on u.id=m.user_id where m.cdc_id=p_cdc order by u.email;
end $$;
create function public.cdc_ws_set_member(p_cdc uuid,p_user uuid,p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if public.cdc_ws_role(p_cdc) is distinct from 'admin' or p_user=auth.uid() then raise exception 'Administrator permission required; cannot change own access'; end if;
 if p_role is null then
   delete from public.cdc_workspace_members where cdc_id=p_cdc and user_id=p_user;
 else
   insert into public.cdc_workspace_members(cdc_id,user_id,role) values(p_cdc,p_user,p_role)
   on conflict(cdc_id,user_id) do update set role=excluded.role;
 end if;
 insert into public.cdc_workspace_audit(cdc_id,actor,action,snapshot) values(p_cdc,auth.uid(),'membership',jsonb_build_object('title',p_user::text,'role',p_role));
end $$;

-- All mutations go through this function. The database checks roles and transitions.
create function public.cdc_ws_mutate(p_cdc uuid,p_action text,p_id uuid default null,
 p_kind text default null,p_title text default null,p_cda uuid default null,
 p_details jsonb default '{}',p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
 r public.cdc_workspace_records%rowtype;
 parent public.cdc_workspace_records%rowtype;
 role_name text := public.cdc_ws_role(p_cdc);
 uid uuid := auth.uid();
 amount_value numeric;
 paid numeric;
 new_status text;
 needs_review boolean;
begin
 if uid is null or role_name is null then raise exception 'Workspace membership required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_cdc::text)::bigint);
 if p_action in ('create','revise') then
   if p_action='revise' then
     select * into r from public.cdc_workspace_records where id=p_id and cdc_id=p_cdc for update;
     if not found or r.status not in ('draft','rejected') or (r.created_by<>uid and role_name<>'admin') or r.kind is distinct from p_kind then raise exception 'Cannot revise'; end if;
   end if;
   if not public.cdc_ws_can_write(role_name,p_kind) then raise exception 'Permission denied'; end if;
   if p_kind not in ('project','document','complaint','levy','payment','expense','meeting','notice','discussion','reply','notification') then raise exception 'Invalid kind'; end if;
   if p_title is null or length(trim(p_title)) not between 1 and 200 or jsonb_typeof(p_details) is distinct from 'object' then raise exception 'Invalid record'; end if;
   if p_cda is not null and not exists(select 1 from public.cdas where id=p_cda and cdc_id=p_cdc) then raise exception 'CDA is outside this CDC'; end if;
   if p_kind in ('levy','payment') and p_cda is null then raise exception 'Select a CDA'; end if;
   if p_kind in ('levy','payment','expense','project') then
     amount_value := (p_details->>case when p_kind='project' then 'budget' else 'amount' end)::numeric;
     if amount_value is null or amount_value<=0 or amount_value>999999999999 or scale(amount_value)>2 then raise exception 'Enter a valid positive amount'; end if;
   end if;
   if p_kind='project' and (coalesce((p_details->>'progress')::numeric,0) not between 0 and 100) then raise exception 'Invalid progress'; end if;
   if p_kind='payment' then
     select * into parent from public.cdc_workspace_records where id=(p_details->>'levy_id')::uuid and cdc_id=p_cdc and kind='levy' and status='approved' and cda_id=p_cda;
     if not found then raise exception 'Select an approved levy for this CDA'; end if;
   end if;
   if p_kind='expense' and coalesce(p_details->>'project_id','')<>'' then
     if not exists(select 1 from public.cdc_workspace_records where id=(p_details->>'project_id')::uuid and cdc_id=p_cdc and kind='project' and status in ('approved','closed')) then raise exception 'Select an approved project'; end if;
   end if;
   if p_kind in ('notice','discussion','reply','notification') and coalesce(trim(p_details->>'body'),'')='' then raise exception 'Message required'; end if;
   if p_kind='notification' and (coalesce(p_details->>'channel','') not in ('WhatsApp','Email') or coalesce(trim(p_details->>'recipient'),'')='') then raise exception 'Channel and recipient required'; end if;
   if p_kind='meeting' and coalesce(p_details->>'date','')='' then raise exception 'Meeting date required'; end if;
   if p_kind='reply' then
     if not exists(select 1 from public.cdc_workspace_records where id=(p_details->>'discussion_id')::uuid and cdc_id=p_cdc and kind='discussion' and status='active') then raise exception 'Discussion not found'; end if;
   end if;
   if p_kind='document' and coalesce(p_details->>'file_path','')<>'' then
     if p_action<>'revise' or p_details->>'file_path' not like p_cdc::text||'/'||r.id::text||'/%' then raise exception 'Invalid attachment'; end if;
     if not exists(select 1 from storage.objects where bucket_id='cdc-workspace-documents' and name=p_details->>'file_path') then raise exception 'Uploaded file not found'; end if;
   end if;
   if p_action='revise' then
     update public.cdc_workspace_records set title=trim(p_title),cda_id=p_cda,details=p_details,status='draft',reviewed_by=null,review_note=null,updated_at=now() where id=r.id returning * into r;
   else
   insert into public.cdc_workspace_records(cdc_id,cda_id,kind,title,details,status,created_by)
   values(p_cdc,p_cda,p_kind,trim(p_title),p_details,'draft',uid) returning * into r;
   end if;
 else
   select * into r from public.cdc_workspace_records where id=p_id and cdc_id=p_cdc for update;
   if not found then raise exception 'Record not found'; end if;
   if p_action='attach' then
     if r.status not in ('draft','rejected') or not public.cdc_ws_can_write(role_name,r.kind) or (r.created_by<>uid and role_name<>'admin') then raise exception 'Cannot edit this record'; end if;
     -- Only document attachment is supported after creation.
     if r.kind<>'document' or (p_details->>'file_path') not like p_cdc::text||'/'||r.id::text||'/%' then raise exception 'Invalid attachment path'; end if;
     if not exists(select 1 from storage.objects where bucket_id='cdc-workspace-documents' and name=p_details->>'file_path') then raise exception 'Uploaded file not found'; end if;
     update public.cdc_workspace_records set details=details||jsonb_build_object('file_path',p_details->>'file_path'),updated_at=now() where id=r.id returning * into r;
   elsif p_action='submit' then
     if r.status not in ('draft','rejected') or not public.cdc_ws_can_write(role_name,r.kind) or (r.created_by<>uid and role_name<>'admin') then raise exception 'Cannot submit'; end if;
     needs_review := r.kind in ('project','document','levy','payment','expense');
     new_status := case when needs_review then 'pending' when r.kind='notification' then 'active' else 'active' end;
     update public.cdc_workspace_records set status=new_status,reviewed_by=null,review_note=null,updated_at=now() where id=r.id returning * into r;
   elsif p_action in ('approve','reject') then
     if r.status<>'pending' or r.created_by=uid then raise exception 'A different reviewer is required'; end if;
     if r.kind in ('levy','payment','expense') then
       if role_name not in ('admin','chairman','treasurer') then raise exception 'Finance approval permission required'; end if;
     elsif role_name not in ('admin','chairman') then raise exception 'Chairman approval permission required'; end if;
     if p_action='approve' and r.kind='payment' then
       select * into parent from public.cdc_workspace_records where id=(r.details->>'levy_id')::uuid and cdc_id=p_cdc and kind='levy' and status='approved' and cda_id=r.cda_id;
       if not found then raise exception 'Approved levy not found'; end if;
       select coalesce(sum((details->>'amount')::numeric),0) into paid from public.cdc_workspace_records
       where cdc_id=p_cdc and kind='payment' and status='approved' and details->>'levy_id'=parent.id::text;
       if paid+(r.details->>'amount')::numeric > (parent.details->>'amount')::numeric then raise exception 'Payment exceeds levy balance'; end if;
     end if;
     if p_action='reject' and coalesce(trim(p_note),'')='' then raise exception 'Rejection reason required'; end if;
     update public.cdc_workspace_records set status=case when p_action='approve' then 'approved' else 'rejected' end,
       reviewed_by=uid,review_note=p_note,updated_at=now() where id=r.id returning * into r;
   elsif p_action='progress' then
     if r.kind<>'project' or r.status<>'approved' or role_name not in ('admin','chairman','secretary') then raise exception 'Cannot update project'; end if;
     if (p_details->>'progress') is null or (p_details->>'progress')::numeric not between 0 and 100 then raise exception 'Invalid progress'; end if;
     update public.cdc_workspace_records set details=details||jsonb_build_object('progress',(p_details->>'progress')::numeric,'update',coalesce(p_note,'')),updated_at=now() where id=r.id returning * into r;
   elsif p_action='close' then
     if r.status not in ('active','approved') or r.kind not in ('project','complaint','meeting') or role_name not in ('admin','chairman','secretary') then raise exception 'Cannot close record'; end if;
     update public.cdc_workspace_records set status='closed',review_note=p_note,updated_at=now() where id=r.id returning * into r;
   elsif p_action='sent' then
     if r.kind<>'notification' or r.status<>'active' or not public.cdc_ws_can_write(role_name,'notification') then raise exception 'Cannot mark sent'; end if;
     update public.cdc_workspace_records set status='sent',updated_at=now() where id=r.id returning * into r;
   else raise exception 'Unknown action'; end if;
 end if;
 insert into public.cdc_workspace_audit(cdc_id,record_id,actor,action,snapshot)
 values(p_cdc,r.id,uid,p_action,to_jsonb(r));
 return r.id;
end $$;

insert into storage.buckets(id,name,public,file_size_limit)
 values('cdc-workspace-documents','cdc-workspace-documents',false,10485760)
 on conflict(id) do nothing;
-- Object names are CDC UUID / record UUID / unique filename.
create function public.cdc_ws_file_access(p_name text,p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.cdc_workspace_records r
 where r.kind='document' and r.cdc_id::text=split_part(p_name,'/',1)
 and r.id::text=split_part(p_name,'/',2)
 and public.cdc_ws_role(r.cdc_id) is not null
 and (not p_write or (r.status in ('draft','rejected') and
 public.cdc_ws_can_write(public.cdc_ws_role(r.cdc_id),'document') and
 (r.created_by=auth.uid() or public.cdc_ws_role(r.cdc_id)='admin'))))
$$;
create policy ws_file_read on storage.objects for select to authenticated
 using(bucket_id='cdc-workspace-documents' and public.cdc_ws_file_access(name,false));
create policy ws_file_insert on storage.objects for insert to authenticated
 with check(bucket_id='cdc-workspace-documents' and public.cdc_ws_file_access(name,true));
revoke all on function public.cdc_ws_role(uuid),public.cdc_ws_can_write(text,text),public.cdc_ws_can_read(text,text),
 public.cdc_ws_workspaces(),public.cdc_ws_cdas(uuid),public.cdc_ws_legacy(uuid),public.cdc_ws_directory(uuid,text,uuid,jsonb),public.cdc_ws_members(uuid),public.cdc_ws_set_member(uuid,uuid,text),public.cdc_ws_mutate(uuid,text,uuid,text,text,uuid,jsonb,text),public.cdc_ws_file_access(text,boolean) from public,anon;
grant execute on function public.cdc_ws_role(uuid),public.cdc_ws_can_write(text,text),public.cdc_ws_can_read(text,text),
 public.cdc_ws_workspaces(),public.cdc_ws_cdas(uuid),public.cdc_ws_legacy(uuid),public.cdc_ws_directory(uuid,text,uuid,jsonb),public.cdc_ws_members(uuid),public.cdc_ws_set_member(uuid,uuid,text),public.cdc_ws_mutate(uuid,text,uuid,text,text,uuid,jsonb,text),public.cdc_ws_file_access(text,boolean) to authenticated;
commit;
