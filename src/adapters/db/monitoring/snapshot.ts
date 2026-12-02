import { sql } from 'drizzle-orm';
import { rows, type Executor } from '../transaction';
import type {
  MonitoringCounts,
  MonitoringSnapshot,
  OperationalRun,
} from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { TIME } from '../../../config/constants';
import { TRANSACTIONAL_MAIL } from '../../../config/transactional-mail';
export async function monitoringSnapshot(
  db: Executor,
  now = new Date(),
): Promise<MonitoringSnapshot> {
  const [counts] = await rows<MonitoringCounts & Record<string, unknown>>(
    db,
    sql`
    SELECT
    (SELECT count(*)::int FROM outbox_jobs WHERE completed_at IS NULL AND (attempts>0 OR last_error IS NOT NULL)
      AND type IN (${sql.join(
        TRANSACTIONAL_MAIL.JOB_TYPES.map((type) => sql`${type}`),
        sql`, `,
      )})) AS "failedMail",
    (SELECT count(*)::int FROM outbox_jobs WHERE completed_at IS NULL AND type='REFUND'
      AND (attempts>0 OR last_error IS NOT NULL OR payload->>'refundStatus'='FAILED')) AS "failedRefund",
    (SELECT count(*)::int FROM outbox_jobs WHERE completed_at IS NULL AND type IN ('FINANCIAL_RECONCILE','FINANCIAL_PAYOUT')
      AND (attempts>0 OR last_error IS NOT NULL)) AS "failedFinancial",
    (SELECT count(*)::int FROM outbox_jobs WHERE completed_at IS NULL
      AND available_at<${new Date(now.getTime() - M.OVERDUE_MINUTES * TIME.MINUTE_MS).toISOString()}::timestamptz) AS overdue,
    (SELECT count(*)::int FROM bookings b LEFT JOIN financial_payments f ON f.booking_id=b.id AND f.organization_id=b.organization_id
      WHERE (b.payment_mode='STRIPE' AND b.status='CONFIRMED' AND b.amount_paid_cents+b.voucher_discount_cents<>b.unit_price_cents)
      OR f.refunded_cents<0 OR f.refunded_cents>f.public_amount_cents) AS "inconsistentPayments",
    COALESCE((SELECT (status='FAILED' OR (status='CLAIMED' AND created_at<${new Date(now.getTime() - M.STUCK_RUN_MINUTES * TIME.MINUTE_MS).toISOString()}::timestamptz))::int FROM operational_alert_deliveries ORDER BY created_at DESC,id DESC LIMIT 1),0) AS "failedAlerts",
    (SELECT count(*)::int FROM organization_access WHERE status='PAST_DUE' AND stripe_subscription_id IS NOT NULL) AS "pastDueSubscriptions"`,
  );
  const [run] = await rows<OperationalRun & Record<string, unknown>>(
    db,
    sql`
    SELECT id,status,started_at AS "startedAt",finished_at AS "finishedAt",completed,deferred
    FROM operational_runs ORDER BY started_at DESC,id DESC LIMIT 1`,
  );
  if (!counts) throw Error('Monitoring counters unavailable');
  return { ...counts, lastRun: run ?? null };
}
