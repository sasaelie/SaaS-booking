import { expect, it } from 'vitest';
import { inspectDatabaseRole } from '../../src/adapters/db/role-security';
import { pool } from './database';
const schema = process.env['TEST_DATABASE_SCHEMA'] ?? 'public';
it('rejects the database owner used for migrations as an application login', async () => {
  const found = await inspectDatabaseRole(pool, [schema]);
  expect(found.safe).toBe(false);
  expect(found.ownsApplicationTables).toBe(true);
});
it.each(['none', 'createrole', 'global-reader'] as const)(
  'detects privileged membership: %s',
  async (kind) => {
    const privileged = kind !== 'none';
    const client = await pool.connect(),
      suffix = crypto.randomUUID().replaceAll('-', ''),
      child = `role_probe_${suffix}`,
      parent = `elevated_probe_${suffix}`;
    try {
      await client.query('BEGIN');
      await client.query(
        `CREATE ROLE "${child}" NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS`,
      );
      if (kind === 'createrole') {
        await client.query(`CREATE ROLE "${parent}" NOLOGIN CREATEROLE`);
        await client.query(`GRANT "${parent}" TO "${child}"`);
      }
      if (kind === 'global-reader') await client.query(`GRANT pg_read_all_data TO "${child}"`);
      await client.query(`SET LOCAL ROLE "${child}"`);
      const status = await inspectDatabaseRole(client, [schema]);
      expect(status.role).toBe(child);
      expect(status.superuser).toBe(false);
      expect(status.bypassRls).toBe(false);
      expect(status.createRoles).toBe(false);
      expect(status.privilegedMembership).toBe(privileged);
      expect(status.safe).toBe(!privileged);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  },
);
