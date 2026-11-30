-- ============================================================
-- Grant service_role schema & table access for Edge Functions
-- ============================================================
-- Note: service_role bypasses RLS policies, but PostgreSQL still
-- checks schema USAGE and table-level GRANT privileges.

grant usage on schema public to service_role;
grant select on public.companies to service_role;
grant select, insert, update, delete on public.profiles to service_role;
