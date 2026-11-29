import { readEnvironment } from '../src/config/env';
import { DATABASE } from '../src/config/database';
import { PUBLIC_TEST } from '../src/config/public-test';
import { createDatabase } from '../src/adapters/db/client';
import { inspectDatabaseRole } from '../src/adapters/db/role-security';
async function main() {
  const parsed = readEnvironment();
  if (!parsed.ok) throw Error('Invalid configuration');
  const env = parsed.value,
    schema = env.DATABASE_SCHEMA ?? DATABASE.DEFAULT_SCHEMA,
    url = new URL(env.DATABASE_URL);
  const { pool } = createDatabase(env.DATABASE_URL, schema, env.DATABASE_SSL_CA);
  try {
    const status = await inspectDatabaseRole(pool, [
      schema,
      `${schema}_simulation`,
      PUBLIC_TEST.SCHEMA,
    ]);
    console.info(
      JSON.stringify({ databaseRoleSecurity: status, host: url.hostname, port: url.port }),
    );
    if (!status.safe) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
void main().catch(() => {
  console.error('Database role check unavailable. No credential displayed.');
  process.exitCode = 1;
});
