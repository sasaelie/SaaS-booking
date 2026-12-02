import type Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import type { ConnectAccountWebhookPort } from '../../core/ports/connect-gateway.port';
import type { DrizzlePgDb } from '../db/client';
import { organizations } from '../db/schema';
import { atomic, type Transaction } from '../db/transaction';
import { ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok, type Result } from '../../lib/result';
import { embeddedAccountStatus } from './connect-status';
import { verifyStripeEvent } from './stripe-webhook';
export class StripeConnectWebhookAdapter implements ConnectAccountWebhookPort {
  constructor(
    private readonly db: DrizzlePgDb,
    private readonly stripe: Stripe | null,
    private readonly secret: string | undefined,
    private readonly liveMode: boolean,
  ) {}
  async handle(body: string, signature: string): Promise<Result<void>> {
    if (!this.stripe || !this.secret)
      return failure(ERROR_CODES.CONFIGURATION_ERROR, 'ConnectWebhook', 'configuration');
    const verified = verifyStripeEvent(this.stripe, body, signature, this.secret, this.liveMode);
    if (!verified.ok) return verified;
    const event = verified.value;
    if (event.type !== 'account.updated' && event.type !== 'account.application.deauthorized')
      return ok(undefined);
    const id = event.account;
    if (!id) return failure(ERROR_CODES.VALIDATION_FAILED, 'ConnectWebhook', 'account');
    if (event.type === 'account.updated' && event.data.object.id !== id)
      return failure(ERROR_CODES.VALIDATION_FAILED, 'ConnectWebhook', 'accountContext');
    const stripe = this.stripe;
    return atomic(this.db, 'ConnectWebhook', async (tx) => {
      const orgs = await tx
        .select({ embedded: organizations.embeddedPayments })
        .from(organizations)
        .where(eq(organizations.merchantAccountId, id))
        .for('update');
      if (!orgs.length) return ok(undefined);
      if (event.type === 'account.application.deauthorized') return revoke(tx, id);
      return updateReadiness(
        tx,
        stripe,
        id,
        orgs.some((org) => org.embedded),
      );
    });
  }
}
async function revoke(tx: Transaction, id: string) {
  await tx
    .update(organizations)
    .set({ stripeReady: false })
    .where(eq(organizations.merchantAccountId, id));
  await tx
    .update(organizations)
    .set({ merchantAccountId: null, embeddedPayments: false })
    .where(and(eq(organizations.merchantAccountId, id), eq(organizations.embeddedPayments, true)));
  return ok(undefined);
}
async function updateReadiness(tx: Transaction, stripe: Stripe, id: string, embedded: boolean) {
  try {
    const account = await stripe.accounts.retrieve(id);
    if (account.id !== id)
      return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'ConnectWebhook', 'accountId');
    const ready = embedded
      ? embeddedAccountStatus(account).ready
      : Boolean(account.charges_enabled && account.details_submitted);
    await tx
      .update(organizations)
      .set({ stripeReady: ready })
      .where(eq(organizations.merchantAccountId, id));
    return ok(undefined);
  } catch {
    return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'ConnectWebhook', 'account');
  }
}
