import { readEnvironment } from '../src/config/env';
import { createDatabase } from '../src/adapters/db/client';
import { monitoringSnapshot } from '../src/adapters/db/monitoring/snapshot';
import { monitoringChecks } from '../src/core/domain/monitoring';
import { required } from '../src/adapters/db/transaction';
async function main() {
  const env = required(readEnvironment());
  const { db, pool } = createDatabase(env.DATABASE_URL, env.DATABASE_SCHEMA, env.DATABASE_SSL_CA);
  try {
    const snapshot = await monitoringSnapshot(db);
    const checks = monitoringChecks(snapshot, {
      jobsMode: env.JOBS_MODE ?? 'disabled',
      cronConfigured: Boolean(env.CRON_SECRET),
      mailMode: env.MAIL_DELIVERY_MODE ?? 'disabled',
    });
    console.info(JSON.stringify({ checkedAt: new Date(), lastRun: snapshot.lastRun, checks }));
    if (checks.some((check) => check.level === 'critical')) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
void main().catch(() => {
  console.error('Operational check unavailable. No credential or personal data displayed.');
  process.exitCode = 2;
});
