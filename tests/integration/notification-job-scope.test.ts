import { expect, it, vi } from 'vitest';
import { db } from './database';
import { fixture } from './fixtures';
import { outboxJobs } from '../../src/adapters/db/schema';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import type { JobHandlerPort } from '../../src/core/ports/jobs.port';
import { required } from '../../src/adapters/db/transaction';
import { ok } from '../../src/lib/result';
it('drains only new notifications while leaving old mail, refunds and file purges untouched', async () => {
  const context = await fixture();
  const since = new Date(Date.now() - 1000);
  const records = [
    { type: 'CONFIRMATION', key: 'old-confirmation', createdAt: new Date(0) },
    { type: 'CONFIRMATION', key: 'new-confirmation', createdAt: new Date() },
    { type: 'REMINDER', key: 'new-reminder', createdAt: new Date() },
    { type: 'REFUND', key: 'refund', createdAt: new Date() },
    { type: 'MEDIA_PURGE', key: 'media-purge', createdAt: new Date() },
    { type: 'PURGE', key: 'proof-purge', createdAt: new Date() },
  ];
  for (const row of records)
    await db.insert(outboxJobs).values({
      organizationId: context.organizationId,
      type: row.type,
      payload: {},
      deduplicationKey: row.key,
      createdAt: row.createdAt,
    });
  const execute = vi.fn<JobHandlerPort['execute']>().mockResolvedValue(ok({}));
  const result = required(
    await new DrizzleJobRunner(db, { execute }).runBatch({
      notificationsOnly: true,
      createdSince: since,
    }),
  );
  expect(result).toEqual({ completed: 2, deferred: 0 });
  expect(execute.mock.calls.map((call) => call[2]).sort()).toEqual([
    'new-confirmation',
    'new-reminder',
  ]);
  const remaining = (await db.select().from(outboxJobs)).filter((row) => !row.completedAt);
  expect(remaining.map((row) => row.deduplicationKey).sort()).toEqual([
    'media-purge',
    'old-confirmation',
    'proof-purge',
    'refund',
  ]);
});
