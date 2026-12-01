import type { z } from 'zod';
import { STAGING, type PaymentEnvironment } from './staging';
export function validateStripeTestConfiguration(
  environment: PaymentEnvironment,
  context: z.RefinementCtx,
) {
  if (environment.STRIPE_TEST_ENABLED !== 'true') return;
  if (
    environment.APP_ENVIRONMENT !== STAGING.MODE ||
    environment.PAYMENTS_ENABLED !== STAGING.DISABLED ||
    environment.PUBLIC_TEST_MODE === 'true'
  )
    context.addIssue({
      code: 'custom',
      path: ['STRIPE_TEST_ENABLED'],
      message:
        'Stripe validation requires staging with real payments disabled and public demo excluded',
    });
  if (!/^(sk|rk)_test_/u.test(environment.STRIPE_SECRET_KEY ?? ''))
    context.addIssue({
      code: 'custom',
      path: ['STRIPE_SECRET_KEY'],
      message: 'Stripe validation requires a test credential',
    });
  if (!environment.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))
    context.addIssue({
      code: 'custom',
      path: ['STRIPE_WEBHOOK_SECRET'],
      message: 'Stripe validation requires authenticated test webhooks',
    });
}
