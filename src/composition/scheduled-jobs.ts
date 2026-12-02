import type { Runtime } from './runtime';
import { administration } from './administration';
import { DrizzleOperationalRuns } from '../adapters/db/monitoring/runs';
import { guardUseCase } from '../lib/guard-use-case';
export async function executeScheduledJobs(app: Runtime) {
  const recorder = new DrizzleOperationalRuns(app.db);
  const run = await recorder.start();
  const result = await guardUseCase('ScheduledJobs', 'execute', async () => {
    if (app.env.JOBS_MODE === 'all' && app.env.OPERATIONAL_PURGE_ENABLED === 'true') {
      const retention = await administration(app, '').gdpr.runScheduledUnpaidAnonymization();
      if (!retention.ok) return retention;
    }
    return app.runner.runBatch({
      notificationsOnly: app.env.JOBS_MODE !== 'all',
      ...(app.env.JOBS_CREATED_SINCE ? { createdSince: new Date(app.env.JOBS_CREATED_SINCE) } : {}),
    });
  });
  if (run.ok) await recorder.finish(run.value, result);
  return result;
}
