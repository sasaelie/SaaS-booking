import { expect, it } from 'vitest';
import { EnvironmentSchema } from '../../src/config/env';
import { paymentsEnabled } from '../../src/config/staging';
const production = {
  APP_ENVIRONMENT: 'production',
  PAYMENTS_ENABLED: 'true',
  DATABASE_URL: 'postgresql://application:fixture@127.0.0.1:5432/booking_test',
  NEXT_PUBLIC_APP_URL: 'https://application.example',
  SELF_CANCEL_HMAC_SECRET: 'isolated-environment-test-secret-never-deployed',
  BETTER_AUTH_SECRET: 'isolated-authentication-secret-never-deployed',
  STRIPE_SECRET_KEY: 'sk_live_synthetic_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_synthetic_fixture',
};
it.each([
  { PAYMENTS_ENABLED: undefined },
  { APP_ENVIRONMENT: undefined },
  { STRIPE_SECRET_KEY: 'sk_test_synthetic_fixture' },
  { STRIPE_SECRET_KEY: 'rk_test_synthetic_fixture' },
  { STRIPE_SECRET_KEY: undefined },
  { STRIPE_WEBHOOK_SECRET: undefined },
  { STRIPE_CONNECT_CLIENT_ID: 'ca_synthetic_fixture' },
  { STRIPE_PRO_MONTHLY_PRICE_ID: 'price_synthetic_fixture' },
  { NEXT_PUBLIC_APP_URL: 'http://application.example' },
  { BETTER_AUTH_SECRET: undefined },
])('refuses an unsafe production payment configuration: %o', (override) => {
  expect(EnvironmentSchema.safeParse({ ...production, ...override }).success).toBe(false);
});
it.each(['sk_live_synthetic_fixture', 'rk_live_synthetic_fixture'])(
  'supports explicitly enabled live payments with a secret or restricted key: %s',
  (STRIPE_SECRET_KEY) => {
    expect(EnvironmentSchema.safeParse({ ...production, STRIPE_SECRET_KEY }).success).toBe(true);
  },
);
it('does not enable payments when the operator has omitted the switch', () => {
  expect(paymentsEnabled({})).toBe(false);
  expect(paymentsEnabled({ PAYMENTS_ENABLED: 'true' })).toBe(true);
});
