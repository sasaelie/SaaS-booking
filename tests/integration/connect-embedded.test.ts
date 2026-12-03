import { expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { required } from '../../src/adapters/db/transaction';
import { organizations } from '../../src/adapters/db/schema';
import { StripeConnectAdapter } from '../../src/adapters/payments/stripe-connect.adapter';
import { StripeConnectWebhookAdapter } from '../../src/adapters/payments/stripe-connect-webhook.adapter';

const accountId = 'acct_embedded_fixture';
function provider() {
  let sessions = 0;
  let payouts = false;
  const request = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path === '/v1/accounts') return Response.json({ id: accountId });
    if (path === '/v1/account_sessions') {
      sessions += 1;
      expect(new URLSearchParams(String(init?.body)).get('account')).toBe(accountId);
      return Response.json({ account: accountId, client_secret: `test-secret-${sessions}` });
    }
    if (path === `/v1/accounts/${accountId}`)
      return Response.json({
        id: accountId,
        details_submitted: true,
        charges_enabled: true,
        payouts_enabled: payouts,
        requirements: { currently_due: payouts ? [] : ['individual.verification.document'] },
      });
    throw new Error('Unexpected Stripe operation');
  });
  const stripe = new Stripe('sk_test_local', {
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(request),
  });
  return {
    stripe,
    request,
    enablePayouts: () => {
      payouts = true;
    },
  };
}
function gateway(stripe: Stripe) {
  return new StripeConnectAdapter(db, {
    stripe,
    appUrl: 'https://example.test',
    clientId: undefined,
    embeddedEnabled: true,
  });
}
it('binds one account per organization and renews onboarding-only sessions on retries', async () => {
  const org = await portalFixture();
  const foreign = await portalFixture();
  const { stripe, request } = provider();
  const adapter = gateway(stripe);
  expect((await adapter.embeddedSession(foreign.actor, org.organizationId)).ok).toBe(false);
  expect((await adapter.refreshEmbedded(foreign.actor, org.organizationId)).ok).toBe(false);
  expect(request).not.toHaveBeenCalled();
  const results = await Promise.all([
    adapter.embeddedSession(org.actor, org.organizationId),
    adapter.embeddedSession(org.actor, org.organizationId),
  ]);
  expect(new Set(results.map((result) => required(result).clientSecret)).size).toBe(2);
  const creations = request.mock.calls.filter(([url]) => String(url).endsWith('/v1/accounts'));
  expect(creations).toHaveLength(1);
  const params = new URLSearchParams(String(creations[0]?.[1]?.body));
  expect(params.get('controller[fees][payer]')).toBe('account');
  expect(params.get('controller[losses][payments]')).toBe('stripe');
  expect(params.get('country')).toBeNull();
  const sessionParams = request.mock.calls
    .filter(([url]) => String(url).endsWith('/v1/account_sessions'))
    .map(([, init]) => [...new URLSearchParams(String(init?.body)).keys()]);
  expect(sessionParams).toEqual(
    Array(2).fill(['account', 'components[account_onboarding][enabled]']),
  );
  const fresh = required(await org.repository.getOrganization(org.actor, org.organizationId));
  expect(fresh).toMatchObject({ merchantAccountId: accountId, stripeReady: false });
});
it('resumes missing requirements and uses provider readiness for both charges and payouts', async () => {
  const org = await portalFixture();
  const { stripe, enablePayouts } = provider();
  const adapter = gateway(stripe);
  required(await adapter.embeddedSession(org.actor, org.organizationId));
  expect(required(await adapter.refreshEmbedded(org.actor, org.organizationId))).toEqual({
    ready: false,
    status: 'needs_information',
  });
  const webhook = new StripeConnectWebhookAdapter(db, stripe, 'whsec_local', false);
  async function deliver(id: string) {
    const payload = JSON.stringify({
      id: 'evt_fixture',
      type: 'account.updated',
      account: accountId,
      livemode: false,
      data: { object: { id, charges_enabled: true, payouts_enabled: true } },
    });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_local' });
    return webhook.handle(payload, signature);
  }
  expect((await deliver('acct_different')).ok).toBe(false);
  required(await deliver(accountId));
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).stripeReady,
  ).toBe(false);
  enablePayouts();
  required(await deliver(accountId));
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).stripeReady,
  ).toBe(true);
  expect(required(await adapter.refreshEmbedded(org.actor, org.organizationId))).toEqual({
    ready: true,
    status: 'active',
  });
});
it('preserves existing connected and platform accounts when an owner requests embedded onboarding', async () => {
  const org = await portalFixture();
  const { stripe, request } = provider();
  const adapter = gateway(stripe);
  for (const settings of [
    { merchantAccountId: 'acct_legacy', usesPlatformPayments: false },
    { merchantAccountId: null, usesPlatformPayments: true },
  ]) {
    await db.update(organizations).set(settings).where(eq(organizations.id, org.organizationId));
    expect((await adapter.embeddedSession(org.actor, org.organizationId)).ok).toBe(false);
    expect((await adapter.refreshEmbedded(org.actor, org.organizationId)).ok).toBe(false);
  }
  expect(request).not.toHaveBeenCalled();
});
