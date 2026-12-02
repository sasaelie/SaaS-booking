import { after } from 'next/server';
import type { Runtime } from './runtime';
import type { Environment } from '../config/env';
import type { PortalIdentityPort } from '../core/ports/portal-identity.port';
import type { MonitoringConfiguration } from '../core/ports/monitoring';
import { MonitoringUseCase } from '../core/use-cases/portal/monitoring.use-case';
import { NotifyPlatformAnomaliesUseCase } from '../core/use-cases/notify-platform-anomalies.use-case';
import { DrizzleMonitoringRepository } from '../adapters/db/drizzle-monitoring.repository';
import { DrizzleOperationalAlerts } from '../adapters/db/monitoring/alerts';
export function monitoringConfiguration(env: Environment): MonitoringConfiguration {
  return {
    jobsMode: env.JOBS_MODE ?? 'disabled',
    cronConfigured: Boolean(env.CRON_SECRET),
    mailMode: env.MAIL_DELIVERY_MODE ?? 'disabled',
  };
}
export function platformMonitoring(app: Runtime, identity: PortalIdentityPort) {
  return new MonitoringUseCase(
    identity,
    new DrizzleMonitoringRepository(app.db),
    monitoringConfiguration(app.env),
  );
}
export function schedulePlatformAlerts(app: Runtime) {
  after(async () => {
    await new NotifyPlatformAnomaliesUseCase(
      new DrizzleOperationalAlerts(app.db),
      app.services.mail,
      monitoringConfiguration(app.env),
      app.env.NEXT_PUBLIC_APP_URL,
    ).execute();
  });
}
