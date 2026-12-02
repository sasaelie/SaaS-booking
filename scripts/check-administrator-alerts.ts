import { readEnvironment } from '../src/config/env';
import { createDatabase } from '../src/adapters/db/client';
import { DrizzleOperationalAlerts } from '../src/adapters/db/monitoring/alerts';
import { NotifyPlatformAnomaliesUseCase } from '../src/core/use-cases/notify-platform-anomalies.use-case';
import { providers } from '../src/composition/providers';
import { required } from '../src/adapters/db/transaction';
import { STAGING } from '../src/config/staging';
async function main() {
  const env = required(readEnvironment());
  if (
    env.APP_ENVIRONMENT !== STAGING.MODE ||
    env.PAYMENTS_ENABLED !== STAGING.DISABLED ||
    env.MAIL_DELIVERY_MODE !== 'test'
  )
    throw Error('This diagnostic requires TEST e-mail delivery and real payments disabled');
  const { db, pool } = createDatabase(env.DATABASE_URL, env.DATABASE_SCHEMA, env.DATABASE_SSL_CA);
  try {
    const repository = new DrizzleOperationalAlerts(db);
    const state = required(await repository.state());
    if (!state.settings?.enabled) throw Error('Administrator alerts are not enabled');
    const result = await new NotifyPlatformAnomaliesUseCase(
      repository,
      providers(env).mail,
      {
        jobsMode: env.JOBS_MODE ?? 'disabled',
        cronConfigured: Boolean(env.CRON_SECRET),
        mailMode: env.MAIL_DELIVERY_MODE,
      },
      env.NEXT_PUBLIC_APP_URL,
    ).execute();
    required(result);
    const statuses = await pool.query<{ status: string; count: string }>(
      "SELECT status,count(*)::text FROM operational_alert_deliveries WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' GROUP BY status",
    );
    console.info(
      JSON.stringify({
        administratorAlerts: { enabled: true, mode: 'test', deliveries: statuses.rows },
      }),
    );
  } finally {
    await pool.end();
  }
}
void main().catch(() => {
  console.error('Administrator alert diagnostic failed. No credentials or recipient displayed.');
  process.exitCode = 1;
});
