import { vi } from 'vitest';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { financialFixture, pay } from './financial-fixtures';
import { bookings, outboxJobs } from '../../src/adapters/db/schema';
import { atomic, required } from '../../src/adapters/db/transaction';
import { recordFinancialRefund } from '../../src/adapters/db/financial-ledger';
import { StripeFinancialWebhook } from '../../src/adapters/payments/stripe-financial-webhook';
import { ok } from '../../src/lib/result';
const stripe = new Stripe('sk_test_refund_event_fixture');
const secret = 'whsec_refund_event_fixture';
export async function refundFailureFixture() {
  const owner = await financialFixture(),
    booking = await pay(owner);
  const reference = `pi_${booking.bookingId}`,
    refundId = `re_${booking.bookingId}`;
  await recordCompletedRefund(booking.bookingId, refundId);
  await completedJob(owner.organizationId, booking.bookingId, reference, refundId);
  const retrieve = vi.spyOn(stripe.refunds, 'retrieve').mockResolvedValue({
    id: refundId,
    payment_intent: reference,
    amount: 3000,
    currency: 'eur',
    status: 'failed',
  } as Stripe.Response<Stripe.Refund>);
  return {
    owner,
    booking,
    reference,
    refundId,
    retrieve,
    handler: new StripeFinancialWebhook(db, stripe, secret, false),
  };
}
async function recordCompletedRefund(bookingId: string, refundId: string) {
  required(
    await atomic(db, 'RefundFixture', async (tx) => {
      await recordFinancialRefund(tx, bookingId, refundId, 3000);
      return ok(undefined);
    }),
  );
  await db
    .update(bookings)
    .set({ refundStatus: 'REFUNDED', refundId })
    .where(eq(bookings.id, bookingId));
}
async function completedJob(
  organizationId: string,
  bookingId: string,
  reference: string,
  refundId: string,
) {
  await db.delete(outboxJobs);
  await db.insert(outboxJobs).values({
    organizationId,
    type: 'REFUND',
    deduplicationKey: `refund:${reference}`,
    completedAt: new Date(),
    payload: {
      bookingId,
      paymentReference: reference,
      amountCents: 3000,
      merchantAccountId: 'acct_fixture',
      chargeModel: 'DESTINATION',
      idempotencyKey: `refund:${reference}`,
      refundId,
      refundStatus: 'SUCCEEDED',
    },
  });
}
export function refundFailureEvent(refundId: string, reference: string, account?: string) {
  const body = JSON.stringify({
    id: 'evt_late_refund_failure',
    livemode: false,
    type: 'refund.failed',
    ...(account ? { account } : {}),
    data: { object: { id: refundId, payment_intent: reference } },
  });
  return { body, signature: stripe.webhooks.generateTestHeaderString({ payload: body, secret }) };
}
