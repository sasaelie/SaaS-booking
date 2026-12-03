import Stripe from 'stripe';
import { SAAS } from '../../src/config/constants';
import { logger } from '../../src/lib/logger';
import {
  closeDestinationArguments,
  closeDestinationEnvironment,
  CONNECT_DESTINATION_QA as QA,
} from './connect-destination-guards';
import { closeConnectDestination } from './connect-destination-runtime';

async function main() {
  const id = closeDestinationArguments(process.argv.slice(2));
  const credential = closeDestinationEnvironment(process.env);
  const stripe = new Stripe(credential, {
    timeout: SAAS.PROVIDER_TIMEOUT_MS,
    maxNetworkRetries: 0,
  });
  const result = await closeConnectDestination(
    {
      retrieveAccount: () => stripe.accounts.retrieve(null),
      retrieveDestination: (destinationId) =>
        stripe.v2.core.eventDestinations.retrieve(destinationId, {
          include: ['webhook_endpoint.url'],
        }),
      disableDestination: (destinationId) =>
        stripe.v2.core.eventDestinations.disable(destinationId),
    },
    id,
  );
  console.info(
    JSON.stringify({
      stripeTestDestination: { ...result, accountId: QA.ACCOUNT_ID, realPayments: false },
    }),
  );
}
void main().catch(() => {
  logger.error({
    module: 'StripeTestDestination',
    fn: 'close',
    cause: 'Stripe TEST destination closure refused or unverified',
    received: '[redacted]',
    expected:
      'One verified MTVC TEST Connect destination in private Preview; no credentials displayed',
  });
  process.exitCode = 1;
});
