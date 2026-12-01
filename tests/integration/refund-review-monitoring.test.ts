import { expect, it } from 'vitest';
import { portalFixture } from './portal-fixtures';
import { db } from './database';
import { outboxJobs } from '../../src/adapters/db/schema';
import { required } from '../../src/adapters/db/transaction';
it('counts and filters a provider failure even before a background retry has run', async () => {
  const operator = await portalFixture(true);
  await db.insert(outboxJobs).values([
    {
      organizationId: operator.organizationId,
      type: 'REFUND',
      deduplicationKey: 'refund:failed',
      attempts: 0,
      lastError: 'PAYMENT_PROVIDER_ERROR',
      payload: {},
    },
    {
      organizationId: operator.organizationId,
      type: 'REFUND',
      deduplicationKey: 'refund:pending',
      attempts: 0,
      payload: {},
    },
  ]);
  const retry = required(
    await operator.repository.platformOperations(operator.actor, {
      page: 1,
      search: '',
      status: 'RETRY',
    }),
  );
  expect(retry.total).toBe(1);
  expect(retry.failedCount).toBe(1);
  expect(retry.entries[0]?.lastError).toBe('PAYMENT_PROVIDER_ERROR');
  const pending = required(
    await operator.repository.platformOperations(operator.actor, {
      page: 1,
      search: '',
      status: 'PENDING',
    }),
  );
  expect(pending.total).toBe(1);
  expect(pending.entries[0]?.lastError).toBeNull();
});
