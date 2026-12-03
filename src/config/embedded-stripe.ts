import { stripeTestEnabled, type PaymentEnvironment } from './staging';

type EmbeddedPaymentEnvironment = PaymentEnvironment & {
  readonly STRIPE_PUBLISHABLE_KEY?: string;
  readonly STRIPE_CONNECT_WEBHOOK_SECRET?: string;
};

export function embeddedStripePublishableKey(
  environment: EmbeddedPaymentEnvironment = process.env as EmbeddedPaymentEnvironment,
): string | undefined {
  const key = environment.STRIPE_PUBLISHABLE_KEY;
  if (!environment.STRIPE_CONNECT_WEBHOOK_SECRET?.startsWith('whsec_') || !key) return;
  if (environment.PUBLIC_TEST_MODE === 'true') return;
  if (stripeTestEnabled(environment)) return /^pk_test_\S+$/u.test(key) ? key : undefined;
  if (
    environment.APP_ENVIRONMENT === 'production' &&
    environment.PAYMENTS_ENABLED === 'true' &&
    /^(sk|rk)_live_\S+$/u.test(environment.STRIPE_SECRET_KEY ?? '') &&
    /^pk_live_\S+$/u.test(key)
  )
    return key;
}
