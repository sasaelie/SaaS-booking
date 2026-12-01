import { expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { fixture } from './fixtures';
import { outboxJobs } from '../../src/adapters/db/schema';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import type { JobHandlerPort } from '../../src/core/ports/jobs.port';
import { TRANSACTIONAL_MAIL as M } from '../../src/config/transactional-mail';
import { ERROR_CODES } from '../../src/config/constants';
import { errorValue } from '../../src/lib/errors';
import { err } from '../../src/lib/result';
import { required } from '../../src/adapters/db/transaction';
async function queuedMail() {
  const c = await fixture();
  const [job] = await db
    .insert(outboxJobs)
    .values({
      organizationId: c.organizationId,
      type: 'CONFIRMATION',
      payload: {},
      deduplicationKey: crypto.randomUUID(),
    })
    .returning();
  if (!job) throw Error('Missing local test job');
  return job;
}
it('preserves the first delivery attempt and stops ambiguous retries before the provider deduplication expires', async () => {
  const job = await queuedMail();
  const execute = vi
    .fn<JobHandlerPort['execute']>()
    .mockResolvedValue(err(errorValue(ERROR_CODES.INTERNAL_ERROR, 'Test', 'mail')));
  const runner = new DrizzleJobRunner(db, { execute });
  required(await runner.runBatch());
  expect(execute).toHaveBeenCalledOnce();
  const [attempted] = await db.select().from(outboxJobs).where(eq(outboxJobs.id, job.id));
  expect(attempted?.payload).toHaveProperty(M.ATTEMPT_FIELD);
  await db
    .update(outboxJobs)
    .set({
      availableAt: new Date(0),
      payload: { [M.ATTEMPT_FIELD]: new Date(Date.now() - 24 * 3600000).toISOString() },
    })
    .where(eq(outboxJobs.id, job.id));
  required(await runner.runBatch());
  expect(execute).toHaveBeenCalledOnce();
  expect((await db.select().from(outboxJobs))[0]).toMatchObject({
    completedAt: null,
    lastError: M.RETRY_STOP_ERROR,
  });
});
it('bounds permanent rejections and the number of failed provider attempts without recording success', async () => {
  const job = await queuedMail();
  const execute = vi
    .fn<JobHandlerPort['execute']>()
    .mockResolvedValue(err(errorValue(ERROR_CODES.VALIDATION_FAILED, 'Test', 'mail')));
  const runner = new DrizzleJobRunner(db, { execute });
  required(await runner.runBatch());
  expect(execute).toHaveBeenCalledOnce();
  expect((await db.select().from(outboxJobs))[0]).toMatchObject({
    completedAt: null,
    lastError: M.RETRY_STOP_ERROR,
  });
  await db
    .update(outboxJobs)
    .set({
      attempts: M.MAX_ATTEMPTS,
      lastError: ERROR_CODES.INTERNAL_ERROR,
      availableAt: new Date(0),
    })
    .where(eq(outboxJobs.id, job.id));
  required(await runner.runBatch());
  expect(execute).toHaveBeenCalledOnce();
});
