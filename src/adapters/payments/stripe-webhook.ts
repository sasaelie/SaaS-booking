import type Stripe from 'stripe';
import { ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok, type Result } from '../../lib/result';
export function verifyStripeEvent(
  stripe: Stripe,
  body: string,
  signature: string,
  secret: string,
  liveMode: boolean,
): Result<Stripe.Event> {
  try {
    const event = stripe.webhooks.constructEvent(body, signature, secret);
    return event.livemode === liveMode
      ? ok(event)
      : failure(ERROR_CODES.UNAUTHORIZED, 'StripeWebhook', 'mode');
  } catch {
    return failure(ERROR_CODES.UNAUTHORIZED, 'StripeWebhook', 'signature');
  }
}
