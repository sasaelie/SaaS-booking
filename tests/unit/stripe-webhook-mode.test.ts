import { expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import type { Pool } from 'pg';
import type { DrizzlePgDb } from '../../src/adapters/db/client';
import { StripePaymentAdapter } from '../../src/adapters/payments/stripe-payment.adapter';
import { StripeConnectWebhookAdapter } from '../../src/adapters/payments/stripe-connect-webhook.adapter';
import { StripeFinancialWebhook } from '../../src/adapters/payments/stripe-financial-webhook';
import { StripeSubscriptionWebhook } from '../../src/adapters/payments/saas/webhook';
const stripe = new Stripe('sk_test_synthetic_fixture'),
  secret = 'whsec_synthetic_mode_fixture',
  query = vi.fn(() => {
    throw Error('Unexpected database work');
  }),
  db = { transaction: query } as unknown as DrizzlePgDb,
  pool = { query, connect: query } as unknown as Pool,
  settings = { stripe, priceId: 'price_fixture', appUrl: 'https://application.example' };
function signed(livemode: boolean | undefined) {
  const body = JSON.stringify({
    id: 'evt_mode_fixture',
    type: 'charge.succeeded',
    livemode,
    data: { object: {} },
  });
  return { body, signature: stripe.webhooks.generateTestHeaderString({ payload: body, secret }) };
}
const handlers = [
  {
    name: 'participant',
    build: (live: boolean) => {
      const adapter = new StripePaymentAdapter(stripe, secret, live);
      return (body: string, signature: string) => adapter.verifyWebhookAndParse(body, signature);
    },
  },
  {
    name: 'connect',
    build: (live: boolean) => {
      const adapter = new StripeConnectWebhookAdapter(db, stripe, secret, live);
      return (body: string, signature: string) => adapter.handle(body, signature);
    },
  },
  {
    name: 'finance',
    build: (live: boolean) => {
      const adapter = new StripeFinancialWebhook(db, stripe, secret, live);
      return (body: string, signature: string) => adapter.handle(body, signature);
    },
  },
  {
    name: 'subscription',
    build: (live: boolean) => {
      const adapter = new StripeSubscriptionWebhook(pool, settings, secret, live);
      return (body: string, signature: string) => adapter.handle(body, signature);
    },
  },
];
it.each(handlers)(
  'rejects correctly signed events from the wrong Stripe mode: $name',
  async ({ build }) => {
    for (const live of [true, false]) {
      const event = signed(!live);
      expect(await build(live)(event.body, event.signature)).toMatchObject({
        ok: false,
        error: { code: 'UNAUTHORIZED' },
      });
    }
    expect(query).not.toHaveBeenCalled();
  },
);
it.each(handlers)(
  'rejects signed events with no declared Stripe mode: $name',
  async ({ build }) => {
    const event = signed(undefined);
    expect((await build(true)(event.body, event.signature)).ok).toBe(false);
    expect(query).not.toHaveBeenCalled();
  },
);
it.each(handlers)(
  'preserves matching signed events and rejects invalid signatures: $name',
  async ({ build }) => {
    for (const live of [true, false]) {
      const event = signed(live),
        handle = build(live);
      expect((await handle(event.body, event.signature)).ok).toBe(true);
      expect((await handle(event.body, 'invalid')).ok).toBe(false);
    }
  },
);
