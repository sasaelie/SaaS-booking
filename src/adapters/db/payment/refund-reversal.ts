import { and, eq, sql } from 'drizzle-orm';
import { financialEntries } from '../schema';
import type { Transaction } from '../transaction';
import type { FailedRefundInput, RefundBooking } from './refund-failure';
import { REFUND_EVENTS as R } from '../../../config/refunds';
import { ERROR_CODES } from '../../../config/constants';
import { failure } from '../../../lib/errors';
import { ok } from '../../../lib/result';
export async function reverseFinancialRefund(
  tx: Transaction,
  booking: RefundBooking,
  input: FailedRefundInput,
) {
  const [entry] = await tx
    .select()
    .from(financialEntries)
    .where(
      and(
        eq(financialEntries.organizationId, booking.organizationId),
        eq(financialEntries.bookingId, booking.id),
        eq(financialEntries.sourceKey, `${R.SOURCE_PREFIX}${input.refundId}`),
        eq(financialEntries.kind, 'REFUND'),
      ),
    );
  if (!entry) return ok(undefined);
  if (entry.amountCents !== -input.amountCents)
    return failure(ERROR_CODES.CONFLICT, 'RefundWebhook', 'recorded-amount');
  const inserted = await insertReversal(tx, booking, input);
  if (inserted.length)
    await tx.execute(sql`
    UPDATE financial_payments SET refunded_cents=GREATEST(0,refunded_cents-${input.amountCents}),
      status='PENDING',organization_net_cents=NULL,transferred_cents=NULL
    WHERE booking_id=${booking.id} AND organization_id=${booking.organizationId}
  `);
  return ok(undefined);
}
function insertReversal(tx: Transaction, booking: RefundBooking, input: FailedRefundInput) {
  return tx
    .insert(financialEntries)
    .values({
      organizationId: booking.organizationId,
      bookingId: booking.id,
      sourceKey: `${R.REVERSAL_PREFIX}${input.refundId}`,
      kind: 'REFUND',
      amountCents: input.amountCents,
      reference: input.refundId,
    })
    .onConflictDoNothing()
    .returning({ id: financialEntries.id });
}
