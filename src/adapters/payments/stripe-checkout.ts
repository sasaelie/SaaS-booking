import type Stripe from 'stripe';
import { BOOKING_LIMITS, TIME } from '../../config/constants';
import type { InitiatePaymentInput } from '../../core/ports/payment-gateway.port';
export function checkoutParameters(
  input: InitiatePaymentInput,
  _now: Date,
): Stripe.Checkout.SessionCreateParams {
  const expires_at = Math.ceil(input.expiresAt.getTime() / TIME.SECOND_MS) + 1;
  return {
    mode: 'payment',
    ...(input.embeddedPayments ? {} : { payment_method_types: ['card', 'bancontact'] }),
    customer_email: input.customerEmail,
    expires_at,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata: paymentMetadata(input),
    payment_intent_data: {
      metadata: paymentMetadata(input),
      ...(input.merchantAccountId && input.commissionCents
        ? { application_fee_amount: input.commissionCents }
        : {}),
      ...(input.chargeModel === 'DESTINATION' && input.merchantAccountId
        ? {
            transfer_data: { destination: input.merchantAccountId },
            on_behalf_of: input.merchantAccountId,
          }
        : {}),
    },
    line_items: [
      {
        quantity: BOOKING_LIMITS.SEATS_PER_BOOKING,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.amountCents,
          product_data: { name: input.activityName },
        },
      },
    ],
  };
}
function paymentMetadata(input: InitiatePaymentInput) {
  return {
    organization_id: input.organizationId,
    booking_id: input.bookingId,
    merchant_account_id: input.merchantAccountId ?? '',
    charge_model: input.chargeModel ?? 'DIRECT',
  };
}
