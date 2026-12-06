-- Additive community-app capabilities. Existing community and payment rows are retained.
alter table public.cda_meetings
  add column if not exists is_published boolean not null default false;

alter table public.cda_payment_records
  add column if not exists payment_method text not null default 'other',
  add column if not exists verification_status text not null default 'verified',
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references auth.users(id),
  add column if not exists submission_note text;

alter table public.cda_payment_records
  drop constraint if exists cda_payment_records_payment_method_check;
alter table public.cda_payment_records
  add constraint cda_payment_records_payment_method_check
  check (payment_method = any (array['bank_transfer','cash','online','other']));

alter table public.cda_payment_records
  drop constraint if exists cda_payment_records_verification_status_check;
alter table public.cda_payment_records
  add constraint cda_payment_records_verification_status_check
  check (verification_status = any (array['pending','verified','rejected']));

create index if not exists cda_payment_records_due_status_idx
  on public.cda_payment_records (due_id, verification_status);

create policy resident_published_meetings
  on public.cda_meetings
  for select to authenticated
  using (
    is_published = true
    and exists (
      select 1 from public.residents r
      where r.cda_id = cda_meetings.cda_id
        and r.user_id = auth.uid()
    )
  );

create or replace function public.cda_claim_resident_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_match_count integer;
  v_resident_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;

  select lower(u.email)
    into v_email
    from auth.users u
   where u.id = auth.uid()
     and u.email_confirmed_at is not null;

  if v_email is null then
    return 'no_match';
  end if;

  select count(*)::integer, (array_agg(r.id order by r.created_at))[1]
    into v_match_count, v_resident_id
    from public.residents r
   where lower(r.email) = v_email
     and r.user_id is null;

  if v_match_count = 0 then
    return 'no_match';
  elsif v_match_count > 1 then
    return 'ambiguous';
  end if;

  update public.residents
     set user_id = auth.uid()
   where id = v_resident_id
     and user_id is null;

  if not found then
    return 'no_match';
  end if;
  return 'linked';
end;
$$;

revoke all on function public.cda_claim_resident_account() from public, anon;
grant execute on function public.cda_claim_resident_account() to authenticated;

create or replace function public.cda_update_my_phone(p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_phone is not null and length(trim(p_phone)) > 50 then
    raise exception 'Phone number is too long.';
  end if;

  update public.residents
     set phone = nullif(trim(p_phone), '')
   where user_id = auth.uid();

  if not found then
    raise exception 'No resident profile is linked to this account.';
  end if;
end;
$$;

revoke all on function public.cda_update_my_phone(text) from public, anon;
grant execute on function public.cda_update_my_phone(text) to authenticated;

create or replace function public.cda_submit_transfer(
  p_due_id uuid,
  p_amount numeric,
  p_reference text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due public.cda_dues%rowtype;
  v_reserved numeric;
  v_payment_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a payment amount greater than zero.';
  end if;
  if p_reference is null or length(trim(p_reference)) < 3 then
    raise exception 'Enter the bank transfer reference.';
  end if;

  select d.*
    into v_due
    from public.cda_dues d
    join public.residents r on r.id = d.resident_id and r.cda_id = d.cda_id
   where d.id = p_due_id
     and r.user_id = auth.uid()
   for update of d;

  if not found then
    raise exception 'This charge does not belong to your resident account.';
  end if;

  select coalesce(sum(p.amount), 0)
    into v_reserved
    from public.cda_payment_records p
   where p.due_id = p_due_id
     and p.verification_status <> 'rejected';

  if p_amount > greatest(v_due.amount - v_reserved, 0) then
    raise exception 'The amount exceeds the remaining balance for this charge.';
  end if;

  insert into public.cda_payment_records (
    cda_id, due_id, amount, payment_date, reference, payment_method,
    verification_status, submission_note
  ) values (
    v_due.cda_id, v_due.id, p_amount, current_date, trim(p_reference),
    'bank_transfer', 'pending', nullif(trim(p_note), '')
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.cda_submit_transfer(uuid,numeric,text,text) from public, anon;
grant execute on function public.cda_submit_transfer(uuid,numeric,text,text) to authenticated;

create or replace function public.cda_record_admin_payment(
  p_due_id uuid,
  p_amount numeric,
  p_reference text,
  p_method text default 'cash'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due public.cda_dues%rowtype;
  v_reserved numeric;
  v_payment_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a payment amount greater than zero.';
  end if;
  if p_reference is null or length(trim(p_reference)) < 2 then
    raise exception 'Enter a receipt or transfer reference.';
  end if;
  if p_method not in ('bank_transfer','cash','online','other') then
    raise exception 'Choose a valid payment method.';
  end if;

  select d.*
    into v_due
    from public.cda_dues d
   where d.id = p_due_id
   for update;

  if not found or not exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid()
      and m.cda_id = v_due.cda_id
      and m.role = 'cda_admin'
  ) then
    raise exception 'You do not have permission to record payments for this charge.';
  end if;

  select coalesce(sum(p.amount), 0)
    into v_reserved
    from public.cda_payment_records p
   where p.due_id = p_due_id
     and p.verification_status <> 'rejected';

  if p_amount > greatest(v_due.amount - v_reserved, 0) then
    raise exception 'The amount exceeds the remaining balance for this charge.';
  end if;

  insert into public.cda_payment_records (
    cda_id, due_id, amount, payment_date, reference, payment_method,
    verification_status, verified_at, verified_by
  ) values (
    v_due.cda_id, v_due.id, p_amount, current_date, trim(p_reference),
    p_method, 'verified', now(), auth.uid()
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.cda_record_admin_payment(uuid,numeric,text,text) from public, anon;
grant execute on function public.cda_record_admin_payment(uuid,numeric,text,text) to authenticated;

create or replace function public.cda_review_transfer(p_payment_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cda_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_status not in ('verified','rejected') then
    raise exception 'Choose verified or rejected.';
  end if;

  select cda_id into v_cda_id
    from public.cda_payment_records
   where id = p_payment_id
     and verification_status = 'pending';

  if v_cda_id is null or not exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid()
      and m.cda_id = v_cda_id
      and m.role = 'cda_admin'
  ) then
    raise exception 'You do not have permission to review this transfer.';
  end if;

  update public.cda_payment_records
     set verification_status = p_status,
         verified_by = auth.uid(),
         verified_at = now()
   where id = p_payment_id
     and cda_id = v_cda_id
     and verification_status = 'pending';
end;
$$;

revoke all on function public.cda_review_transfer(uuid,text) from public, anon;
grant execute on function public.cda_review_transfer(uuid,text) to authenticated;

create or replace function public.cda_redeem_visitor_code(p_code uuid)
returns table (
  visitor_name text,
  resident_name text,
  community_name text,
  expires_at timestamptz,
  redeemed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;

  return query
  update public.cda_visitor_codes vc
     set redeemed_at = now()
    from public.residents r
    join public.cdas c on c.id = r.cda_id
   where vc.code = p_code
     and vc.resident_id = r.id
     and vc.cda_id = r.cda_id
     and vc.redeemed_at is null
     and vc.expires_at > now()
  returning vc.visitor_name, r.full_name, c.name, vc.expires_at, vc.redeemed_at;
end;
$$;

revoke all on function public.cda_redeem_visitor_code(uuid) from public, anon;
grant execute on function public.cda_redeem_visitor_code(uuid) to authenticated;
