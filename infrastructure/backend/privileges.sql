-- Infrastructure profile. __SOURCE_SCHEMA__ must be a validated identifier.
-- Application users do not own tables and cannot perform schema migrations.
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='booking_backend') THEN
  CREATE ROLE booking_backend NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
 END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='booking_application_service') THEN
  CREATE ROLE booking_application_service NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS;
 END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname IN ('booking_backend','booking_application_service')
  AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls)) THEN
  RAISE EXCEPTION 'Unexpected elevated backend role';
 END IF;
END $roles$;
GRANT booking_backend TO booking_application_service;
DO $grants$
DECLARE namespace text; relation record; protected text;
BEGIN
 FOREACH namespace IN ARRAY ARRAY['__SOURCE_SCHEMA__','__SOURCE_SCHEMA___simulation','booking_public_test'] LOOP
  IF NOT EXISTS(SELECT FROM pg_namespace WHERE nspname=namespace) THEN CONTINUE; END IF;
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO booking_backend',namespace);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA %I TO booking_backend',namespace);
  EXECUTE format('GRANT USAGE ON ALL SEQUENCES IN SCHEMA %I TO booking_backend',namespace);
  EXECUTE format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %I TO booking_backend',namespace);
  FOR relation IN SELECT tablename FROM pg_tables WHERE schemaname=namespace LOOP
   EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',namespace,relation.tablename);
   EXECUTE format('DROP POLICY IF EXISTS booking_backend ON %I.%I',namespace,relation.tablename);
   EXECUTE format('CREATE POLICY booking_backend ON %I.%I TO booking_backend USING (true) WITH CHECK (true)',namespace,relation.tablename);
  END LOOP;
  FOREACH protected IN ARRAY ARRAY['schema_migrations','platform_operators'] LOOP
   IF EXISTS(SELECT FROM pg_tables WHERE schemaname=namespace AND tablename=protected) THEN
    EXECUTE format('REVOKE INSERT,UPDATE,DELETE ON %I.%I FROM booking_backend',namespace,protected);
    IF protected='platform_operators' THEN
     -- Authorization row locks require UPDATE on one column; membership stays immutable.
     EXECUTE format('GRANT UPDATE(created_at) ON %I.platform_operators TO booking_backend',namespace);
    END IF;
   END IF;
  END LOOP;
 END LOOP;
END $grants$;
ALTER ROLE booking_application_service SET search_path=__SOURCE_SCHEMA__,pg_catalog;
ALTER ROLE booking_application_service SET statement_timeout='15s';
ALTER ROLE booking_application_service SET idle_in_transaction_session_timeout='15s';
-- Reserve capacity for the separate public TEST role (24) and managed services (12/60).
ALTER ROLE booking_application_service CONNECTION LIMIT 24;
