-- Aligns operation_profiles column defaults with the values the user wants new accounts
-- to start from (see settings screenshots): cheaper/simpler starter numbers than the
-- original Nov/2026 market-estimate defaults.
alter table operation_profiles alter column printer_price set default 0;
alter table operation_profiles alter column maintenance_hour set default 0;
alter table operation_profiles alter column swap_seconds set default 5;
alter table operation_profiles alter column labor_rate_hour set default 20;
alter table operation_profiles alter column order_setup_min set default 1;
alter table operation_profiles alter column guard_pct set default 5;
alter table operation_profiles alter column profit_pct set default 40;
alter table operation_profiles alter column margin_pct set default 30;
