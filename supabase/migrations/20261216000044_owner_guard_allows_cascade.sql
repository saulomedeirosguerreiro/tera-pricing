-- protect_owner_role() impedia apagar a conta de quem é o único proprietário de uma empresa, e
-- também apagar a própria empresa: os dois caminhos passam em cascata por organization_members
-- (user_id e organization_id são `on delete cascade`), e o ramo de DELETE exigia "pelo menos um
-- proprietário" sem distinguir "removendo alguém da equipe" de "a linha pai já foi apagada".
--
-- Na prática: `delete from auth.users` no painel falhava com "organization must keep at least one
-- owner", e a policy organizations_delete (criada na Fase 1) nunca funcionou.
--
-- A regra passa a valer só para remoção de membro feita pelo app. Quando a cascata vem do pai —
-- a empresa ou o usuário já não existem — o delete passa, como os guards do financeiro
-- (_sales_guard, _financial_entries_guard, _cash_day_guard) já fazem.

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
    -- Cascata: a empresa ou a conta de acesso já foram apagadas e esta linha só está sendo
    -- levada junto. Não há equipe para proteger.
    if not exists (select 1 from organizations where id = v_org)
       or not exists (select 1 from auth.users where id = old.user_id) then
      return old;
    end if;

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

comment on function protect_owner_role() is 'Mantém pelo menos um proprietário por empresa e restringe quem concede/remove o papel. Cascatas (empresa ou usuário apagados) passam direto.';
