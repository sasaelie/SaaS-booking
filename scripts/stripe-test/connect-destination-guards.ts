import assert from 'node:assert/strict';
import { z } from 'zod';
import { stripeTestEnabled } from '../../src/config/staging';

export const CONNECT_DESTINATION_QA = {
  ACCOUNT_ID: 'acct_1UhvjBLlVTjMP5e9',
  EXISTING_FIXTURE_ID: 'we_1UiHtOLlVTjMP5e9JnIvvZIN',
  NAME: /^mtvc-connect-qa-[a-z0-9-]{8,64}$/u,
  METADATA: { app: 'mtvc', purpose: 'connect-validation', environment: 'staging' },
  PATH: '/api/webhooks/stripe-connect',
} as const;
const DestinationId = z.string().regex(/^(?:we|ed)_[A-Za-z0-9]+$/u);
const Destination = z.object({
  id: DestinationId,
  object: z.literal('v2.core.event_destination'),
  livemode: z.literal(false),
  name: z.string(),
  metadata: z.record(z.string(), z.string()).optional(),
  status: z.enum(['enabled', 'disabled']),
  type: z.literal('webhook_endpoint'),
  events_from: z.tuple([z.enum(['@accounts', '@self'])]),
  event_payload: z.literal('snapshot'),
  webhook_endpoint: z.object({ url: z.url() }),
});

export function closeDestinationArguments(args: string[]) {
  return z.tuple([DestinationId]).parse(args)[0];
}
export function closeDestinationEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
) {
  assert.equal(environment['VERCEL_ENV'], 'preview', 'Private Preview is required');
  assert(
    stripeTestEnabled({
      APP_ENVIRONMENT: environment['APP_ENVIRONMENT'],
      PAYMENTS_ENABLED: environment['PAYMENTS_ENABLED'],
      STRIPE_TEST_ENABLED: environment['STRIPE_TEST_ENABLED'],
      PUBLIC_TEST_MODE: environment['PUBLIC_TEST_MODE'],
      STRIPE_SECRET_KEY: environment['STRIPE_SECRET_KEY'],
      STRIPE_WEBHOOK_SECRET: environment['STRIPE_WEBHOOK_SECRET'],
    }),
    'Private staging with Stripe TEST is required',
  );
  return z
    .string()
    .regex(/^(?:sk|rk)_test_\S+$/u)
    .parse(environment['STRIPE_SECRET_KEY']);
}
function validateWebhookUrl(raw: string) {
  const url = new URL(raw);
  const preview = /^saas-booking-[a-z0-9-]+-elis-projects-ddf0bd9d\.vercel\.app$/u;
  assert.equal(url.protocol, 'https:', 'HTTPS webhook is required');
  assert(!url.username && !url.password && !url.port && !url.hash, 'Invalid webhook URL');
  assert(url.hostname === 'mtvc.be' || preview.test(url.hostname), 'Unexpected webhook host');
  assert.equal(url.pathname, CONNECT_DESTINATION_QA.PATH, 'Unexpected webhook path');
}
export function validateConnectDestination(input: unknown, expectedId: string) {
  const destination = Destination.parse(input);
  assert.equal(destination.id, expectedId, 'Unexpected destination');
  validateWebhookUrl(destination.webhook_endpoint.url);
  if (destination.id === CONNECT_DESTINATION_QA.EXISTING_FIXTURE_ID) {
    assert.equal(destination.events_from[0], '@self', 'Unexpected historical source');
    assert.equal(destination.status, 'disabled', 'Historical fixture must remain disabled');
    return destination;
  }
  assert.equal(destination.events_from[0], '@accounts', 'Connect source is required');
  assert(CONNECT_DESTINATION_QA.NAME.test(destination.name), 'QA name is required');
  for (const [key, value] of Object.entries(CONNECT_DESTINATION_QA.METADATA))
    assert.equal(destination.metadata?.[key], value, 'QA metadata is required');
  assert.equal(destination.metadata?.['qa_run'], destination.name, 'Matching QA run is required');
  return destination;
}
