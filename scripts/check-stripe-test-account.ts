import Stripe from 'stripe';
import { z } from 'zod';
import { readEnvironment } from '../src/config/env';
import { stripeTestEnabled } from '../src/config/staging';
import { SAAS } from '../src/config/constants';
import { required } from '../src/adapters/db/transaction';
async function main() {
  const expected = z
    .string()
    .regex(/^acct_[A-Za-z0-9]+$/u)
    .parse(process.argv[2]);
  const env = required(readEnvironment());
  if (!stripeTestEnabled(env) || !env.STRIPE_SECRET_KEY)
    throw Error('A private staging environment with Stripe TEST is required');
  const account = await new Stripe(env.STRIPE_SECRET_KEY, {
    timeout: SAAS.PROVIDER_TIMEOUT_MS,
    maxNetworkRetries: 1,
  }).accounts.retrieve(null);
  if (account.id !== expected) throw Error('Unexpected Stripe TEST account');
  console.info(
    JSON.stringify({ stripeTestAccount: account.id, verified: true, realPayments: false }),
  );
}
void main().catch(() => {
  console.error('Stripe TEST account check failed. No credential displayed.');
  process.exitCode = 1;
});
