import { afterEach, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { reconcileStripePayment } from '../../src/adapters/payments/stripe-reconciliation';

const stripe = new Stripe('sk_test_example');
const input = {
  organizationId: 'org',
  bookingId: 'booking',
  paymentReference: 'pi_test',
  merchantAccountId: 'acct_test',
  chargeModel: 'DIRECT',
  commissionCents: 133,
} as const;

function directCharge(applicationFee: number, processorFee: number) {
  return {
    status: 'succeeded',
    metadata: { organization_id: input.organizationId, booking_id: input.bookingId },
    application_fee_amount: input.commissionCents,
    latest_charge: {
      id: 'ch_test',
      amount: 2500,
      amount_refunded: 0,
      application_fee: 'fee_test',
      balance_transaction: {
        id: 'txn_test',
        currency: 'eur',
        fee: applicationFee + processorFee,
        fee_details: [
          { type: 'application_fee', amount: applicationFee },
          { type: 'stripe_fee', amount: processorFee },
        ],
      },
    },
  };
}

afterEach(() => vi.restoreAllMocks());

it('reconciles the connected charge without counting MTVC commission twice', async () => {
  vi.spyOn(stripe.applicationFees, 'retrieve').mockResolvedValue({
    account: input.merchantAccountId,
    charge: 'ch_test',
    amount: 133,
    currency: 'eur',
    amount_refunded: 0,
  } as Stripe.Response<Stripe.ApplicationFee>);
  const retrieve = vi
    .spyOn(stripe.paymentIntents, 'retrieve')
    .mockResolvedValue(directCharge(133, 63) as unknown as Stripe.Response<Stripe.PaymentIntent>);
  expect(await reconcileStripePayment(stripe, input)).toMatchObject({
    ok: true,
    value: { amountCents: 2500, stripeFeeCents: 63, transferredCents: null },
  });
  expect(stripe.applicationFees.retrieve).toHaveBeenCalledWith('fee_test');
  expect(retrieve).toHaveBeenCalledWith(input.paymentReference, expect.anything(), {
    stripeAccount: input.merchantAccountId,
  });
});

it('does not book a partial or mismatched balance fee breakdown as final', async () => {
  vi.spyOn(stripe.paymentIntents, 'retrieve').mockResolvedValue(
    directCharge(0, 196) as unknown as Stripe.Response<Stripe.PaymentIntent>,
  );
  expect((await reconcileStripePayment(stripe, input)).ok).toBe(false);
});

it('keeps fees from an unrelated connected account out of the platform accounts', async () => {
  vi.spyOn(stripe.paymentIntents, 'retrieve').mockResolvedValue(
    directCharge(133, 63) as unknown as Stripe.Response<Stripe.PaymentIntent>,
  );
  vi.spyOn(stripe.applicationFees, 'retrieve').mockResolvedValue({
    account: 'acct_other',
    charge: 'ch_test',
    amount: 133,
    currency: 'eur',
    amount_refunded: 0,
  } as Stripe.Response<Stripe.ApplicationFee>);
  expect((await reconcileStripePayment(stripe, input)).ok).toBe(false);
});
