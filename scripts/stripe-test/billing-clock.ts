import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { STRIPE_TEST_VALIDATION as QA } from '../../src/config/stripe-test-validation';
import { type TestBilling, waitFor, storedStatus, evidence } from './billing-runtime';
export async function advance(context: TestBilling, frozenTime: number) {
  evidence('clock-advance', { clockId: context.clockId, frozenTime });
  await context.stripe.testHelpers.testClocks.advance(context.clockId, { frozen_time: frozenTime });
  await waitFor(async () => {
    const clock = await context.stripe.testHelpers.testClocks.retrieve(context.clockId);
    assert.notEqual(clock.status, 'internal_failure', 'Stripe clock failed');
    return clock.status === 'ready';
  }, 'Stripe clock advancement timed out');
}
export async function nextInvoice(
  context: TestBilling,
  previous: Stripe.Subscription,
  status: string,
) {
  const end = previous.items.data[0]?.current_period_end;
  assert(end, 'Subscription period end required');
  await advance(context, end + QA.FINALIZATION_SECONDS);
  let subscription = await context.stripe.subscriptions.retrieve(context.subscriptionId);
  assert(
    subscription.latest_invoice && subscription.latest_invoice !== previous.latest_invoice,
    'New renewal invoice required',
  );
  const invoiceId =
    typeof subscription.latest_invoice === 'string'
      ? subscription.latest_invoice
      : subscription.latest_invoice.id;
  if ((await context.stripe.invoices.retrieve(invoiceId)).status === 'draft') {
    const clock = await context.stripe.testHelpers.testClocks.retrieve(context.clockId);
    await advance(context, clock.frozen_time + QA.FINALIZATION_SECONDS);
  }
  await waitFor(async () => {
    subscription = await context.stripe.subscriptions.retrieve(context.subscriptionId);
    const invoice = await context.stripe.invoices.retrieve(invoiceId);
    return subscription.status === status && invoice.status !== 'draft';
  }, 'Renewal did not reach expected provider status');
  const invoice = await context.stripe.invoices.retrieve(invoiceId);
  assert.equal(invoice.currency, 'eur');
  assert.equal(invoice.total, context.expectedAmountCents);
  assert(!invoice.livemode, 'Live invoice forbidden');
  return invoice;
}
export async function expire(context: TestBilling) {
  const subscription = await context.stripe.subscriptions.retrieve(context.subscriptionId);
  assert(
    subscription.cancel_at_period_end,
    'Organizer must cancel renewal in the application first',
  );
  const end = subscription.items.data[0]?.current_period_end;
  assert(end, 'Subscription period required');
  await advance(context, end + QA.FINALIZATION_SECONDS);
  assert.equal(
    (await context.stripe.subscriptions.retrieve(context.subscriptionId)).status,
    'canceled',
  );
  await storedStatus(context, 'CANCELED');
  evidence('expiration', {
    subscriptionId: context.subscriptionId,
    providerStatus: 'canceled',
    applicationStatus: 'CANCELED',
  });
  assert((await context.stripe.testHelpers.testClocks.del(context.clockId)).deleted);
  evidence('cleanup', { clockId: context.clockId, deleted: true });
}
