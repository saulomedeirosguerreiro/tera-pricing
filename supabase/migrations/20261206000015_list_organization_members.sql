-- list_organization_members: the client cannot select from auth.users via PostgREST, but the
-- team-management screen (Fase 2b) needs each member's email next to their role. SECURITY
-- DEFINER + an explicit is_org_member() guard inside the function body (not just relying on RLS,
-- since this reads across to auth.users which has no RLS policy of its own here) lets it return
-- auth.users.email only to someone who is already a member of that same org.
create or replace function list_organization_members(p_org_id uuid)
returns table (
  membership_id uuid,
  member_user_id uuid,
  email text,
  role text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if not is_org_member(p_org_id) then
    raise exception 'not a member of this organization';
  end if;

  return query
    select m.id, m.user_id, u.email::text, m.role, m.created_at
    from organization_members m
    join auth.users u on u.id = m.user_id
    where m.organization_id = p_org_id
    order by m.created_at asc;
end;
$$;

comment on function list_organization_members(uuid) is
  'Returns org members with their email, only to an existing member of that same org. Added in Fase 2b because auth.users is not readable via PostgREST.';
