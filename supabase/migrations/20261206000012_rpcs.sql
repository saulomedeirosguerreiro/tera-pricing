-- create_organization_with_owner: creates the org, its first owner membership and a default
-- "Padrão" operation profile (seeded from operation_profiles' own column defaults, i.e. the same
-- DEFAULT_SETTINGS values as index.html) in one transaction, so a brand-new org is immediately
-- usable (a product always needs a non-null operation_profile_id).
create or replace function create_organization_with_owner(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org_id uuid;
begin
  if auth.uid() is null then
    raise exception 'must be authenticated to create an organization';
  end if;

  insert into organizations (name, slug) values (p_name, p_slug)
  returning id into v_org_id;

  insert into organization_members (organization_id, user_id, role)
  values (v_org_id, auth.uid(), 'owner');

  insert into operation_profiles (organization_id, name) values (v_org_id, 'Padrão');

  return v_org_id;
end;
$$;

comment on function create_organization_with_owner(text, text) is 'Atomically creates an organization, its owner membership (auth.uid()) and a default operation profile.';

-- create_invitation: only owner/admin of the org may call this (checked explicitly, since the
-- invitations table has no direct INSERT policy for authenticated users — every invite is
-- created through this function so the token is always generated and hashed here, never by a
-- client). Returns the plaintext token exactly once; only its hash is ever stored.
create or replace function create_invitation(p_org_id uuid, p_email text, p_role text, p_ttl_hours integer default 72)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_token text;
begin
  if not is_org_member(p_org_id, array['owner', 'admin']) then
    raise exception 'only an owner or admin can invite collaborators';
  end if;
  if p_role not in ('owner', 'admin', 'operator') then
    raise exception 'invalid role: %', p_role;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');

  insert into invitations (organization_id, email, role, token_hash, expires_at, created_by)
  values (p_org_id, p_email, p_role, encode(digest(v_token, 'sha256'), 'hex'), now() + (p_ttl_hours || ' hours')::interval, auth.uid());

  return v_token;
end;
$$;

comment on function create_invitation(uuid, text, text, integer) is 'Owner/admin-only. Generates the invite token, stores only its sha256 hash, returns the plaintext token once.';

-- accept_invitation: validates hash + expiry + single-use, then grants EXACTLY the invite's role
-- (never one chosen by the invitee) — no privilege-escalation path. SECURITY DEFINER so it can
-- write organization_members despite that table having no authenticated-role INSERT policy.
create or replace function accept_invitation(p_token text)
returns table(org_id uuid, granted_role text)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_invite invitations%rowtype;
  v_hash text := encode(digest(p_token, 'sha256'), 'hex');
begin
  if auth.uid() is null then
    raise exception 'must be authenticated to accept an invitation';
  end if;

  select * into v_invite from invitations where token_hash = v_hash for update;
  if v_invite.id is null then
    raise exception 'invalid invitation token';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'invitation already used';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invitation expired';
  end if;

  insert into organization_members (organization_id, user_id, role)
  values (v_invite.organization_id, auth.uid(), v_invite.role)
  on conflict (organization_id, user_id) do nothing;

  update invitations set accepted_at = now() where id = v_invite.id;

  return query select v_invite.organization_id, v_invite.role;
end;
$$;

comment on function accept_invitation(text) is 'Validates token hash/expiry/single-use, then grants exactly the invite''s role. No path for the invitee to pick a different role.';
