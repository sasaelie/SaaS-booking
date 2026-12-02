import { expect, it } from 'vitest';
import Stripe from 'stripe';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { required } from '../../src/adapters/db/transaction';
import { createEmbeddedSession } from '../../src/adapters/payments/connect-embedded';
import { StripeConnectWebhookAdapter } from '../../src/adapters/payments/stripe-connect-webhook.adapter';

function providerWithSessionFailure() {
  const keys: (string | null)[] = [];
  let sessionAttempts = 0;
  let account = '';
  const stripe = new Stripe('sk_test_fixture', {
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(async (input, init) => {
      const path = new URL(String(input)).pathname;
      if (path === '/v1/accounts') {
        keys.push(new Headers(init?.headers).get('idempotency-key'));
        account = `acct_embedded_${keys.length}`;
        return Response.json({ id: account });
      }
      if (path === '/v1/account_sessions') {
        sessionAttempts++;
        if (sessionAttempts === 1)
          return Response.json({ error: { message: 'unavailable' } }, { status: 503 });
        return Response.json({ account, client_secret: 'fixture_secret' });
      }
      throw new Error('Unexpected Stripe operation');
    }),
  });
  return { stripe, keys, current: () => account };
}
it('keeps the assigned account after session failure and rotates it only on signed deauthorization', async () => {
  const org = await portalFixture();
  const { stripe, keys, current } = providerWithSessionFailure();
  const session = () => createEmbeddedSession(db, stripe, org.actor, org.organizationId);
  expect((await session()).ok).toBe(false);
  required(await session());
  expect(keys).toHaveLength(1);
  const old = current();
  const secret = 'whsec_local';
  const handler = new StripeConnectWebhookAdapter(db, stripe, secret, false);
  const payload = JSON.stringify({
    id: 'evt_fixture',
    type: 'account.application.deauthorized',
    account: old,
    livemode: false,
    data: { object: { id: 'ca_fixture' } },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  required(await handler.handle(payload, signature));
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)),
  ).toMatchObject({
    merchantAccountId: null,
    stripeReady: false,
    embeddedPayments: false,
  });
  required(await session());
  expect(current()).not.toBe(old);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBeTruthy();
  expect(new Set(keys).size).toBe(2);
  required(await handler.handle(payload, signature));
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).merchantAccountId,
  ).toBe(current());
});
