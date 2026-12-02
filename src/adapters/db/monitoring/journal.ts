import { sql } from 'drizzle-orm';
import { rows, type Executor } from '../transaction';
import type { MonitoringEvent } from '../../../core/ports/monitoring';
import type { MonitoringFilter } from '../../../core/validation/monitoring';
import { TIME } from '../../../config/constants';
import { TRANSACTIONAL_MAIL } from '../../../config/transactional-mail';
import { STRIPE_BILLING } from '../../../config/stripe-billing';
const mailTypes = sql.join(
  TRANSACTIONAL_MAIL.JOB_TYPES.map((type) => sql`${type}`),
  sql`, `,
);
function journalSource() {
  return sql`WITH events AS (
    SELECT 'job:'||j.id AS id,o.name AS "organizationName",
      CASE WHEN j.type IN (${mailTypes}) THEN 'MAIL' WHEN j.type='REFUND' THEN 'REFUND' WHEN j.type IN ('FINANCIAL_RECONCILE','FINANCIAL_PAYOUT') THEN 'PAYMENT' ELSE 'SYSTEM' END AS category,
      CASE WHEN j.completed_at IS NOT NULL THEN 'info' WHEN j.attempts>0 OR j.last_error IS NOT NULL THEN 'critical' ELSE 'warning' END AS level,
      CASE WHEN j.completed_at IS NOT NULL AND j.type IN (${mailTypes}) AND j.payload->>'mailMessageId' IS NOT NULL THEN 'MAIL_ACCEPTED' WHEN j.completed_at IS NOT NULL THEN 'JOB_COMPLETED' WHEN j.attempts>0 OR j.last_error IS NOT NULL THEN 'JOB_RETRY' ELSE 'JOB_PENDING' END AS code,
      j.type,COALESCE(j.completed_at,j.created_at) AS "occurredAt"
    FROM outbox_jobs j JOIN organizations o ON o.id=j.organization_id
    UNION ALL SELECT 'audit:'||a.id,o.name,'ACCESS','info',a.action,NULL,a.created_at FROM platform_audit a LEFT JOIN organizations o ON o.id=a.organization_id
    UNION ALL SELECT 'billing:'||b.event_id,o.name,'PAYMENT',CASE WHEN b.event_type=${STRIPE_BILLING.PAYMENT_FAILED} THEN 'critical' ELSE 'info' END,b.event_type,NULL,b.created_at FROM saas_billing_events b JOIN organizations o ON o.id=b.organization_id WHERE b.event_type IS NOT NULL
    UNION ALL SELECT 'payment:'||b.id,o.name,'PAYMENT','info','PAYMENT_CONFIRMED',NULL,b.confirmed_at FROM bookings b JOIN organizations o ON o.id=b.organization_id WHERE b.payment_mode='STRIPE' AND b.confirmed_at IS NOT NULL AND b.amount_paid_cents>0
    UNION ALL SELECT 'run:'||r.id,NULL,'SYSTEM',CASE WHEN r.status='FAILED' THEN 'critical' ELSE 'info' END,'RUN_'||r.status,NULL,COALESCE(r.finished_at,r.started_at) FROM operational_runs r
    UNION ALL SELECT 'alert:'||a.id,NULL,'SYSTEM',CASE WHEN a.status='FAILED' THEN 'critical' ELSE 'info' END,CASE WHEN a.status='SENT' THEN 'ADMIN_ALERT_SENT' WHEN a.status='FAILED' THEN 'ADMIN_ALERT_FAILED' ELSE 'JOB_PENDING' END,NULL,a.created_at FROM operational_alert_deliveries a
  )`;
}
export async function monitoringJournal(db: Executor, filter: MonitoringFilter, now = new Date()) {
  const conditions = sql`"occurredAt">=${new Date(now.getTime() - filter.days * TIME.DAY_MS).toISOString()}::timestamptz
    ${filter.category ? sql`AND category=${filter.category}` : sql``}
    ${filter.level ? sql`AND level=${filter.level}` : sql``}
    ${filter.search ? sql`AND position(lower(${filter.search}) in lower(COALESCE("organizationName",'')))>0` : sql``}`;
  const [count] = await rows<{ total: number }>(
    db,
    sql`${journalSource()} SELECT count(*)::int AS total FROM events WHERE ${conditions}`,
  );
  const total = count?.total ?? 0;
  const page = Math.min(filter.page, Math.max(1, Math.ceil(total / filter.pageSize)));
  const entries = await rows<MonitoringEvent & Record<string, unknown>>(
    db,
    sql`${journalSource()}
    SELECT * FROM events WHERE ${conditions} ORDER BY "occurredAt" DESC,id DESC LIMIT ${filter.pageSize} OFFSET ${(page - 1) * filter.pageSize}`,
  );
  return { entries, total, page, pageSize: filter.pageSize };
}
