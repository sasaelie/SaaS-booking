import { eq, sql } from 'drizzle-orm';
import { bookings } from '../schema';
import { atomic, rows, type Transaction } from '../transaction';
import type { DrizzlePgDb } from '../client';
import { enqueue } from '../jobs/enqueue';
import { reverseFinancialRefund } from './refund-reversal';
import { REFUND_EVENTS as R, REFUND_STATES } from '../../../config/refunds';
import { ERROR_CODES, JOB_TYPES } from '../../../config/constants';
import { failure } from '../../../lib/errors';
import { ok } from '../../../lib/result';
export interface FailedRefundInput {
  readonly refundId: string;
  readonly paymentReference: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly chargeAccountId: string | null;
}
export type RefundBooking = typeof bookings.$inferSelect;
export function applyFailedRefund(db: DrizzlePgDb, input: FailedRefundInput) {
  return atomic(db, 'RefundWebhook', async (tx) => {
    const [booking] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.paymentReference, input.paymentReference))
      .for('update');
    if (!booking) return ok(undefined);
    const account = booking.chargeModel === 'DIRECT' ? booking.merchantAccountId : null;
    if (
      account !== input.chargeAccountId ||
      booking.currency !== input.currency ||
      input.amountCents > booking.amountPaidCents
    )
      return failure(ERROR_CODES.UNAUTHORIZED, 'RefundWebhook', 'scope');
    const reversal = await reverseFinancialRefund(tx, booking, input);
    if (!reversal.ok) return reversal;
    await dbRefundReview(tx, booking, input);
    await tx
      .update(bookings)
      .set({
        refundStatus: REFUND_STATES.PENDING,
        refundId: input.refundId,
        refundUpdatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));
    if (booking.commercialPlan !== 'LEGACY')
      await enqueue(
        tx,
        booking.organizationId,
        JOB_TYPES.FINANCIAL_RECONCILE,
        `${R.RECONCILE_PREFIX}${input.refundId}`,
        { bookingId: booking.id },
      );
    return ok(undefined);
  });
}
async function dbRefundReview(tx: Transaction, booking: RefundBooking, input: FailedRefundInput) {
  const payload = {
    bookingId: booking.id,
    paymentReference: input.paymentReference,
    amountCents: input.amountCents,
    merchantAccountId: booking.merchantAccountId,
    chargeModel: booking.chargeModel,
    commissionCents: booking.commissionCents,
    idempotencyKey: `${R.REVIEW_PREFIX}${input.refundId}`,
    refundId: input.refundId,
    refundStatus: REFUND_STATES.FAILED,
  };
  const updated = await rows<{ id: string }>(
    tx,
    sql`
    UPDATE outbox_jobs SET completed_at=NULL,last_error=${ERROR_CODES.PAYMENT_PROVIDER_ERROR},
      available_at=${new Date().toISOString()}::timestamptz,
      payload=payload || ${JSON.stringify({ refundId: input.refundId, refundStatus: REFUND_STATES.FAILED })}::jsonb
    WHERE organization_id=${booking.organizationId} AND type=${JOB_TYPES.REFUND}
      AND payload->>'bookingId'=${booking.id} AND payload->>'paymentReference'=${input.paymentReference}
      AND payload->>'amountCents'=${String(input.amountCents)}
      AND (payload->>'refundId'=${input.refundId} OR (payload->>'refundId' IS NULL AND completed_at IS NULL))
    RETURNING id
  `,
  );
  if (!updated.length)
    await enqueue(tx, booking.organizationId, JOB_TYPES.REFUND, payload.idempotencyKey, payload);
}
