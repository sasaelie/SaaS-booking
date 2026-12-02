import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { z } from 'zod';
import { readEnvironment } from '../../src/config/env';
import { stripeTestEnabled } from '../../src/config/staging';
import { SAAS } from '../../src/config/constants';
import { STRIPE_TEST_VALIDATION as QA } from '../../src/config/stripe-test-validation';
import { COMMERCIAL } from '../../src/config/commercial';
import { createDatabase } from '../../src/adapters/db/client';
import { required } from '../../src/adapters/db/transaction';
const Arguments = z.tuple([
  z.uuid(),
  z.string().regex(QA.SLUG),
  z.string().regex(/^acct_[A-Za-z0-9]+$/u),
  z.string().regex(/^clock_[A-Za-z0-9]+$/u),
  z.string().regex(/^cus_[A-Za-z0-9]+$/u),
  z.enum(['cycle', 'expire', 'cleanup']),
]);
export type TestBilling = Awaited<ReturnType<typeof validated>>;
async function validated(pool: ReturnType<typeof createDatabase>['pool'], stripe: Stripe) {
  const [organizationId, slug, accountId, clockId, customerId, action] = Arguments.parse(
    process.argv.slice(2),
  );
  assert.equal((await stripe.accounts.retrieve(null)).id, accountId, 'Unexpected TEST account');
  evidence('account-verified', { accountId });
  const result = await pool.query<{ stripe_subscription_id: string | null }>(
    `SELECT a.stripe_subscription_id FROM organization_access a JOIN organizations o ON o.id=a.organization_id
     WHERE o.id=$1 AND o.slug=$2 AND a.stripe_customer_id=$3 AND a.complimentary=false`,
    [organizationId, slug, customerId],
  );
  assert.equal(result.rowCount, 1, 'Expected one scoped TEST organization');
  await validateCustomer(stripe, customerId, clockId, organizationId);
  evidence('customer-verified', { customerId, clockId });
  const clock = await stripe.testHelpers.testClocks.retrieve(clockId);
  assert(!clock.livemode && clock.name?.endsWith(slug.slice(-8)), 'Unexpected clock');
  const subscriptionId = result.rows[0]?.stripe_subscription_id;
  assert(subscriptionId && subscriptionId.startsWith('sub_'), 'Application subscription required');
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  assert(!subscription.livemode, 'Live subscription forbidden');
  assert.equal(subscription.customer, customerId, 'Unexpected subscription customer');
  assert.equal(
    subscription.metadata['organization_id'],
    organizationId,
    'Unexpected subscription organization',
  );
  return {
    pool,
    stripe,
    organizationId,
    clockId,
    customerId,
    subscriptionId,
    action,
    expectedAmountCents: subscriptionAmount(subscription),
  };
}
async function validateCustomer(
  stripe: Stripe,
  customerId: string,
  clockId: string,
  organizationId: string,
) {
  const customer = await stripe.customers.retrieve(customerId);
  assert(!customer.deleted && !customer.livemode, 'Expected TEST customer');
  assert.equal(customer.test_clock, clockId, 'Expected isolated test clock');
  assert.equal(
    customer.metadata['organization_id'],
    organizationId,
    'Unexpected customer organization',
  );
  assert(customer.metadata['qa_run']?.startsWith(QA.RUN_PREFIX), 'QA metadata required');
}
function subscriptionAmount(subscription: Stripe.Subscription) {
  const price = subscription.items.data[0]?.price;
  const interval = price?.recurring?.interval;
  assert(
    price && (interval === 'month' || interval === 'year'),
    'Monthly or annual price required',
  );
  const expected = interval === 'year' ? COMMERCIAL.ANNUAL_CENTS : COMMERCIAL.MONTHLY_CENTS;
  assert.equal(price.unit_amount, expected, 'Unexpected TEST subscription amount');
  assert.equal(price.currency, 'eur', 'Unexpected TEST currency');
  assert.equal(price.tax_behavior, COMMERCIAL.PRICE_TAX_BEHAVIOR, 'Inclusive price required');
  return expected;
}
export async function withTestBilling(run: (context: TestBilling) => Promise<void>) {
  const env = required(readEnvironment());
  assert(
    stripeTestEnabled(env) && env.STRIPE_SECRET_KEY,
    'Private staging with Stripe TEST required',
  );
  const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
    timeout: SAAS.PROVIDER_TIMEOUT_MS,
    maxNetworkRetries: 1,
  });
  const { pool } = createDatabase(env.DATABASE_URL, env.DATABASE_SCHEMA, env.DATABASE_SSL_CA);
  try {
    await run(await validated(pool, stripe));
  } finally {
    await pool.end();
  }
}
export async function waitFor(check: () => Promise<boolean>, label: string) {
  for (let attempt = 0; attempt < QA.POLL_ATTEMPTS; attempt++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, QA.POLL_MS));
  }
  throw Error(label);
}
export async function storedStatus(context: TestBilling, status: string) {
  await waitFor(async () => {
    const result = await context.pool.query<{ status: string }>(
      'SELECT status FROM organization_access WHERE organization_id=$1 AND stripe_subscription_id=$2',
      [context.organizationId, context.subscriptionId],
    );
    return result.rows[0]?.status === status;
  }, 'Signed webhook did not synchronize the subscription');
}
export function evidence(stage: string, values: Readonly<Record<string, unknown>>) {
  console.info(JSON.stringify({ privateStripeTest: { stage, ...values, realPayments: false } }));
}
export async function storedInvoice(context: TestBilling, invoiceId: string) {
  await waitFor(async () => {
    const result = await context.pool.query<{ count: number; amount: number }>(
      `SELECT count(*)::int AS count,max(amount_cents)::int AS amount FROM financial_entries
       WHERE organization_id=$1 AND source_key=$2 AND kind='SUBSCRIPTION'`,
      [context.organizationId, `subscription:${invoiceId}`],
    );
    return result.rows[0]?.count === 1 && result.rows[0]?.amount === context.expectedAmountCents;
  }, 'Paid invoice was not recorded exactly once');
}
