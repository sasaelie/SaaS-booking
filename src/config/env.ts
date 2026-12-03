import { z } from 'zod';
import { INPUT_LIMITS, ERROR_CODES } from './constants';
import { failure } from '../lib/errors';
import { ok, type Result } from '../lib/result';
import { DatabaseSchema, supportsSessionLocks } from './database';
import { STAGING } from './staging';
import { validatePublicTestEnvironment } from './public-test-env';
import { publicBookingOrigin } from './booking-publication';
import { StripeSecretKeySchema, validateProductionConfiguration } from './payment-security';
import { validateMailConfiguration } from './mail-environment';
import { validateStripeTestConfiguration } from './stripe-test-environment';
const optionalSecret = z.string().min(INPUT_LIMITS.SECRET_MIN).optional();
export const EnvironmentSchema = z
  .object({
    APP_ENVIRONMENT: z.enum(['production', 'staging']).optional(),
    PAYMENTS_ENABLED: z.enum(['true', 'false']).optional(),
    STRIPE_TEST_ENABLED: z.enum(['true', 'false']).optional(),
    OPERATIONAL_PURGE_ENABLED: z.enum(['true', 'false']).optional(),
    PUBLIC_TEST_MODE: z.enum(['true', 'false']).optional(),
    PUBLIC_TEST_ORGANIZATION_ID: z.uuid().optional(),
    PUBLIC_TEST_ORGANIZATION_SLUG: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    PUBLIC_BOOKING_URL: z.url().refine(publicBookingOrigin).optional(),
    PUBLIC_BOOKING_ORGANIZATION_ID: z.uuid().optional(),
    DATABASE_URL: z
      .url()
      .refine((value) => value.startsWith('postgres') && supportsSessionLocks(value)),
    DATABASE_SCHEMA: DatabaseSchema.optional(),
    DATABASE_SSL_CA: z.string().includes('-----BEGIN CERTIFICATE-----').optional(),
    NEXT_PUBLIC_APP_URL: z.url(),
    SELF_CANCEL_HMAC_SECRET: z.string().min(INPUT_LIMITS.SECRET_MIN),
    STRIPE_SECRET_KEY: StripeSecretKeySchema.optional(),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.email().optional(),
    MAIL_DELIVERY_MODE: z.enum(['disabled', 'test', 'live']).optional(),
    MAIL_TEST_RECIPIENT: z.email().optional(),
    CRON_SECRET: optionalSecret,
    JOBS_MODE: z.enum(['disabled', 'notifications', 'all']).optional(),
    JOBS_CREATED_SINCE: z.iso.datetime().optional(),
    BETTER_AUTH_SECRET: optionalSecret,
    STRIPE_PUBLISHABLE_KEY: z
      .string()
      .regex(/^pk_(test|live)_\S+$/u)
      .optional(),
    STRIPE_CONNECT_CLIENT_ID: z.string().startsWith('ca_').optional(),
    STRIPE_CONNECT_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
    STRIPE_PRO_MONTHLY_PRICE_ID: z.string().startsWith('price_').optional(),
    STRIPE_PRO_ANNUAL_PRICE_ID: z.string().startsWith('price_').optional(),
    STRIPE_SAAS_PRICE_ID: z.string().startsWith('price_').optional(),
    STRIPE_SAAS_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
    AUTH_ISSUER: z.url().optional(),
    AUTH_AUDIENCE: z.string().optional(),
    AUTH_JWKS_URL: z.url().optional(),
    STORAGE_ENDPOINT: z.url().optional(),
    STORAGE_BACKEND: z.enum(['s3', 'postgres']).optional(),
    STORAGE_REGION: z.string().optional(),
    STORAGE_BUCKET: z.string().optional(),
    STORAGE_ACCESS_KEY_ID: z.string().optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  })
  .superRefine(validatePublicTestEnvironment)
  .superRefine(validateProductionConfiguration)
  .superRefine(validateStripeTestConfiguration)
  .superRefine(validateMailConfiguration)
  .superRefine((environment, context) => {
    if (
      Boolean(environment.PUBLIC_BOOKING_URL) !==
      Boolean(environment.PUBLIC_BOOKING_ORGANIZATION_ID)
    )
      context.addIssue({
        code: 'custom',
        path: ['PUBLIC_BOOKING_URL'],
        message: 'Public booking URL requires a matching organization',
      });
    if (environment.STORAGE_BACKEND === 'postgres' && environment.APP_ENVIRONMENT !== STAGING.MODE)
      context.addIssue({
        code: 'custom',
        path: ['STORAGE_BACKEND'],
        message: 'Database file storage is restricted to staging',
      });
    if (
      environment.APP_ENVIRONMENT === STAGING.MODE &&
      environment.PAYMENTS_ENABLED !== STAGING.DISABLED
    )
      context.addIssue({
        code: 'custom',
        path: ['PAYMENTS_ENABLED'],
        message: 'Staging requires payments disabled',
      });
  });
export type Environment = z.infer<typeof EnvironmentSchema>;
export function readEnvironment(input: unknown = process.env): Result<Environment> {
  const parsed = EnvironmentSchema.safeParse(input);
  return parsed.success
    ? ok(parsed.data)
    : failure(ERROR_CODES.CONFIGURATION_ERROR, 'Environment', 'readEnvironment');
}
