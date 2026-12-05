import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { expect, it, vi } from 'vitest';
import { db } from './database';
import { financialFixture, pay } from './financial-fixtures';
import { financialPayments, outboxJobs } from '../../src/adapters/db/schema';
import { required } from '../../src/adapters/db/transaction';
import { reconcilePayout } from '../../src/adapters/jobs/reconcile-payout';
import { StripeFinancialWebhook } from '../../src/adapters/payments/stripe-financial-webhook';
import { StripePaymentAdapter } from '../../src/adapters/payments/stripe-payment.adapter';
import { ok } from '../../src/lib/result';

const stripe = new Stripe('sk_test_fixture');
const secret = 'whsec_payout_fixture';
const account = 'acct_fixture';
const payoutId = 'po_fixture';

async function deliverNotificationTwice() {
  const handler = new StripeFinancialWebhook(db, stripe, secret, false);
  const body = JSON.stringify({
    id: 'evt_payout',
    livemode: false,
    account,
    type: 'payout.paid',
    data: { object: { id: payoutId } },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret });
  required(await handler.handle(body, signature));
  required(await handler.handle(body, signature));
}

it('processes a repeated payout notification once per organization and assigns only its own payments', async () => {
  const owner = await financialFixture();
  const other = await financialFixture();
  const first = await pay(owner);
  const second = await pay(other);
  await deliverNotificationTwice();
  const jobs = await db.select().from(outboxJobs).where(eq(outboxJobs.type, 'FINANCIAL_PAYOUT'));
  expect(jobs).toHaveLength(2);
  const job = jobs.find((item) => item.organizationId === owner.organizationId);
  const gateway = new StripePaymentAdapter(stripe, secret, false);
  const lookup = vi
    .spyOn(gateway, 'reconcilePayout')
    .mockResolvedValue(
      ok({
        status: 'paid',
        paymentReferences: [first, second].map((item) => `pi_${item.bookingId}`),
      }),
    );
  expect(
    (
      await reconcilePayout(db, gateway, {
        organizationId: owner.organizationId,
        merchantAccountId: 'acct_elsewhere',
        payoutId,
      })
    ).ok,
  ).toBe(false);
  expect(lookup).not.toHaveBeenCalled();
  required(await reconcilePayout(db, gateway, job?.payload));
  const rows = await db.select().from(financialPayments);
  expect(rows.find((row) => row.bookingId === first.bookingId)).toMatchObject({
    payoutId,
    payoutStatus: 'paid',
  });
  expect(rows.find((row) => row.bookingId === second.bookingId)?.payoutId).toBeNull();
});
