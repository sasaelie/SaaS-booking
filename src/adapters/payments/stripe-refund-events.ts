import type Stripe from 'stripe';
import type { DrizzlePgDb } from '../db/client';
import { applyFailedRefund } from '../db/payment/refund-failure';
import { RefundEventIdentitySchema, FailedRefundSchema } from './refund-event-validation';
import { REFUND_EVENTS } from '../../config/refunds';
import { ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok } from '../../lib/result';
export async function receiveRefundFailure(db: DrizzlePgDb, stripe: Stripe, event: Stripe.Event) {
  const identity = RefundEventIdentitySchema.safeParse(event.data.object);
  if (!identity.success) return ok(undefined);
  let current;
  try {
    current = await stripe.refunds.retrieve(
      identity.data.id,
      {},
      event.account ? { stripeAccount: event.account } : {},
    );
  } catch {
    return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'RefundWebhook', 'retrieve');
  }
  const refund = FailedRefundSchema.safeParse(current);
  if (
    !refund.success ||
    refund.data.id !== identity.data.id ||
    refund.data.payment_intent !== identity.data.payment_intent
  )
    return failure(ERROR_CODES.UNAUTHORIZED, 'RefundWebhook', 'identity');
  if (!REFUND_EVENTS.FAILED.some((status) => status === refund.data.status)) return ok(undefined);
  return applyFailedRefund(db, {
    refundId: refund.data.id,
    paymentReference: refund.data.payment_intent,
    amountCents: refund.data.amount,
    currency: refund.data.currency.toUpperCase(),
    chargeAccountId: event.account ?? null,
  });
}
