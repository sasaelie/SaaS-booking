import assert from 'node:assert/strict';
import { z } from 'zod';
import {
  CONNECT_DESTINATION_QA as QA,
  validateConnectDestination,
} from './connect-destination-guards';

export interface ConnectDestinationOperations {
  retrieveAccount(): Promise<{ id: string }>;
  retrieveDestination(id: string): Promise<unknown>;
  disableDestination(id: string): Promise<unknown>;
}
const Disabled = z.object({
  id: z.string(),
  object: z.literal('v2.core.event_destination'),
  livemode: z.literal(false),
  status: z.literal('disabled'),
});

export async function closeConnectDestination(stripe: ConnectDestinationOperations, id: string) {
  assert.equal(
    (await stripe.retrieveAccount()).id,
    QA.ACCOUNT_ID,
    'Unexpected Stripe TEST account',
  );
  const before = validateConnectDestination(await stripe.retrieveDestination(id), id);
  const changed = before.status !== 'disabled';
  if (changed) {
    const disabled = Disabled.parse(await stripe.disableDestination(id));
    assert.equal(disabled.id, id, 'Unexpected disabled destination');
    const after = validateConnectDestination(await stripe.retrieveDestination(id), id);
    assert.equal(after.status, 'disabled', 'Destination closure was not confirmed');
    assert.equal(after.webhook_endpoint.url, before.webhook_endpoint.url, 'Webhook target changed');
    assert.equal(after.name, before.name, 'Destination name changed');
  }
  return { destinationId: id, disabled: true, changed };
}
