import { expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, pool } from './database';
import { portalFixture } from './portal-fixtures';
import { billingStripe } from './billing-fixtures';
import { StripeSubscriptionWebhook } from '../../src/adapters/payments/saas/webhook';
import { organizationAccess } from '../../src/adapters/db/schema/saas';
import { financialEntries } from '../../src/adapters/db/schema';
import { required } from '../../src/adapters/db/transaction';
import { SAAS } from '../../src/config/constants';
const secret = 'whsec_local_invoice_state';
async function fixture() {
  const owner = await portalFixture();
  const mock = billingStripe();
  mock.state.organizationId = owner.organizationId;
  await db
    .update(organizationAccess)
    .set({ stripeCustomerId: 'cus_local' })
    .where(eq(organizationAccess.organizationId, owner.organizationId));
  const handler = new StripeSubscriptionWebhook(pool, mock.settings, secret, false);
  const invoice = {
    id: 'in_local',
    customer: 'cus_local',
    currency: 'eur',
    status: 'paid',
    amount_paid: 2900,
    parent: { subscription_details: { subscription: 'sub_current' } },
    created: Math.floor(Date.now() / 1000),
    status_transitions: { paid_at: Math.floor(Date.now() / 1000) },
  };
  async function send(type: string, id = crypto.randomUUID(), account?: string) {
    const body = JSON.stringify({ id, type, account, livemode: false, data: { object: invoice } });
    return handler.handle(
      body,
      mock.stripe.webhooks.generateTestHeaderString({ payload: body, secret }),
    );
  }
  return { ...owner, ...mock, invoice, send };
}
it('synchronizes failed subscription payments and records the incident once without inventing revenue', async () => {
  const input = await fixture();
  input.state.subscriptionStatus = 'past_due';
  required(await input.send('invoice.payment_failed', 'evt_failed_invoice'));
  required(await input.send('invoice.payment_failed', 'evt_failed_invoice'));
  const [access] = await db.select().from(organizationAccess);
  expect(access?.status).toBe('PAST_DUE');
  expect(await db.select().from(financialEntries)).toHaveLength(0);
  expect(
    (
      await pool.query(
        "SELECT event_type FROM saas_billing_events WHERE event_type='SUBSCRIPTION_PAYMENT_FAILED'",
      )
    ).rowCount,
  ).toBe(1);
});
it('restores current subscription state when invoice.paid arrives without a subscription update', async () => {
  const input = await fixture();
  await db
    .update(organizationAccess)
    .set({ status: 'PAST_DUE' })
    .where(eq(organizationAccess.organizationId, input.organizationId));
  required(await input.send('invoice.paid', 'evt_paid_invoice'));
  required(await input.send('invoice.paid', 'evt_paid_invoice'));
  expect((await db.select().from(organizationAccess))[0]?.status).toBe('ACTIVE');
  expect(await db.select().from(financialEntries)).toHaveLength(1);
});
it('acknowledges concurrent paid invoice notifications after a brief lock and records revenue once', async () => {
  const input = await fixture();
  const client = await pool.connect();
  const key = `billing:${input.organizationId}`;
  await client.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [key]);
  const deliveries = Promise.all([
    input.send('invoice.paid', 'evt_paid_one'),
    input.send('invoice.paid', 'evt_paid_two'),
  ]);
  try {
    await new Promise((resolve) => setTimeout(resolve, SAAS.WEBHOOK_LOCK_POLL_MS));
  } finally {
    await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [key]);
    client.release();
  }
  expect((await deliveries).every((result) => result.ok)).toBe(true);
  expect(await db.select().from(financialEntries)).toHaveLength(1);
  expect((await pool.query('SELECT event_id FROM saas_billing_events')).rowCount).toBe(2);
});
it('does not apply connected-account subscription invoices to the platform subscription ledger', async () => {
  const input = await fixture();
  required(await input.send('invoice.paid', 'evt_foreign_invoice', 'acct_external'));
  expect(await db.select().from(financialEntries)).toHaveLength(0);
  expect((await db.select().from(organizationAccess))[0]?.status).toBe('INACTIVE');
});
it('refuses a subscription invoice whose local customer belongs to another organization', async () => {
  const input = await fixture();
  await db
    .update(organizationAccess)
    .set({ stripeCustomerId: 'cus_foreign' })
    .where(eq(organizationAccess.organizationId, input.organizationId));
  input.state.subscriptionStatus = 'past_due';
  expect((await input.send('invoice.payment_failed')).ok).toBe(false);
  expect((await db.select().from(organizationAccess))[0]?.status).toBe('INACTIVE');
  expect(await db.select().from(financialEntries)).toHaveLength(0);
});
it('rejects a failed invoice whose customer differs from its referenced subscription', async () => {
  const input = await fixture();
  input.invoice.customer = 'cus_different';
  input.state.subscriptionStatus = 'past_due';
  expect((await input.send('invoice.payment_failed')).ok).toBe(false);
  expect((await db.select().from(organizationAccess))[0]?.status).toBe('INACTIVE');
});
