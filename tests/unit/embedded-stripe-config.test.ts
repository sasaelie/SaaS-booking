import { expect, it } from 'vitest';
import { embeddedStripePublishableKey } from '../../src/config/embedded-stripe';
const stage = {
  APP_ENVIRONMENT: 'staging',
  PAYMENTS_ENABLED: 'false',
  STRIPE_TEST_ENABLED: 'true',
  STRIPE_SECRET_KEY: 'rk_test_example',
  STRIPE_PUBLISHABLE_KEY: 'pk_test_example',
  STRIPE_WEBHOOK_SECRET: 'whsec_platform',
  STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connected',
};
it('exposes only the matching public key for a private provider trial', () => {
  expect(embeddedStripePublishableKey(stage)).toBe(stage.STRIPE_PUBLISHABLE_KEY);
  for (const override of [
    { PUBLIC_TEST_MODE: 'true' },
    { STRIPE_CONNECT_WEBHOOK_SECRET: undefined },
    { STRIPE_PUBLISHABLE_KEY: 'pk_live_example' },
    { STRIPE_PUBLISHABLE_KEY: 'sk_test_example' },
    { STRIPE_TEST_ENABLED: 'false' },
    { STRIPE_SECRET_KEY: 'rk_live_example' },
  ])
    expect(embeddedStripePublishableKey({ ...stage, ...override })).toBeUndefined();
});
