-- Security fix: Postgres grants EXECUTE on every new function to PUBLIC by default. The leading
-- underscore on _compute_quote_for_item() signals "private helper" in the comments, but naming
-- alone enforces nothing — nothing had revoked that default grant, so any authenticated user
-- (including `operator`) could call it directly over PostgREST's /rpc/_compute_quote_for_item
-- endpoint and get back the full per-unit cost/margin breakdown (unit_cost, material, waste,
-- energy, machine, labor, packaging, failure, taxes, guard, profit) for any product in their own
-- org — exactly the data operation_profiles' RLS, operation_profile_options and
-- calculate_quote_tiers were all built to keep from that role. Confirmed by calling it as
-- operador@tera.demo against the local stack before this fix.
--
-- add_quote_item() and calculate_quote_tiers() still work after this revoke: both are
-- SECURITY DEFINER, so the nested call to _compute_quote_for_item() runs as the function's
-- owner (the migration role), not as the original caller — privilege checks for that nested
-- call are evaluated against the owner, which always has execute on its own functions
-- regardless of any revoke below.
--
-- `revoke ... from public` alone is NOT enough here and was verified insufficient: Supabase's
-- project template runs `alter default privileges in schema public grant execute on functions
-- to anon, authenticated, service_role` once, at project init — so every new function in
-- `public` gets an EXPLICIT per-role grant to those three roles at CREATE FUNCTION time, not
-- the implicit PUBLIC default. Revoking from PUBLIC leaves those explicit grants untouched
-- (confirmed: the exploit above still worked after a public-only revoke). service_role is left
-- alone deliberately — it already bypasses RLS everywhere else in this schema, so restricting it
-- here would be inconsistent, not more secure.
revoke all on function _compute_quote_for_item(uuid, numeric) from public, anon, authenticated;

comment on function _compute_quote_for_item(uuid, numeric) is
  'Private: EXECUTE revoked from public (20261206000018). Only callable from inside another SECURITY DEFINER function owned by the same role (add_quote_item, calculate_quote_tiers) — never directly over PostgREST. Returns the full per-unit cost breakdown; never expose it to a client response.';

-- next_quote_number() was also considered for the same tightening (it has no membership check of
-- its own, so any authenticated user could call it for an org_id that is not theirs and
-- waste/skip that organization's sequence numbers). Reverted after it broke supabase/seed.sql:
-- seeding runs as a direct SQL role with no auth.uid() JWT context, so is_org_member() is false
-- for every insert there, including the organization's own quotes. That is a real gap (tracked
-- in docs/05-orcamentos.md), but fixing it needs a seed-aware approach (e.g. a service-role bypass
-- or seeding quotes through the same RPC path), not a plain is_org_member() guard — left for a
-- follow-up rather than risking another regression in this fix.
