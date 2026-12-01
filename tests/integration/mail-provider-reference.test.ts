import { expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './database';
import { fixture, rawInput, reserve } from './fixtures';
import { outboxJobs } from '../../src/adapters/db/schema';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import { ProductionJobHandler } from '../../src/adapters/jobs/handler';
import { unavailablePayment, unavailableStorage } from '../../src/composition/unavailable';
import type { TransactionalMailPort } from '../../src/core/ports/transactional-mail.port';
import { required } from '../../src/adapters/db/transaction';
import { ok } from '../../src/lib/result';
it('retains the accepted provider message reference with the durable booking notification', async () => {
  const c = await fixture();
  const booking = required(await reserve(rawInput(c)));
  const send = vi
    .fn<TransactionalMailPort['send']>()
    .mockResolvedValue(ok({ id: 'mail-provider-local-test' }));
  const handler = new ProductionJobHandler({
    db,
    gateway: unavailablePayment,
    storage: unavailableStorage,
    mail: { available: true, send },
    appUrl: 'https://booking.example.com',
    secret: 'mail-local-test-secret-long-enough',
  });
  required(
    await new DrizzleJobRunner(db, handler).runConfirmation(c.organizationId, booking.bookingId),
  );
  expect(send).toHaveBeenCalledOnce();
  const [job] = await db
    .select()
    .from(outboxJobs)
    .where(eq(outboxJobs.deduplicationKey, `confirmation:${booking.bookingId}`));
  expect(job?.completedAt).toBeInstanceOf(Date);
  expect(job?.payload).toMatchObject({
    bookingId: booking.bookingId,
    mailMessageId: 'mail-provider-local-test',
  });
});
