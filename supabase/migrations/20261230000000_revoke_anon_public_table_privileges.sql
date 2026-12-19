-- Remove browser-anonymous table privileges that bypass row-level security.
-- Keep authenticated and service_role grants unchanged; all application data
-- policies in public are scoped to authenticated users or trusted server roles.

revoke all privileges on all tables in schema public from anon;

-- Supabase creates public tables under both postgres and supabase_admin.
-- Remove unsafe defaults so future tables do not regain TRUNCATE/REFERENCES/
-- TRIGGER/MAINTAIN privileges for the anonymous API role.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;

alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon;
