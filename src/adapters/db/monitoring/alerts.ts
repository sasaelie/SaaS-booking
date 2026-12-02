import { sql } from 'drizzle-orm';
import type { DrizzlePgDb } from '../client';
import { atomic, rows } from '../transaction';
import { monitoringSnapshot } from './snapshot';
import type {
  MonitoringSettings,
  OperationalAlertRepositoryPort,
} from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { TIME } from '../../../config/constants';
import { ok } from '../../../lib/result';
export class DrizzleOperationalAlerts implements OperationalAlertRepositoryPort {
  constructor(private readonly db: DrizzlePgDb) {}
  state() {
    return atomic(this.db, 'MonitoringAlert', async (tx) => {
      const [settings] = await rows<MonitoringSettings & Record<string, unknown>>(
        tx,
        sql`SELECT enabled,email FROM operational_alert_settings WHERE id=${M.ALERT_SETTINGS_ID}`,
      );
      return ok({ snapshot: await monitoringSnapshot(tx), settings: settings ?? null });
    });
  }
  claim(key: string) {
    return atomic(this.db, 'MonitoringAlert', async (tx) => {
      await tx.execute(
        sql`DELETE FROM operational_alert_deliveries WHERE created_at<${new Date(Date.now() - M.RETENTION_DAYS * TIME.DAY_MS).toISOString()}::timestamptz`,
      );
      const [entry] = await rows<{ id: string }>(
        tx,
        sql`INSERT INTO operational_alert_deliveries(alert_key,status) VALUES(${key},'CLAIMED') ON CONFLICT(alert_key) DO NOTHING RETURNING id`,
      );
      return ok(entry?.id ?? null);
    });
  }
  finish(id: string, messageId: string | null) {
    return atomic(this.db, 'MonitoringAlert', async (tx) => {
      await tx.execute(
        sql`UPDATE operational_alert_deliveries SET status=${messageId ? 'SENT' : 'FAILED'},message_id=${messageId} WHERE id=${id} AND status='CLAIMED'`,
      );
      return ok(undefined);
    });
  }
}
