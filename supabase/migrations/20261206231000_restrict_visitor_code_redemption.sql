-- Only CDA administrators may redeem access codes; residents can generate and share them.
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
declare
  v_cda_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;

  select vc.cda_id
    into v_cda_id
    from public.cda_visitor_codes vc
   where vc.code = p_code
     and vc.redeemed_at is null
     and vc.expires_at > now()
   for update;

  if not found then
    raise exception 'This code is invalid, expired or already used.';
  end if;

  if not exists (
    select 1 from public.memberships m
     where m.user_id = auth.uid()
       and m.cda_id = v_cda_id
       and m.role = 'cda_admin'
  ) then
    raise exception 'You are not authorized to redeem access codes for this community.';
  end if;

  return query
  update public.cda_visitor_codes vc
     set redeemed_at = now()
    from public.residents r
    join public.cdas c on c.id = r.cda_id
   where vc.code = p_code
     and vc.cda_id = v_cda_id
     and vc.resident_id = r.id
     and vc.cda_id = r.cda_id
     and vc.redeemed_at is null
     and vc.expires_at > now()
  returning vc.visitor_name, r.full_name, c.name, vc.expires_at, vc.redeemed_at;

  if not found then
    raise exception 'This code is invalid, expired or already used.';
  end if;
end;
$$;

revoke all on function public.cda_redeem_visitor_code(uuid) from public, anon;
grant execute on function public.cda_redeem_visitor_code(uuid) to authenticated;
