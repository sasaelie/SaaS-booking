import { eq } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';
import { db } from './database';
import { fixture, rawInput, reserve } from './fixtures';
import { bookings, outboxJobs, sessions } from '../../src/adapters/db/schema';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import type { JobHandlerPort } from '../../src/core/ports/jobs.port';
import { required } from '../../src/adapters/db/transaction';
import { ok } from '../../src/lib/result';

it('executes only the selected organization and leaves other financial jobs untouched', async () => {
  const selected = await fixture();
  const other = await fixture();
  for (const context of [selected, other])
    await db.insert(outboxJobs).values({
      organizationId: context.organizationId,
      type: 'FINANCIAL_RECONCILE',
      payload: {},
      deduplicationKey: context.organizationId,
    });
  const execute = vi.fn<JobHandlerPort['execute']>().mockResolvedValue(ok({}));
  const result = required(await new DrizzleJobRunner(db, { execute }).runBatch({
    notificationsOnly: false,
    organizationId: selected.organizationId,
  }));
  expect(result).toEqual({ completed: 1, deferred: 0 });
  expect(execute.mock.calls.map(call => call[2])).toEqual([selected.organizationId]);
  const [untouched] = await db.select().from(outboxJobs)
    .where(eq(outboxJobs.organizationId, other.organizationId));
  expect(untouched).toMatchObject({ attempts: 0, completedAt: null, lastError: null });
});

it('schedules reminders only for the selected organization', async () => {
  const selected = await fixture();
  const other = await fixture();
  for (const context of [selected, other]) {
    const booking = required(await reserve(rawInput(context)));
    await db.update(bookings).set({ status: 'CONFIRMED', confirmedAt: new Date(0) })
      .where(eq(bookings.id, booking.bookingId));
    await db.update(sessions).set({
      startsAt: new Date(Date.now() + 3_600_000),
      endsAt: new Date(Date.now() + 7_200_000),
    }).where(eq(sessions.id, booking.sessionId));
  }
  const execute = vi.fn<JobHandlerPort['execute']>().mockResolvedValue(ok({}));
  required(await new DrizzleJobRunner(db, { execute }).runBatch({
    notificationsOnly: true,
    organizationId: selected.organizationId,
  }));
  const reminders = (await db.select().from(outboxJobs)).filter(row => row.type === 'REMINDER');
  expect(reminders).toHaveLength(1);
  expect(reminders[0]).toMatchObject({ organizationId: selected.organizationId });
  required(await new DrizzleJobRunner(db, { execute }).runBatch());
  expect((await db.select().from(outboxJobs)).filter(row => row.type === 'REMINDER')).toHaveLength(2);
});
