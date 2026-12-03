import Stripe from 'stripe';
import { afterEach, expect, it, vi } from 'vitest';
import { callEmbeddedStripe } from '../../src/adapters/payments/connect-diagnostics';

afterEach(() => vi.restoreAllMocks());
it.each([
  [
    new Stripe.errors.StripeInvalidRequestError({
      message: "You can only create new accounts if you've signed up for Connect.",
      requestId: 'req_Test123',
      statusCode: 400,
    }),
    'connect_not_activated status=400 request=req_Test123',
  ],
  [new Stripe.errors.StripePermissionError({ statusCode: 403 }), 'permission_denied status=403'],
  [
    new Stripe.errors.StripeInvalidRequestError({
      param: 'controller[fees][payer]',
      code: 'parameter_unknown',
      statusCode: 400,
    }),
    'invalid_request status=400 code=parameter_unknown param=controller[fees][payer]',
  ],
  [
    new Stripe.errors.StripeInvalidRequestError({
      message: 'Please visit https://dashboard.stripe.com/settings/connect/platform-profile.',
    }),
    'connect_platform_profile_required',
  ],
  [
    new Stripe.errors.StripeInvalidRequestError({
      message:
        'Please visit https://other.example/https://dashboard.stripe.com/settings/connect/platform-profile.',
    }),
    'invalid_request',
  ],
  [
    new Stripe.errors.StripeInvalidRequestError({
      message: 'Please visit https://dashboard.stripe.com/settings/connect/platform-profile/other.',
    }),
    'invalid_request',
  ],
])('records only the normalized server diagnostic', async (error, expected) => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const result = await callEmbeddedStripe('provisionAccount', () => Promise.reject(error));
  expect(result).toMatchObject({ ok: false, error: { code: 'PAYMENT_PROVIDER_ERROR' } });
  expect(JSON.stringify(result)).not.toContain(expected);
  expect(logged.mock.calls.flat().join(' ')).toContain(expected);
});
it('discards raw messages, arbitrary fields, request IDs and non-Stripe errors', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const privateValue = 'private@example.test';
  const rejected = new Stripe.errors.StripeInvalidRequestError({
    message: privateValue,
    param: privateValue,
    code: privateValue,
    requestId: `req_ok\n${privateValue}`,
    statusCode: 10000,
  });
  for (const error of [rejected, new Error(privateValue)]) {
    const result = await callEmbeddedStripe('embeddedSession', () => Promise.reject(error));
    expect(JSON.stringify(result)).not.toContain(privateValue);
  }
  const entries = logged.mock.calls.flat().join(' ');
  expect(entries).not.toContain(privateValue);
  expect(entries).not.toMatch(/request=|code=|param=|status=/);
});
