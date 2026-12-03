import Stripe from 'stripe';
import { ERROR_CODES, HTTP_STATUS } from '../../config/constants';
import { failure } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { ok } from '../../lib/result';

type Operation = 'provisionAccount' | 'embeddedSession' | 'refreshEmbedded';
const MAX_HTTP_STATUS = 599;
const PLATFORM_PROFILE_URL = 'https://dashboard.stripe.com/settings/connect/platform-profile';
const errorTypes = new Map([
  ['StripeAuthenticationError', 'authentication'],
  ['StripePermissionError', 'permission_denied'],
  ['StripeInvalidRequestError', 'invalid_request'],
  ['StripeIdempotencyError', 'idempotency'],
  ['StripeRateLimitError', 'rate_limited'],
  ['StripeConnectionError', 'connection'],
  ['StripeAPIError', 'provider_unavailable'],
]);
const parameters = new Set([
  'account',
  'country',
  'capabilities',
  'controller',
  'controller[fees][payer]',
  'controller[losses][payments]',
  'controller[requirement_collection]',
  'controller[stripe_dashboard][type]',
  'components[account_onboarding][enabled]',
]);
const codes = new Set([
  'account_invalid',
  'api_key_expired',
  'country_unsupported',
  'idempotency_key_in_use',
  'parameter_invalid_empty',
  'parameter_invalid_integer',
  'parameter_missing',
  'parameter_unknown',
  'platform_account_required',
  'resource_missing',
  'secret_key_required',
]);

function reason(error: Stripe.errors.StripeError): string {
  if (
    /only create (?:new )?accounts if you(?:'ve| have) signed up for connect/i.test(error.message)
  )
    return 'connect_not_activated';
  const mentionsPlatformProfile = error.message
    .split(/[\s<>()"']+/u)
    .some((word) => word.replace(/[.,;:!?]+$/u, '') === PLATFORM_PROFILE_URL);
  if (mentionsPlatformProfile) return 'connect_platform_profile_required';
  return errorTypes.get(error.type) ?? 'provider_error';
}

function diagnostic(error: unknown): string {
  if (!(error instanceof Stripe.errors.StripeError)) return 'provider_error';
  const details = [reason(error)];
  if (
    error.statusCode &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= HTTP_STATUS.BAD_REQUEST &&
    error.statusCode <= MAX_HTTP_STATUS
  )
    details.push(`status=${error.statusCode}`);
  if (error.code && codes.has(error.code)) details.push(`code=${error.code}`);
  if (error.param && parameters.has(error.param)) details.push(`param=${error.param}`);
  if (error.requestId && /^req_[a-zA-Z0-9]{1,64}$/.test(error.requestId))
    details.push(`request=${error.requestId}`);
  return details.join(' ');
}

export async function callEmbeddedStripe<T>(operation: Operation, request: () => Promise<T>) {
  try {
    return ok(await request());
  } catch (error) {
    // Keep diagnostics server-side. The shared Result can be passed to portal callers.
    logger.error({
      module: 'Connect',
      fn: operation,
      cause: diagnostic(error),
      received: undefined,
      expected: 'Stripe Connect request accepted',
    });
    const failed = failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', operation);
    if (
      operation === 'provisionAccount' &&
      error instanceof Stripe.errors.StripeInvalidRequestError &&
      error.statusCode === HTTP_STATUS.BAD_REQUEST &&
      reason(error) === 'connect_not_activated'
    )
      return { ...failed, accountCreationRefused: true as const };
    return failed;
  }
}
