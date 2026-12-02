import { expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { portalFixture } from './portal-fixtures';
import { db } from './database';
import { outboxJobs } from '../../src/adapters/db/schema';
import { DrizzleMonitoringRepository } from '../../src/adapters/db/drizzle-monitoring.repository';
import { DrizzleOperationalAlerts } from '../../src/adapters/db/monitoring/alerts';
import { DrizzleOperationalRuns } from '../../src/adapters/db/monitoring/runs';
import { MonitoringFilterSchema } from '../../src/core/validation/monitoring';
import { NotifyPlatformAnomaliesUseCase } from '../../src/core/use-cases/notify-platform-anomalies.use-case';
import { required, rows } from '../../src/adapters/db/transaction';
import type { TransactionalMailPort } from '../../src/core/ports/transactional-mail.port';
import { ok, err } from '../../src/lib/result';
import { errorValue } from '../../src/lib/errors';
const config = { jobsMode: 'all', cronConfigured: true, mailMode: 'test' } as const;
const filter = MonitoringFilterSchema.parse({});

it('denies ordinary organizers and requires the enabled second factor for an administrator', async () => {
  const ordinary = await portalFixture();
  const repository = new DrizzleMonitoringRepository(db);
  expect((await repository.read(ordinary.actor, filter)).ok).toBe(false);
  expect((await repository.saveSettings(ordinary.actor, { enabled: true, email: '' })).ok).toBe(
    false,
  );
  const admin = await portalFixture(true);
  await db.execute(
    sql`INSERT INTO administrator_security(user_id,enabled) VALUES(${admin.actor.id},true)`,
  );
  expect((await repository.read(admin.actor, filter)).ok).toBe(false);
  expect((await repository.saveSettings(admin.actor, { enabled: true, email: '' })).ok).toBe(false);
});

it('combines durable events without exposing recipients, tokens, payloads or raw provider errors', async () => {
  const admin = await portalFixture(true);
  await db.insert(outboxJobs).values({
    organizationId: admin.organizationId,
    type: 'CONFIRMATION',
    deduplicationKey: crypto.randomUUID(),
    attempts: 2,
    lastError: 'raw-secret-never-render',
    payload: { email: 'participant-secret@example.com', token: 'personal-ticket-secret' },
  });
  const page = required(await new DrizzleMonitoringRepository(db).read(admin.actor, filter));
  expect(page.snapshot.failedMail).toBe(1);
  expect(
    page.entries.some((entry) => entry.category === 'MAIL' && entry.level === 'critical'),
  ).toBe(true);
  for (const secret of [
    'raw-secret-never-render',
    'participant-secret@example.com',
    'personal-ticket-secret',
  ])
    expect(JSON.stringify(page)).not.toContain(secret);
  expect(page.settings.enabled).toBe(false);
});

it('filters and paginates the journal deterministically across categories', async () => {
  const admin = await portalFixture(true);
  await db.insert(outboxJobs).values(
    Array.from({ length: 28 }, () => ({
      organizationId: admin.organizationId,
      type: 'CONFIRMATION',
      payload: {},
      deduplicationKey: crypto.randomUUID(),
    })),
  );
  const repository = new DrizzleMonitoringRepository(db);
  const first = required(
    await repository.read(admin.actor, MonitoringFilterSchema.parse({ category: 'MAIL' })),
  );
  const second = required(
    await repository.read(admin.actor, MonitoringFilterSchema.parse({ category: 'MAIL', page: 2 })),
  );
  expect(first.total).toBe(28);
  expect(first.entries).toHaveLength(25);
  expect(second.entries).toHaveLength(3);
  expect(first.entries.some((entry) => second.entries.some((other) => other.id === entry.id))).toBe(
    false,
  );
  expect(
    required(
      await repository.read(
        admin.actor,
        MonitoringFilterSchema.parse({ search: 'absent-organization' }),
      ),
    ).total,
  ).toBe(0);
});
it('distinguishes accepted e-mails from completed no-op jobs without exposing provider IDs', async () => {
  const admin = await portalFixture(true);
  for (const payload of [{ mailMessageId: 'private-provider-message-id' }, {}])
    await db
      .insert(outboxJobs)
      .values({
        organizationId: admin.organizationId,
        type: 'CONFIRMATION',
        deduplicationKey: crypto.randomUUID(),
        completedAt: new Date(),
        payload,
      });
  const page = required(
    await new DrizzleMonitoringRepository(db).read(
      admin.actor,
      MonitoringFilterSchema.parse({ category: 'MAIL' }),
    ),
  );
  expect(page.entries.map((entry) => entry.code).sort()).toEqual([
    'JOB_COMPLETED',
    'MAIL_ACCEPTED',
  ]);
  expect(JSON.stringify(page)).not.toContain('private-provider-message-id');
});

it('does not send an administrator alert before the administrator explicitly enables it', async () => {
  const send = vi.fn<TransactionalMailPort['send']>().mockResolvedValue(ok({ id: 'mail_test' }));
  const notifier = new NotifyPlatformAnomaliesUseCase(
    new DrizzleOperationalAlerts(db),
    { available: true, send },
    config,
    'https://example.com',
  );
  required(await notifier.execute());
  expect(send).not.toHaveBeenCalled();
});

it('records successful and failed worker runs without overwriting an already finished run', async () => {
  const recorder = new DrizzleOperationalRuns(db);
  const id = required(await recorder.start());
  required(await recorder.finish(id, ok({ completed: 3, deferred: 1 })));
  required(await recorder.finish(id, ok({ completed: 999, deferred: 0 })));
  const [record] = await rows<{ status: string; completed: number; deferred: number }>(
    db,
    sql`SELECT status,completed,deferred FROM operational_runs WHERE id=${id}`,
  );
  expect(record).toEqual({ status: 'SUCCEEDED', completed: 3, deferred: 1 });
});

it('sends at most one critical digest per UTC day under concurrent scheduler calls', async () => {
  const admin = await portalFixture(true);
  await prepareCriticalAlert(admin);
  const send = vi.fn<TransactionalMailPort['send']>().mockResolvedValue(ok({ id: 'mail_test' }));
  const notifier = new NotifyPlatformAnomaliesUseCase(
    new DrizzleOperationalAlerts(db),
    { available: true, send },
    config,
    'https://example.com',
  );
  await Promise.all([notifier.execute(), notifier.execute(), notifier.execute()]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[0].to).toBe(admin.actor.email);
  expect(send.mock.calls[0]?.[0].text).not.toContain('never-send-this-token');
  expect(
    await rows(db, sql`SELECT id FROM operational_alert_deliveries WHERE status='SENT'`),
  ).toHaveLength(1);
});

it('keeps a failed administrator alert visible and does not create an e-mail retry loop', async () => {
  const admin = await portalFixture(true);
  await prepareCriticalAlert(admin);
  const send = vi
    .fn<TransactionalMailPort['send']>()
    .mockResolvedValue(err(errorValue('INTERNAL_ERROR', 'Test', 'mail')));
  const notifier = new NotifyPlatformAnomaliesUseCase(
    new DrizzleOperationalAlerts(db),
    { available: true, send },
    config,
    'https://example.com',
  );
  expect((await notifier.execute()).ok).toBe(false);
  await notifier.execute();
  expect(send).toHaveBeenCalledTimes(1);
  const page = required(await new DrizzleMonitoringRepository(db).read(admin.actor, filter));
  expect(page.snapshot.failedAlerts).toBe(1);
});

async function prepareCriticalAlert(admin: Awaited<ReturnType<typeof portalFixture>>) {
  required(
    await new DrizzleMonitoringRepository(db).saveSettings(admin.actor, {
      enabled: true,
      email: '',
    }),
  );
  await db.insert(outboxJobs).values({
    organizationId: admin.organizationId,
    type: 'REFUND',
    deduplicationKey: crypto.randomUUID(),
    attempts: 1,
    lastError: 'PAYMENT_PROVIDER_ERROR',
    payload: { token: 'never-send-this-token' },
  });
}
