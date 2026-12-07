-- Defence in depth for hosted Postgres (e.g. Supabase).
-- 0000 enabled row-level security on every table with no policies, so the public data-API
-- roles can read nothing. This migration also removes their table grants entirely.
-- The app connects server-side as the table owner and scopes every query by clinic_id.
-- Roles are checked first so the same migration runs on plain Postgres and PGlite.
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
