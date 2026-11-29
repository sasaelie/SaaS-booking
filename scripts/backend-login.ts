import { randomBytes } from 'node:crypto';
import { writeFile, appendFile, readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { DatabaseSchema } from '../src/config/database';
export const BACKEND_LOGIN = 'booking_application_service';
export function backendConnection(connection: string, password: string): string {
  const url = new URL(connection),
    suffix = url.username.indexOf('.');
  url.username = `${BACKEND_LOGIN}${suffix < 0 ? '' : url.username.slice(suffix)}`;
  url.password = password;
  return url.href;
}
export async function installBackendLogin(pool: Pool, schema: string, supplied?: string) {
  const safe = DatabaseSchema.parse(schema),
    password = supplied ?? randomBytes(48).toString('base64url');
  if (!/^[A-Za-z0-9_-]{48,}$/u.test(password)) throw Error('Strong generated password required');
  const profile = (await readFile('infrastructure/backend/privileges.sql', 'utf8')).replaceAll(
    '__SOURCE_SCHEMA__',
    safe,
  );
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN');
    await connection.query(profile);
    await connection.query(`ALTER ROLE ${BACKEND_LOGIN} LOGIN PASSWORD '${password}'`);
    await connection.query('COMMIT');
    return password;
  } catch {
    await connection.query('ROLLBACK');
    throw Error('Backend provisioning failed');
  } finally {
    connection.release();
  }
}
export async function saveLocalBackendConnection(connection: string) {
  const url = new URL(connection);
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/booking_test') return;
  if (process.env['GITHUB_ENV'])
    await appendFile(process.env['GITHUB_ENV'], `DATABASE_URL=${connection}\n`);
  await writeFile(
    '/tmp/booking-backend-env.sh',
    `export DATABASE_URL='${connection.replaceAll("'", "'\\''")}'\n`,
    { mode: 0o600 },
  );
}
