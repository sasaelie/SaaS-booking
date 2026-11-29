import type { Pool } from 'pg';
export interface DatabaseRoleSecurity {
  readonly role: string;
  readonly superuser: boolean;
  readonly bypassRls: boolean;
  readonly createRoles: boolean;
  readonly createDatabases: boolean;
  readonly privilegedMembership: boolean;
  readonly ownsApplicationTables: boolean;
  readonly createInDatabase: boolean;
  readonly createInSchemas: boolean;
}
export async function inspectDatabaseRole(pool: Pick<Pool, 'query'>, schemas: readonly string[]) {
  const result = await pool.query<DatabaseRoleSecurity>(
    `SELECT r.rolname AS role,r.rolsuper AS superuser,r.rolbypassrls AS "bypassRls",
      r.rolcreaterole AS "createRoles",r.rolcreatedb AS "createDatabases",
      EXISTS(SELECT 1 FROM pg_catalog.pg_roles p WHERE p.oid<>r.oid
        AND pg_catalog.pg_has_role(current_user,p.oid,'MEMBER')
        AND (p.rolsuper OR p.rolbypassrls OR p.rolcreaterole OR p.rolcreatedb
          OR p.rolname ~ '^pg_')) AS "privilegedMembership",
      EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname=ANY($1::text[]) AND c.relkind IN ('r','p')
        AND pg_catalog.pg_has_role(current_user,c.relowner,'MEMBER')) AS "ownsApplicationTables",
      pg_catalog.has_database_privilege(current_user,current_database(),'CREATE') AS "createInDatabase",
      EXISTS(SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname=ANY($1::text[])
        AND pg_catalog.has_schema_privilege(current_user,n.oid,'CREATE')) AS "createInSchemas"
      FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`,
    [schemas],
  );
  const status = result.rows[0];
  if (!status) throw Error('Database role unavailable');
  return {
    ...status,
    safe: !Object.entries(status).some(([key, value]) => key !== 'role' && value),
  };
}
