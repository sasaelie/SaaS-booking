import { expect, it } from 'vitest';
import { EnvironmentSchema } from '../../src/config/env';
const base = {
  DATABASE_URL: 'postgresql://test@localhost/test',
  SELF_CANCEL_HMAC_SECRET: 'test-only-secret-long-enough-for-validation',
  NEXT_PUBLIC_APP_URL: 'https://booking.example.com',
  APP_ENVIRONMENT: 'staging',
  PAYMENTS_ENABLED: 'false',
};
it('allows the existing disabled mail setup and explicit controlled test delivery', () => {
  expect(EnvironmentSchema.safeParse(base).success).toBe(true);
  expect(
    EnvironmentSchema.safeParse({
      ...base,
      MAIL_DELIVERY_MODE: 'test',
      RESEND_API_KEY: 're_test',
      MAIL_FROM: 'reservations@example.com',
    }).success,
  ).toBe(true);
});
it('rejects live delivery and financial job activation on the test database environment', () => {
  expect(
    EnvironmentSchema.safeParse({
      ...base,
      MAIL_DELIVERY_MODE: 'live',
      RESEND_API_KEY: 're_test',
      MAIL_FROM: 'reservations@example.com',
    }).success,
  ).toBe(false);
  expect(EnvironmentSchema.safeParse({ ...base, JOBS_MODE: 'all' }).success).toBe(false);
});
it('requires credentials, a cutover date and enabled mail before activating test notification jobs', () => {
  const configured = {
    ...base,
    JOBS_MODE: 'notifications',
    JOBS_CREATED_SINCE: '2026-12-01T00:00:00.000Z',
    MAIL_DELIVERY_MODE: 'test',
    RESEND_API_KEY: 're_test',
    MAIL_FROM: 'reservations@example.com',
  };
  expect(EnvironmentSchema.safeParse(configured).success).toBe(true);
  for (const key of ['JOBS_CREATED_SINCE', 'MAIL_DELIVERY_MODE', 'RESEND_API_KEY', 'MAIL_FROM']) {
    const changed = { ...configured, [key]: undefined };
    expect(EnvironmentSchema.safeParse(changed).success, key).toBe(false);
  }
});
