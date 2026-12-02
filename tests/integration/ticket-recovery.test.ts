import { expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from './database';
import { confirmed, secret } from './participant-fixtures';
import { DrizzleTicketRecovery } from '../../src/adapters/db/participant/ticket-recovery';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import { rows, required } from '../../src/adapters/db/transaction';
import { mailContent } from '../../src/adapters/jobs/mail-content';
import { ok, err } from '../../src/lib/result';
import { errorValue } from '../../src/lib/errors';
const repository = () => new DrizzleTicketRecovery(db);
const recoveryJobs = () =>
  rows(db, sql`SELECT * FROM outbox_jobs WHERE deduplication_key LIKE 'ticket-recovery:%'`);
it('matches only the requested mailbox and scopes the optional organizer before enqueueing', async () => {
  const first = await confirmed();
  const second = await confirmed();
  required(await repository().enqueue({ email: 'absent@example.com' }, new Date()));
  expect(await recoveryJobs()).toHaveLength(0);
  const scopes = required(
    await repository().enqueue(
      {
        email: first.input.email,
        organizationSlug: first.context.organizationId,
      },
      new Date(),
    ),
  );
  expect(scopes).toEqual([
    { organizationId: first.context.organizationId, bookingIds: [first.booking.bookingId] },
  ]);
  expect(JSON.stringify(await recoveryJobs())).not.toContain(second.booking.bookingId);
});
it('does not reissue access for cancelled, anonymized or revoked reservations', async () => {
  const cancelled = await confirmed();
  const anonymized = await confirmed();
  const revoked = await confirmed();
  await db.execute(
    sql`UPDATE bookings SET status='CANCELLED_BY_ATTENDEE' WHERE id=${cancelled.booking.bookingId}`,
  );
  await db.execute(
    sql`UPDATE bookings SET anonymized_at=now() WHERE id=${anonymized.booking.bookingId}`,
  );
  await db.execute(
    sql`UPDATE booking_access_credentials SET revoked_at=now() WHERE booking_id=${revoked.booking.bookingId}`,
  );
  expect(required(await repository().enqueue({ email: 'test@example.com' }, new Date()))).toEqual(
    [],
  );
  expect(await recoveryJobs()).toHaveLength(0);
});
it('does not reissue tickets for sessions that have ended or been cancelled', async () => {
  const past = await confirmed();
  const cancelled = await confirmed();
  await db.execute(
    sql`UPDATE sessions SET starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' WHERE id=${past.booking.sessionId}`,
  );
  await db.execute(
    sql`UPDATE sessions SET is_cancelled=true WHERE id=${cancelled.booking.sessionId}`,
  );
  expect(required(await repository().enqueue({ email: 'test@example.com' }, new Date()))).toEqual(
    [],
  );
});
it('deduplicates concurrent requests and preserves each tenant in the durable queue', async () => {
  const setup = await confirmed();
  const now = new Date();
  await Promise.all(
    Array.from({ length: 10 }, () => repository().enqueue({ email: setup.input.email }, now)),
  );
  const jobs = await recoveryJobs();
  expect(jobs).toHaveLength(1);
  expect(jobs[0]?.['organization_id']).toBe(setup.context.organizationId);
  expect(JSON.stringify(jobs)).not.toContain(setup.ticket.code);
});
it('bounds global sending costs even under concurrent recipient requests', async () => {
  const setup = await confirmed();
  await db.execute(sql`INSERT INTO outbox_jobs(organization_id,type,deduplication_key,payload)
    SELECT ${setup.context.organizationId},'CONFIRMATION','ticket-recovery:budget:'||n,'{}'::jsonb FROM generate_series(1,100) n`);
  expect(required(await repository().enqueue({ email: setup.input.email }, new Date()))).toEqual(
    [],
  );
  expect(await recoveryJobs()).toHaveLength(100);
});
it('dispatches only recovery jobs and renders the existing secure ticket link to its original recipient', async () => {
  const setup = await confirmed();
  const scopes = required(await repository().enqueue({ email: setup.input.email }, new Date()));
  const send = vi.fn(async (type: string, payload: unknown) => {
    const mail = await mailContent(db, type, payload, 'https://example.test', secret);
    expect(mail?.to).toBe(setup.input.email);
    expect(mail?.text).toContain(`/manage#code=${encodeURIComponent(setup.ticket.code)}`);
    return ok({ mailMessageId: 'recovery-test' });
  });
  const runner = new DrizzleJobRunner(db, { execute: send });
  for (const scope of scopes)
    required(await runner.runTicketRecovery(scope.organizationId, scope.bookingIds));
  expect(send).toHaveBeenCalledTimes(1);
  expect(
    await rows(
      db,
      sql`SELECT id FROM outbox_jobs WHERE deduplication_key NOT LIKE 'ticket-recovery:%' AND completed_at IS NULL`,
    ),
  ).not.toHaveLength(0);
});
it('keeps a failed recovery delivery pending for the existing retry worker', async () => {
  const setup = await confirmed();
  required(await repository().enqueue({ email: setup.input.email }, new Date()));
  const runner = new DrizzleJobRunner(db, {
    execute: async () => err(errorValue('INTERNAL_ERROR', 'MailTest', 'send')),
  });
  expect(
    required(
      await runner.runTicketRecovery(setup.context.organizationId, [setup.booking.bookingId]),
    ),
  ).toEqual({ completed: 0, deferred: 1 });
  expect((await recoveryJobs())[0]).toMatchObject({
    completed_at: null,
    attempts: 1,
    last_error: 'INTERNAL_ERROR',
  });
});
