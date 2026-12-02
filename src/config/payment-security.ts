import { z } from 'zod';
export const StripeSecretKeySchema = z.string().regex(/^(sk|rk)_(live|test)_\S+$/u);
export function stripeLiveMode(env: { readonly APP_ENVIRONMENT?: string }): boolean {
  return env.APP_ENVIRONMENT === 'production';
}
interface ProductionConfiguration {
  readonly APP_ENVIRONMENT?: string;
  readonly PAYMENTS_ENABLED?: string;
  readonly NEXT_PUBLIC_APP_URL: string;
  readonly BETTER_AUTH_SECRET?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_WEBHOOK_SECRET?: string;
  readonly STRIPE_PUBLISHABLE_KEY?: string;
  readonly STRIPE_CONNECT_CLIENT_ID?: string;
  readonly STRIPE_CONNECT_WEBHOOK_SECRET?: string;
  readonly STRIPE_PRO_MONTHLY_PRICE_ID?: string;
  readonly STRIPE_SAAS_WEBHOOK_SECRET?: string;
}
function issue(context: z.RefinementCtx, field: keyof ProductionConfiguration, message: string) {
  context.addIssue({ code: 'custom', path: [field], message });
}
export function validateProductionConfiguration(
  env: ProductionConfiguration,
  context: z.RefinementCtx,
) {
  if (env.PAYMENTS_ENABLED === 'true' && !env.APP_ENVIRONMENT)
    issue(context, 'APP_ENVIRONMENT', 'Payment activation requires an explicit environment');
  if (env.APP_ENVIRONMENT !== 'production') return;
  if (!env.PAYMENTS_ENABLED)
    issue(context, 'PAYMENTS_ENABLED', 'Production requires an explicit payment switch');
  if (!env.NEXT_PUBLIC_APP_URL.startsWith('https://'))
    issue(context, 'NEXT_PUBLIC_APP_URL', 'Production requires HTTPS');
  if (!env.BETTER_AUTH_SECRET)
    issue(context, 'BETTER_AUTH_SECRET', 'Production requires an authentication secret');
  if (env.PAYMENTS_ENABLED === 'true') validateLiveStripe(env, context);
}
function validateLiveStripe(env: ProductionConfiguration, context: z.RefinementCtx) {
  if (!env.STRIPE_SECRET_KEY || !/^(sk|rk)_live_/u.test(env.STRIPE_SECRET_KEY))
    issue(context, 'STRIPE_SECRET_KEY', 'Production payments require live credentials');
  if (!env.STRIPE_WEBHOOK_SECRET)
    issue(context, 'STRIPE_WEBHOOK_SECRET', 'Production payments require a payment webhook secret');
  if (env.STRIPE_PUBLISHABLE_KEY && !env.STRIPE_PUBLISHABLE_KEY.startsWith('pk_live_'))
    issue(
      context,
      'STRIPE_PUBLISHABLE_KEY',
      'Production onboarding requires a live publishable key',
    );
  if (
    (env.STRIPE_CONNECT_CLIENT_ID || env.STRIPE_PUBLISHABLE_KEY) &&
    !env.STRIPE_CONNECT_WEBHOOK_SECRET
  )
    issue(context, 'STRIPE_CONNECT_WEBHOOK_SECRET', 'Connect requires its webhook secret');
  if (env.STRIPE_PRO_MONTHLY_PRICE_ID && !env.STRIPE_SAAS_WEBHOOK_SECRET)
    issue(context, 'STRIPE_SAAS_WEBHOOK_SECRET', 'Subscriptions require their webhook secret');
}
