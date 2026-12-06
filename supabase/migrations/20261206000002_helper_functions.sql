-- Generic trigger to keep updated_at current on every row update.
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Mirrors Calc.parseTime() from the original index.html (line ~219): turns "4h53m", "7m16s",
-- "6m16s + 15m37s" or a bare number (interpreted as minutes) into total minutes.
-- Marked IMMUTABLE so it can back a GENERATED column on products (slice/prep time), which keeps
-- the parsed minutes from ever drifting out of sync with the raw text the user typed.
create or replace function parse_duration_minutes(raw text)
returns numeric
language plpgsql
immutable
as $$
declare
  total numeric := 0;
  found boolean := false;
  tok text[];
  val numeric;
  unit text;
  cleaned text;
begin
  if raw is null then
    return 0;
  end if;
  cleaned := lower(replace(raw, ',', '.'));
  for tok in
    select regexp_matches(cleaned, '(\d+(\.\d+)?)\s*(d|h|m|s)', 'g')
  loop
    found := true;
    val := tok[1]::numeric;
    unit := tok[3];
    total := total + case unit
      when 'd' then val * 1440
      when 'h' then val * 60
      when 'm' then val
      when 's' then val / 60
      else 0
    end;
  end loop;
  if not found then
    begin
      return coalesce(cleaned::numeric, 0);
    exception when others then
      return 0;
    end;
  end if;
  return total;
end;
$$;

comment on function parse_duration_minutes(text) is
  'Ports Calc.parseTime from the original index.html prototype; used as the source for GENERATED minute columns on products.';
