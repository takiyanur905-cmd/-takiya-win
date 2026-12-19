-- Remove browser-anonymous table privileges that bypass row-level security.
-- Keep authenticated and service_role grants unchanged; all application data
-- policies in public are scoped to authenticated users or trusted server roles.

revoke all privileges on all tables in schema public from anon;

-- Tables created by the migration owner (postgres) must not regain unsafe
-- anonymous privileges through default ACLs. The hosted supabase_admin role's
-- defaults are managed separately and cannot be altered by the local migration
-- runner, so this migration deliberately avoids changing that role's defaults.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
