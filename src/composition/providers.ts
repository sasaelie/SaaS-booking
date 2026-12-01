import Stripe from 'stripe';
import { S3Client } from '@aws-sdk/client-s3';
import { Resend } from 'resend';
import type { Environment } from '../config/env';
import { StripePaymentAdapter } from '../adapters/payments/stripe-payment.adapter';
import { S3ProofStorageAdapter } from '../adapters/storage/s3-proof.adapter';
import { unavailablePayment, unavailableStorage } from './unavailable';
import { paymentsEnabled } from '../config/staging';
import { publicTestEnabled } from '../config/public-test';
import { SimulationPaymentAdapter } from '../adapters/simulation/payment.adapter';
import { stripeLiveMode } from '../config/payment-security';
import { ResendTransactionalMailAdapter } from '../adapters/mail/resend-mail.adapter';
export function providers(env: Environment) {
  const gateway = publicTestEnabled(env)
    ? new SimulationPaymentAdapter(true)
    : paymentsEnabled(env) && env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET
      ? new StripePaymentAdapter(
          new Stripe(env.STRIPE_SECRET_KEY),
          env.STRIPE_WEBHOOK_SECRET,
          stripeLiveMode(env),
        )
      : unavailablePayment;
  const resend =
    !publicTestEnabled(env) && env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
  const mail = new ResendTransactionalMailAdapter(resend, env.MAIL_FROM, {
    mode: env.MAIL_DELIVERY_MODE ?? 'disabled',
    production: env.APP_ENVIRONMENT === 'production',
    ...(env.MAIL_TEST_RECIPIENT ? { testRecipient: env.MAIL_TEST_RECIPIENT } : {}),
  });
  return { gateway, storage: storageProvider(env), mail };
}
function storageProvider(env: Environment) {
  return env.STORAGE_BUCKET &&
    env.STORAGE_ACCESS_KEY_ID &&
    env.STORAGE_SECRET_ACCESS_KEY &&
    env.STORAGE_REGION
    ? new S3ProofStorageAdapter(
        new S3Client({
          endpoint: env.STORAGE_ENDPOINT,
          forcePathStyle: Boolean(env.STORAGE_ENDPOINT),
          region: env.STORAGE_REGION,
          credentials: {
            accessKeyId: env.STORAGE_ACCESS_KEY_ID,
            secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
          },
        }),
        env.STORAGE_BUCKET,
      )
    : unavailableStorage;
}
