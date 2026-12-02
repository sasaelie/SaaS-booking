export const STRIPE_TEST_VALIDATION = {
  SLUG: /^mtvc-(?:billing|annual)-[a-z0-9]{8}$/u,
  RUN_PREFIX: 'mtvc-stripe-final-',
  POLL_ATTEMPTS: 45,
  POLL_MS: 2_000,
  FINALIZATION_SECONDS: 3_600,
  FAILED_METHOD: 'pm_card_chargeCustomerFail',
} as const;
