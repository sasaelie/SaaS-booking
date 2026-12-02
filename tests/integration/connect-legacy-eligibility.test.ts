import { expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { required } from '../../src/adapters/db/transaction';
import { organizations } from '../../src/adapters/db/schema';
import { StripeConnectAdapter } from '../../src/adapters/payments/stripe-connect.adapter';
import { createConnectState } from '../../src/adapters/payments/connect-state';

function legacyAdapter(id: string) {
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    if (path === '/oauth/token') return Response.json({ stripe_user_id: id, scope: 'read_write' });
    if (path === '/v1/accounts/' + id)
      return Response.json({ id, charges_enabled: true, details_submitted: true });
    throw new Error('Unexpected Stripe operation');
  });
  const stripe = new Stripe('sk_test_fixture', {
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(fetch),
  });
  return new StripeConnectAdapter(db, {
    stripe,
    appUrl: 'https://example.test',
    clientId: 'ca_test',
    embeddedEnabled: true,
  });
}
it('reserves OAuth for reconnecting the same legacy account when embedded onboarding is configured', async () => {
  const org = await portalFixture();
  const id = 'acct_preexisting';
  const adapter = legacyAdapter(id);
  const update = (merchantAccountId: string | null) =>
    db
      .update(organizations)
      .set({ merchantAccountId })
      .where(eq(organizations.id, org.organizationId));
  expect((await adapter.authorize(org.actor, org.organizationId)).ok).toBe(false);
  const oldState = required(await createConnectState(db, org.actor, org.organizationId));
  expect((await adapter.callback(org.actor, oldState, 'unused-test')).ok).toBe(false);
  await update(id);
  const reconnect = async () => {
    const { url } = required(await adapter.authorize(org.actor, org.organizationId));
    return new URL(url).searchParams.get('state') ?? '';
  };
  required(await adapter.callback(org.actor, await reconnect(), 'unused-test'));
  const staleState = await reconnect();
  await update('acct_other_identity');
  expect((await adapter.callback(org.actor, staleState, 'unused-test')).ok).toBe(false);
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).merchantAccountId,
  ).toBe('acct_other_identity');
});
