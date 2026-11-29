import { readEnvironment } from '../src/config/env';
import { DATABASE } from '../src/config/database';
import { PUBLIC_TEST } from '../src/config/public-test';
import { createDatabase } from '../src/adapters/db/client';
import { inspectDatabaseRole } from '../src/adapters/db/role-security';
import {
  backendConnection,
  installBackendLogin,
  saveLocalBackendConnection,
} from './backend-login';
async function main() {
  const parsed = readEnvironment();
  if (!parsed.ok) throw Error('Invalid configuration');
  const env = parsed.value,
    schema = env.DATABASE_SCHEMA ?? DATABASE.DEFAULT_SCHEMA,
    target = new URL(env.DATABASE_URL),
    supplied = process.env['PROVISION_BACKEND_PASSWORD'];
  if (target.hostname !== '127.0.0.1' && !supplied) throw Error('Explicit credential required');
  const admin = createDatabase(env.DATABASE_URL, schema, env.DATABASE_SSL_CA);
  try {
    const password = await installBackendLogin(admin.pool, schema, supplied),
      connection = backendConnection(env.DATABASE_URL, password),
      limited = createDatabase(connection, schema, env.DATABASE_SSL_CA);
    try {
      const status = await inspectDatabaseRole(limited.pool, [
        schema,
        `${schema}_simulation`,
        PUBLIC_TEST.SCHEMA,
      ]);
      if (!status.safe) throw Error('Excessive database privileges');
      await limited.pool.query('SELECT name,hash FROM schema_migrations LIMIT 1');
      await saveLocalBackendConnection(connection);
      console.info(JSON.stringify({ backendLogin: status, connectionVerified: true }));
    } finally {
      await limited.pool.end();
    }
  } finally {
    await admin.pool.end();
  }
}
void main().catch(() => {
  console.error('Backend login provisioning failed. No credential displayed.');
  process.exitCode = 1;
});
