-- invitations: app-level invite flow (not Supabase Auth's own invite). Token is stored only as a
-- sha256 hash; the plaintext token is generated and returned once by create_invitation() and
-- never persisted anywhere. Expiration + accepted_at (null until used) give expiry + single-use.
create table invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('owner', 'admin', 'operator')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table invitations is 'App-level invites. token_hash is sha256(token); plaintext token only ever exists transiently in create_invitation()''s return value.';
comment on column invitations.role is 'Role the invited user will get on acceptance — accept_invitation() always uses exactly this value, never one chosen by the invitee (no privilege escalation path).';

create index idx_invitations_org on invitations(organization_id);

-- One pending (unaccepted) invite per email per org at a time; prevents silently stacking
-- multiple live tokens for the same invitee.
create unique index idx_invitations_pending_unique
  on invitations(organization_id, email)
  where accepted_at is null;

alter table invitations enable row level security;
