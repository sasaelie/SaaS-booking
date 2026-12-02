import assert from 'node:assert/strict';
import { STRIPE_TEST_VALIDATION as QA } from '../src/config/stripe-test-validation';
import {
  withTestBilling,
  storedStatus,
  storedInvoice,
  evidence,
  type TestBilling,
} from './stripe-test/billing-runtime';
import { nextInvoice, expire } from './stripe-test/billing-clock';
async function renewal(context: TestBilling) {
  const initial = await context.stripe.subscriptions.retrieve(context.subscriptionId);
  assert.equal(initial.status, 'active');
  assert(!initial.cancel_at_period_end, 'Renewal must be enabled');
  const firstInvoice =
    typeof initial.latest_invoice === 'string'
      ? initial.latest_invoice
      : initial.latest_invoice?.id;
  assert(firstInvoice, 'Initial invoice required');
  await storedInvoice(context, firstInvoice);
  const invoice = await nextInvoice(context, initial, 'active');
  assert.equal(invoice.status, 'paid');
  assert.equal(invoice.amount_paid, context.expectedAmountCents);
  await storedStatus(context, 'ACTIVE');
  await storedInvoice(context, invoice.id);
  evidence('renewal', {
    invoiceId: invoice.id,
    amountPaid: invoice.amount_paid,
    applicationStatus: 'ACTIVE',
  });
}
async function failureAndRecovery(context: TestBilling) {
  const before = await context.stripe.subscriptions.retrieve(context.subscriptionId);
  const working =
    typeof before.default_payment_method === 'string'
      ? before.default_payment_method
      : before.default_payment_method?.id;
  assert(working, 'Initial Checkout payment method required');
  const failed = await context.stripe.paymentMethods.attach(QA.FAILED_METHOD, {
    customer: context.customerId,
  });
  try {
    await context.stripe.subscriptions.update(context.subscriptionId, {
      default_payment_method: failed.id,
    });
    const invoice = await nextInvoice(context, before, 'past_due');
    assert.equal(invoice.status, 'open');
    await storedStatus(context, 'PAST_DUE');
    evidence('renewal-failed', { invoiceId: invoice.id, applicationStatus: 'PAST_DUE' });
    await context.stripe.subscriptions.update(context.subscriptionId, {
      default_payment_method: working,
    });
    const paid = await context.stripe.invoices.pay(invoice.id, { payment_method: working });
    assert.equal(paid.status, 'paid');
    assert.equal(paid.amount_paid, context.expectedAmountCents);
    await storedStatus(context, 'ACTIVE');
    await storedInvoice(context, paid.id);
    evidence('recovered', {
      invoiceId: paid.id,
      amountPaid: paid.amount_paid,
      applicationStatus: 'ACTIVE',
    });
  } finally {
    await context.stripe.subscriptions.update(context.subscriptionId, {
      default_payment_method: working,
    });
  }
}
async function run(context: TestBilling) {
  evidence('start', { action: context.action, subscriptionId: context.subscriptionId });
  if (context.action === 'cycle') {
    await renewal(context);
    await failureAndRecovery(context);
  } else if (context.action === 'expire') await expire(context);
  else {
    const subscription = await context.stripe.subscriptions.retrieve(context.subscriptionId);
    if (subscription.status !== 'canceled')
      await context.stripe.subscriptions.cancel(subscription.id);
    await storedStatus(context, 'CANCELED');
    assert((await context.stripe.testHelpers.testClocks.del(context.clockId)).deleted);
    evidence('cleanup', { clockId: context.clockId, deleted: true });
  }
}
void withTestBilling(run).catch((error: unknown) => {
  const details = typeof error === 'object' && error !== null ? error : {};
  const code =
    'code' in details &&
    typeof details.code === 'string' &&
    /^[A-Z_a-z0-9]{1,60}$/u.test(details.code)
      ? details.code
      : 'unknown';
  const name =
    error instanceof Error && /^[A-Z_a-z0-9]{1,60}$/u.test(error.name) ? error.name : 'unknown';
  console.error(JSON.stringify({ privateStripeTest: { stage: 'failed', name, code } }));
  console.error('Scoped Stripe TEST subscription validation failed. No credentials displayed.');
  process.exitCode = 1;
});
