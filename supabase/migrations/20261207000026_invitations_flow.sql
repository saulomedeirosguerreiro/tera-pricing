-- Convites: fluxo completo de entrada de colaboradores e gestão da equipe.
--
--   1. peek_invitation(token): anon-callable preview (org name, invited email, role, status) so the
--      invite page can be shown before login/signup. The token is a 256-bit secret held by the
--      invitee, so revealing the org name and the invited email to its holder is fine.
--   2. accept_invitation: the signed-in user's email must match the invited email (case-insensitive).
--      Also fixes owner invites, which protect_owner_role() used to block on acceptance (the
--      invitee is not an owner yet); the bypass is a transaction-local flag set only here.
--   3. create_invitation: email stored lowercase; a pending invite for the same email is replaced
--      (so "Gerar novo link" works, expired ones included); refuses current members; only an owner
--      may invite an owner.
--   4. protect_owner_role(): only an owner can remove another owner (an admin could before).

-- 1. preview ---------------------------------------------------------------------------------------
create or replace function peek_invitation(p_token text)
returns table(org_name text, email text, role text, status text)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, extensions
as $$
begin
  return query
    select o.name, i.email, i.role,
      case
        when i.accepted_at is not null then 'used'
        when i.expires_at < now() then 'expired'
        else 'valid'
      end
    from invitations i
    join organizations o on o.id = i.organization_id
    where i.token_hash = encode(digest(p_token, 'sha256'), 'hex');
end;
$$;

revoke all on function peek_invitation(text) from public;
grant execute on function peek_invitation(text) to anon, authenticated;

comment on function peek_invitation(text) is
  'Invite preview for the token holder: org name, invited email, role, status (valid/used/expired).';

-- 2. accept -----------------------------------------------------------------------------------------
create or replace function accept_invitation(p_token text)
returns table(org_id uuid, granted_role text)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_invite invitations%rowtype;
  v_hash text := encode(digest(p_token, 'sha256'), 'hex');
  v_email text;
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

  select u.email into v_email from auth.users u where u.id = auth.uid();
  if lower(coalesce(v_email, '')) <> lower(v_invite.email) then
    raise exception 'invitation is for another email';
  end if;

  perform set_config('app.accepting_invitation', 'on', true);
  insert into organization_members (organization_id, user_id, role)
  values (v_invite.organization_id, auth.uid(), v_invite.role)
  on conflict (organization_id, user_id) do nothing;
  perform set_config('app.accepting_invitation', 'off', true);

  update invitations set accepted_at = now() where id = v_invite.id;

  return query select v_invite.organization_id, v_invite.role;
end;
$$;

-- 3. create -----------------------------------------------------------------------------------------
create or replace function create_invitation(p_org_id uuid, p_email text, p_role text, p_ttl_hours integer default 72)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_token text;
  v_email text := lower(trim(p_email));
begin
  if not is_org_member(p_org_id, array['owner', 'admin']) then
    raise exception 'only an owner or admin can invite collaborators';
  end if;
  if p_role not in ('owner', 'admin', 'operator') then
    raise exception 'invalid role: %', p_role;
  end if;
  if p_role = 'owner' and not is_org_member(p_org_id, array['owner']) then
    raise exception 'only an owner can invite another owner';
  end if;
  if exists (
    select 1 from organization_members m join auth.users u on u.id = m.user_id
    where m.organization_id = p_org_id and lower(u.email) = v_email
  ) then
    raise exception 'already a member of this organization';
  end if;

  -- One pending invite per email: a new link replaces the previous one (expired or not).
  delete from invitations
  where organization_id = p_org_id and lower(email) = v_email and accepted_at is null;

  v_token := encode(gen_random_bytes(32), 'hex');

  insert into invitations (organization_id, email, role, token_hash, expires_at, created_by)
  values (p_org_id, v_email, p_role, encode(digest(v_token, 'sha256'), 'hex'),
          now() + (p_ttl_hours || ' hours')::interval, auth.uid());

  return v_token;
end;
$$;

-- 4. owner protection -------------------------------------------------------------------------------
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
    if new.role = 'owner'
       and coalesce(current_setting('app.accepting_invitation', true), '') <> 'on' then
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
      -- auth.uid() is null for system deletes (e.g. a user removed by the service role).
      if auth.uid() is not null and not is_org_member(v_org, array['owner']) then
        raise exception 'only an owner can remove another owner';
      end if;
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
