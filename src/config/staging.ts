export const STAGING = {
  MODE: 'staging',
  DISABLED: 'false',
  NOTICE: 'Environnement de test — aucun paiement réel. Stripe et Mollie sont désactivés.',
  STRIPE_NOTICE:
    'Validation Stripe TEST — aucun débit réel. Utilisez uniquement des cartes de test.',
  CONNECT_NOTE: 'Le raccordement des comptes Stripe organisateurs doit encore être configuré.',
  PAYMENT_NOTE:
    'Les connexions Stripe et Mollie seront configurées plus tard. Les réservations sans paiement en ligne restent testables.',
  SUBSCRIPTION_NOTE:
    'Aucun abonnement ne sera facturé dans cet environnement. L’administrateur peut accorder un accès offert pour tester les activités.',
  ACCESS_TITLE: 'Votre accès de test est à activer.',
  ACCESS_HINT:
    'Un accès offert doit être activé pour créer vos activités dans cette recette. Aucun paiement n’est nécessaire.',
  ACCESS_LINK: 'Voir mon accès de test',
} as const;

export interface PaymentEnvironment {
  readonly APP_ENVIRONMENT?: string;
  readonly PAYMENTS_ENABLED?: string;
  readonly STRIPE_TEST_ENABLED?: string;
  readonly PUBLIC_TEST_MODE?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_WEBHOOK_SECRET?: string;
}
export function stripeTestEnabled(environment: PaymentEnvironment = paymentEnvironment()): boolean {
  return (
    environment.APP_ENVIRONMENT === STAGING.MODE &&
    environment.PAYMENTS_ENABLED === STAGING.DISABLED &&
    environment.STRIPE_TEST_ENABLED === 'true' &&
    environment.PUBLIC_TEST_MODE !== 'true' &&
    /^(sk|rk)_test_/u.test(environment.STRIPE_SECRET_KEY ?? '') &&
    Boolean(environment.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))
  );
}
export function paymentsEnabled(environment: PaymentEnvironment = paymentEnvironment()): boolean {
  return environment.PAYMENTS_ENABLED === 'true' || stripeTestEnabled(environment);
}
function paymentEnvironment(): PaymentEnvironment {
  return {
    APP_ENVIRONMENT: process.env['APP_ENVIRONMENT'],
    PAYMENTS_ENABLED: process.env['PAYMENTS_ENABLED'],
    STRIPE_TEST_ENABLED: process.env['STRIPE_TEST_ENABLED'],
    PUBLIC_TEST_MODE: process.env['PUBLIC_TEST_MODE'],
    STRIPE_SECRET_KEY: process.env['STRIPE_SECRET_KEY'],
    STRIPE_WEBHOOK_SECRET: process.env['STRIPE_WEBHOOK_SECRET'],
  };
}
