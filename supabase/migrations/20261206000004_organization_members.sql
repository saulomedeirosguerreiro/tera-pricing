-- organization_members: who belongs to which organization, and with what role.
-- A user can belong to more than one organization (one row per org, enforced by the unique
-- constraint below).
create table organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'operator')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

comment on table organization_members is 'Membership + role of a user inside an organization. role=operator cannot see operation_profiles (cost/margin data) per product decision confirmed in Fase 0.';

create index idx_organization_members_org on organization_members(organization_id);
create index idx_organization_members_user on organization_members(user_id);

alter table organization_members enable row level security;

-- SECURITY DEFINER with a fixed search_path, queried directly against organization_members with
-- no dependency on any RLS-protected view, so it cannot recurse into other policies. This is the
-- single source of truth every RLS policy in this schema uses to check membership/role.
create or replace function is_org_member(p_org_id uuid, p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from organization_members m
    where m.organization_id = p_org_id
      and m.user_id = auth.uid()
      and (p_roles is null or m.role = any(p_roles))
  );
$$;

comment on function is_org_member(uuid, text[]) is
  'True if the current auth.uid() belongs to org p_org_id, optionally restricted to p_roles. SECURITY DEFINER + fixed search_path, no policy recursion.';

-- Defense in depth against privilege escalation (checklist requirement: "sem escalonamento de
-- privilégio entre papéis"), enforced as a trigger so it holds even if an RLS policy is ever
-- misconfigured. Blocks: granting/removing the 'owner' role unless the actor already is an
-- owner of that org, and removing the organization's last remaining owner.
create or replace function protect_owner_role()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid := coalesce(new.organization_id, old.organization_id);
  v_owner_count int;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' then
      select count(*) into v_owner_count from organization_members where organization_id = v_org and role = 'owner';
      if v_owner_count > 0 and not is_org_member(v_org, array['owner']) then
        raise exception 'only an existing owner can add another owner to this organization';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.role <> old.role and (new.role = 'owner' or old.role = 'owner') then
      if not is_org_member(v_org, array['owner']) then
        raise exception 'only an owner can grant or revoke the owner role';
      end if;
    end if;
    if old.role = 'owner' and new.role <> 'owner' then
      select count(*) into v_owner_count from organization_members where organization_id = v_org and role = 'owner';
      if v_owner_count <= 1 then
        raise exception 'organization must keep at least one owner';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      select count(*) into v_owner_count from organization_members where organization_id = v_org and role = 'owner';
      if v_owner_count <= 1 then
        raise exception 'organization must keep at least one owner';
      end if;
    end if;
    return old;
  end if;

  return null;
end;
$$;

create trigger trg_protect_owner_role
  before insert or update or delete on organization_members
  for each row
  execute function protect_owner_role();
