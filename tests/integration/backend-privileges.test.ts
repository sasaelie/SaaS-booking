import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { pool } from './database';
import { inspectDatabaseRole } from '../../src/adapters/db/role-security';
const schema = process.env['TEST_DATABASE_SCHEMA'] ?? 'public';
const forbidden = [
  'CREATE ROLE unauthorized_probe',
  'CREATE TABLE forbidden_probe(id int)',
  'ALTER TABLE organizations DISABLE ROW LEVEL SECURITY',
  'DELETE FROM platform_operators',
  "UPDATE platform_operators SET user_id='unauthorized'",
  'DELETE FROM schema_migrations',
];
it('allows application data operations while denying migration, privilege and foreign-schema access', async () => {
  const client = await pool.connect(),
    profile = (await readFile('infrastructure/backend/privileges.sql', 'utf8')).replaceAll(
      '__SOURCE_SCHEMA__',
      schema,
    ),
    foreign = `outside_${crypto.randomUUID().replaceAll('-', '')}`;
  try {
    await client.query('BEGIN');
    await client.query(profile);
    await client.query(`CREATE SCHEMA "${foreign}"`);
    await client.query(`CREATE TABLE "${foreign}".secret(value text)`);
    await client.query('SET LOCAL ROLE booking_application_service');
    expect((await inspectDatabaseRole(client, [schema, `${schema}_simulation`])).safe).toBe(true);
    expect((await client.query('SELECT count(*) FROM schema_migrations')).rows).toHaveLength(1);
    await client.query('SELECT user_id FROM platform_operators FOR SHARE');
    await client.query(
      "INSERT INTO organizations(name,slug,kind,timezone) VALUES('Role test','role-test','NONPROFIT','Europe/Brussels')",
    );
    expect(
      (
        await client.query(
          "UPDATE organizations SET name='Updated' WHERE slug='role-test' RETURNING id",
        )
      ).rowCount,
    ).toBe(1);
    for (const query of [...forbidden, `SELECT * FROM "${foreign}".secret`]) {
      await client.query('SAVEPOINT denied');
      await expect(client.query(query)).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT denied');
    }
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
