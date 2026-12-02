import Stripe from 'stripe';
import { afterEach, expect, it, vi } from 'vitest';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { required } from '../../src/adapters/db/transaction';
import {
  createEmbeddedSession,
  refreshEmbeddedAccount,
} from '../../src/adapters/payments/connect-embedded';

afterEach(() => vi.restoreAllMocks());
function stripeWith(response: Response) {
  const request = vi.fn(async () => response);
  const stripe = new Stripe('sk_test_fixture', {
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(request),
  });
  return { stripe, request };
}
it('keeps the Stripe refusal private and correlates it with the server request journal', async () => {
  const org = await portalFixture();
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { stripe, request } = stripeWith(
    Response.json(
      {
        error: { type: 'invalid_request_error', message: 'private-provider-details' },
      },
      { status: 403, headers: { 'request-id': 'req_TestConnect' } },
    ),
  );
  const result = await createEmbeddedSession(db, stripe, org.actor, org.organizationId);
  expect(result).toMatchObject({ ok: false, error: { code: 'PAYMENT_PROVIDER_ERROR' } });
  expect(JSON.stringify(result)).not.toMatch(
    /req_TestConnect|private-provider-details|permission_denied/,
  );
  const logs = logged.mock.calls.flat().join(' ');
  expect(logs).toContain('permission_denied status=403 request=req_TestConnect');
  expect(logs).not.toContain('private-provider-details');
  expect(required(await refreshEmbeddedAccount(db, stripe, org.actor, org.organizationId))).toEqual(
    {
      ready: false,
      status: 'new',
    },
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).merchantAccountId,
  ).toBeNull();
});
it('reports failed SQL audit persistence as internal and rolls back an assigned account', async () => {
  const org = await portalFixture();
  const { stripe, request } = stripeWith(Response.json({ id: 'acct_failure_fixture' }));
  const transaction = db.transaction.bind(db);
  vi.spyOn(db, 'transaction').mockImplementationOnce((action, config) =>
    transaction(async (tx) => {
      vi.spyOn(tx, 'insert').mockImplementationOnce(() => {
        throw new Error('test data constraint');
      });
      return action(tx);
    }, config),
  );
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const result = await createEmbeddedSession(db, stripe, org.actor, org.organizationId);
  expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } });
  expect(logged.mock.calls.flat().join(' ')).not.toMatch(
    /PAYMENT_PROVIDER_ERROR|test data constraint/,
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(
    required(await org.repository.getOrganization(org.actor, org.organizationId)).merchantAccountId,
  ).toBeNull();
});
