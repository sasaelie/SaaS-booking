import { sql } from 'drizzle-orm';
import type { DrizzlePgDb } from '../client';
import { atomic, rows, type Transaction } from '../transaction';
import { enqueue } from '../jobs/enqueue';
import { participantAccessPredicate } from './access';
import type { TicketRecoveryInput } from '../../../core/validation/ticket-recovery';
import type {
  TicketRecoveryPort,
  TicketRecoveryScope,
} from '../../../core/ports/ticket-recovery.port';
import { JOB_TYPES } from '../../../config/constants';
import { TICKET_RECOVERY as RULES } from '../../../config/ticket-recovery';
import { ok } from '../../../lib/result';
async function allowance(tx: Transaction, now: Date) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${RULES.PREFIX}))`);
  const [count] = await rows<{ total: number }>(
    tx,
    sql`SELECT count(*)::int AS total
    FROM outbox_jobs WHERE deduplication_key LIKE ${`${RULES.PREFIX}%`}
    AND created_at>=${new Date(now.getTime() - RULES.HOUR_MS).toISOString()}::timestamptz`,
  );
  return Math.max(0, Math.min(RULES.MAX_BOOKINGS, RULES.GLOBAL_HOURLY_MAX - (count?.total ?? 0)));
}
export class DrizzleTicketRecovery implements TicketRecoveryPort {
  constructor(private readonly db: DrizzlePgDb) {}
  enqueue(input: TicketRecoveryInput, now: Date) {
    return atomic(this.db, 'TicketRecovery', async (tx) => {
      const limit = await allowance(tx, now);
      if (!limit) return ok([]);
      const matches = await rows<{ id: string; organization_id: string }>(
        tx,
        sql`
        SELECT b.id,b.organization_id FROM bookings b
        JOIN sessions s ON s.id=b.session_id AND s.organization_id=b.organization_id
        JOIN organizations o ON o.id=b.organization_id
        WHERE lower(b.email)=${input.email} AND b.anonymized_at IS NULL
          AND b.status='CONFIRMED' AND NOT s.is_cancelled AND s.ends_at>${now.toISOString()}::timestamptz
          AND ${participantAccessPredicate(now)}
          ${input.organizationSlug ? sql`AND o.slug=${input.organizationSlug}` : sql``}
        ORDER BY s.starts_at,b.id LIMIT ${limit}`,
      );
      const scopes = new Map<string, string[]>();
      for (const booking of matches) {
        const key = `${RULES.PREFIX}${booking.id}:${Math.floor(now.getTime() / RULES.BUCKET_MS)}`;
        await enqueue(tx, booking.organization_id, JOB_TYPES.CONFIRMATION, key, {
          bookingId: booking.id,
        });
        scopes.set(booking.organization_id, [
          ...(scopes.get(booking.organization_id) ?? []),
          booking.id,
        ]);
      }
      return ok(
        Array.from(scopes, ([organizationId, bookingIds]): TicketRecoveryScope => ({
          organizationId,
          bookingIds,
        })),
      );
    });
  }
}
