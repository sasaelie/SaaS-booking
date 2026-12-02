import { expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { fixture, rawInput, reserve } from './fixtures';
import { portalFixture, recurringActivity } from './portal-fixtures';
import { organizationAccess } from '../../src/adapters/db/schema/saas';
import { bookings, organizations } from '../../src/adapters/db/schema';
import { commercialState } from '../../src/adapters/db/commercial-access';
import { DrizzleActivityRepository } from '../../src/adapters/db/drizzle-activity.repository';
import { DrizzlePublicCatalogRepository } from '../../src/adapters/db/drizzle-public-catalog.repository';
import { generateDynamicTerms } from '../../src/core/domain/terms-generator';
import { required } from '../../src/adapters/db/transaction';
it('preserves complimentary access and existing reservation capabilities', async () => {
  const context = await fixture();
  const state = await commercialState(db, context.organizationId);
  expect(state.pro).toBe(true);
  const activity = required(
    await new DrizzleActivityRepository(db).getActivityWithScheduleConfig(
      context.organizationId,
      context.activityId,
    ),
  );
  expect(activity.commercialAccessAllowed).toBe(true);
  expect((await reserve(rawInput(context))).ok).toBe(true);
});
it('serializes concurrent publication and prevents a third Liberty activity', async () => {
  const owner = await portalFixture();
  const input = { ...recurringActivity(owner.organizationId), priceCents: 0 };
  const results = await Promise.all(
    Array.from({ length: 5 }, () => owner.repository.createActivity(owner.actor, input)),
  );
  expect(results.filter((result) => result.ok)).toHaveLength(2);
  const [access] = await db
    .select()
    .from(organizationAccess)
    .where(eq(organizationAccess.organizationId, owner.organizationId));
  expect(access?.libertyActivityIds).toHaveLength(2);
});
it('snapshots direct fees only on new embedded Liberté reservations, preserving a replayed destination booking', async () => {
  const context = await fixture('STRIPE', 2500);
  const scope = eq(organizations.id, context.organizationId);
  await db
    .update(organizationAccess)
    .set({ complimentary: false })
    .where(eq(organizationAccess.organizationId, context.organizationId));
  await db
    .update(organizations)
    .set({ usesPlatformPayments: false, merchantAccountId: 'acct_oauth' })
    .where(scope);
  const oldInput = rawInput(context);
  const before = required(await reserve(oldInput));
  expect(before).toMatchObject({ chargeModel: 'DESTINATION', commissionCents: 133 });
  await db
    .update(organizations)
    .set({ merchantAccountId: 'acct_embedded', embeddedPayments: true })
    .where(scope);
  const after = required(await reserve(rawInput(context)));
  expect(after).toMatchObject({
    chargeModel: 'DIRECT',
    commissionCents: 133,
    amountToPayCents: 2500,
    merchantAccountId: 'acct_embedded',
  });
  expect(required(await reserve(oldInput))).toMatchObject({
    bookingId: before.bookingId,
    chargeModel: 'DESTINATION',
    merchantAccountId: 'acct_oauth',
  });
});

it('publishes and edits a paid course before activation, then accepts reservations after verification', async () => {
  const { actor, organizationId, repository, activityId, startsAt } = await publishPendingCourse();
  const gateway = new DrizzlePublicCatalogRepository(db);
  const org = required(await repository.getOrganization(actor, organizationId));
  const catalogActivity = async () => required(await gateway.find(org.slug)).activities[0];
  expect(await catalogActivity()).toMatchObject({
    id: activityId,
    priceCents: 2500,
    reservationsOpen: false,
  });
  const reader = new DrizzleActivityRepository(db);
  const activity = required(await reader.getActivityWithScheduleConfig(organizationId, activityId));
  expect(activity.paymentReady).toBe(false);
  const terms = required(await generateDynamicTerms({ ...activity, activityName: activity.name }));
  const booking = rawInput({ organizationId, activityId, terms, startsAt });
  expect(await reserve(booking)).toMatchObject({
    ok: false,
    error: { code: 'STRIPE_ACCOUNT_REQUIRED' },
  });
  expect(await db.select().from(bookings).where(eq(bookings.activityId, activityId))).toHaveLength(
    0,
  );
  await db
    .update(organizations)
    .set({
      merchantAccountId: 'acct_embedded',
      embeddedPayments: true,
      stripeReady: true,
    })
    .where(eq(organizations.id, organizationId));
  expect(await catalogActivity()).toMatchObject({ reservationsOpen: true });
  expect(required(await reserve(booking))).toMatchObject({
    embeddedPayments: true,
    status: 'PENDING_PAYMENT',
    amountToPayCents: 2500,
  });
});

async function publishPendingCourse() {
  const { actor, organizationId, repository } = await portalFixture();
  const startsAt = new Date(Date.now() + 2 * 86400000);
  const input = {
    ...recurringActivity(organizationId),
    paymentMode: 'STRIPE' as const,
    schedule: {
      kind: 'MANUAL' as const,
      startsAt,
      endsAt: new Date(+startsAt + 3600000),
      capacity: 1,
    },
  };
  const { activityId } = required(await repository.createActivity(actor, input));
  const { schedule, ...fields } = input;
  required(await repository.updateActivity(actor, { ...fields, activityId, priceCents: 2500 }));
  return { actor, organizationId, repository, activityId, startsAt: schedule.startsAt };
}
