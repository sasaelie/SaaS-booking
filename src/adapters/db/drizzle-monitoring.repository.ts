import { sql } from 'drizzle-orm';
import type { DrizzlePgDb } from './client';
import { atomic, rows } from './transaction';
import { requireOperator } from './portal/authorization';
import { monitoringSnapshot } from './monitoring/snapshot';
import { monitoringJournal } from './monitoring/journal';
import type { MonitoringRepositoryPort, MonitoringSettings } from '../../core/ports/monitoring';
import type { PortalActor } from '../../core/ports/portal-models';
import type { MonitoringFilter, MonitoringSettingsInput } from '../../core/validation/monitoring';
import { ok } from '../../lib/result';
import { MONITORING as M } from '../../config/monitoring';
export class DrizzleMonitoringRepository implements MonitoringRepositoryPort {
  constructor(private readonly db: DrizzlePgDb) {}
  read(actor: PortalActor, filter: MonitoringFilter) {
    return atomic(this.db, 'Monitoring', async (tx) => {
      await requireOperator(tx, actor);
      const snapshot = await monitoringSnapshot(tx);
      const journal = await monitoringJournal(tx, filter);
      const [settings] = await rows<MonitoringSettings & Record<string, unknown>>(
        tx,
        sql`SELECT enabled,email FROM operational_alert_settings WHERE id=${M.ALERT_SETTINGS_ID}`,
      );
      return ok({
        snapshot,
        ...journal,
        settings: settings ?? { enabled: false, email: actor.email },
      });
    });
  }
  saveSettings(actor: PortalActor, input: MonitoringSettingsInput) {
    return atomic(this.db, 'Monitoring', async (tx) => {
      await requireOperator(tx, actor);
      await tx.execute(sql`INSERT INTO operational_alert_settings(id,enabled,email,updated_by)
        VALUES(${M.ALERT_SETTINGS_ID},${input.enabled},${input.email || actor.email},${actor.id})
        ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,email=excluded.email,updated_by=excluded.updated_by,updated_at=now()`);
      await tx.execute(
        sql`INSERT INTO platform_audit(actor_user_id,action) VALUES(${actor.id},'MONITORING_ALERTS_UPDATED')`,
      );
      return ok(undefined);
    });
  }
}
