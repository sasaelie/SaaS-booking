import { expect, it } from 'vitest';
import { EnvironmentSchema } from '../../src/config/env';
import { paymentsEnabled, stripeTestEnabled } from '../../src/config/staging';
import { providers } from '../../src/composition/providers';
import { StripePaymentAdapter } from '../../src/adapters/payments/stripe-payment.adapter';
const configuration = {
  DATABASE_URL: 'postgresql://app:local@127.0.0.1/booking_test',
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  SELF_CANCEL_HMAC_SECRET: 'sandbox-fixture-not-a-production-secret-123456',
  APP_ENVIRONMENT: 'staging' as const,
  PAYMENTS_ENABLED: 'false' as const,
  STRIPE_TEST_ENABLED: 'true' as const,
  STRIPE_SECRET_KEY: 'rk_test_sandbox_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_sandbox_fixture',
};
it('allows an explicit Stripe sandbox to use the actual adapter with a test credential', () => {
  const parsed = EnvironmentSchema.safeParse(configuration);
  expect(parsed.success).toBe(true);
  expect(stripeTestEnabled(configuration)).toBe(true);
  expect(paymentsEnabled(configuration)).toBe(true);
  expect(providers(configuration).gateway).toBeInstanceOf(StripePaymentAdapter);
});
it.each([
  { APP_ENVIRONMENT: 'production' },
  { APP_ENVIRONMENT: undefined },
  { PAYMENTS_ENABLED: 'true' },
  { PUBLIC_TEST_MODE: 'true' },
  { STRIPE_SECRET_KEY: 'sk_live_forbidden_fixture' },
  { STRIPE_SECRET_KEY: undefined },
  { STRIPE_WEBHOOK_SECRET: undefined },
])('rejects unsafe or incomplete Stripe sandbox settings: %j', (change) => {
  expect(EnvironmentSchema.safeParse({ ...configuration, ...change }).success).toBe(false);
  expect(stripeTestEnabled({ ...configuration, ...change })).toBe(false);
});
it('keeps staging disabled unless the sandbox switch is explicitly selected', () => {
  const off = { ...configuration, STRIPE_TEST_ENABLED: undefined };
  expect(EnvironmentSchema.safeParse(off).success).toBe(true);
  expect(paymentsEnabled(off)).toBe(false);
  expect(providers(off).gateway).not.toBeInstanceOf(StripePaymentAdapter);
});
it('refuses live credentials even when the sandbox factory is called without schema validation', () => {
  const unsafe = { ...configuration, STRIPE_SECRET_KEY: 'sk_live_forbidden_fixture' };
  expect(providers(unsafe).gateway).not.toBeInstanceOf(StripePaymentAdapter);
});
