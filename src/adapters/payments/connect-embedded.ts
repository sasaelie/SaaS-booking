import type Stripe from 'stripe';
import { and, desc, eq } from 'drizzle-orm';
import type { PortalActor } from '../../core/ports/portal-models';
import { ERROR_CODES } from '../../config/constants';
import { ok } from '../../lib/result';
import { failure } from '../../lib/errors';
import type { DrizzlePgDb } from '../db/client';
import { atomic, type Transaction } from '../db/transaction';
import { organizations } from '../db/schema';
import { platformAudit } from '../db/schema/saas';
import { requireMembership } from '../db/portal/authorization';
import { embeddedAccountStatus } from './connect-status';

async function lockedOrganization(tx: Transaction, actor: PortalActor, id: string) {
  await requireMembership(tx, actor, id, true);
  const [organization] = await tx
    .select({
      accountId: organizations.merchantAccountId,
      embedded: organizations.embeddedPayments,
      platform: organizations.usesPlatformPayments,
    })
    .from(organizations)
    .where(eq(organizations.id, id))
    .for('update');
  return organization;
}

async function provisionAccount(tx: Transaction, stripe: Stripe, id: string, actorId: string) {
  const [previous] = await tx
    .select({ id: platformAudit.id })
    .from(platformAudit)
    .where(and(eq(platformAudit.organizationId, id), eq(platformAudit.action, 'STRIPE_CONNECTED')))
    .orderBy(desc(platformAudit.createdAt), desc(platformAudit.id))
    .limit(1);
  // A new key after a completed connection prevents reusing a revoked account.
  // Let Stripe collect the legal country, business, bank details and agreement.
  // Stable parameters also allow a retry after a provider response is lost.
  const account = await stripe.accounts.create(
    {
      controller: {
        fees: { payer: 'account' },
        losses: { payments: 'stripe' },
        requirement_collection: 'stripe',
        stripe_dashboard: { type: 'full' },
      },
      metadata: { mtvc_embedded_organization_id: id },
    },
    { idempotencyKey: `mtvc-embedded-account:${id}:${previous?.id ?? 'initial'}` },
  );
  if (!account.id) throw new Error('Stripe account missing');
  await tx
    .update(organizations)
    .set({
      merchantAccountId: account.id,
      embeddedPayments: true,
      stripeReady: false,
    })
    .where(eq(organizations.id, id));
  await tx
    .insert(platformAudit)
    .values({ organizationId: id, actorUserId: actorId, action: 'STRIPE_CONNECTED' });
  return account.id;
}

export async function createEmbeddedSession(
  db: DrizzlePgDb,
  stripe: Stripe,
  actor: PortalActor,
  id: string,
) {
  const account = await atomic(db, 'Connect', async (tx) => {
    const org = await lockedOrganization(tx, actor, id);
    if (!org || org.platform || (org.accountId && !org.embedded))
      return failure(ERROR_CODES.CONFLICT, 'Connect', 'embeddedSession');
    if (org.accountId) return ok(org.accountId);
    try {
      return ok(await provisionAccount(tx, stripe, id, actor.id));
    } catch {
      return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', 'provisionAccount');
    }
  });
  if (!account.ok) return account;
  try {
    const session = await stripe.accountSessions.create({
      account: account.value,
      components: { account_onboarding: { enabled: true } },
    });
    if (!session.client_secret || session.account !== account.value)
      return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', 'embeddedSession');
    return ok({ clientSecret: session.client_secret });
  } catch {
    return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', 'embeddedSession');
  }
}

export function refreshEmbeddedAccount(
  db: DrizzlePgDb,
  stripe: Stripe,
  actor: PortalActor,
  id: string,
) {
  return atomic(db, 'Connect', async (tx) => {
    const org = await lockedOrganization(tx, actor, id);
    if (!org || !org.embedded || !org.accountId || org.platform)
      return failure(ERROR_CODES.CONFLICT, 'Connect', 'refreshEmbedded');
    try {
      const account = await stripe.accounts.retrieve(org.accountId);
      if (account.id !== org.accountId)
        return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', 'accountId');
      const status = embeddedAccountStatus(account);
      await tx
        .update(organizations)
        .set({ stripeReady: status.ready })
        .where(eq(organizations.id, id));
      return ok(status);
    } catch {
      return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Connect', 'refreshEmbedded');
    }
  });
}
