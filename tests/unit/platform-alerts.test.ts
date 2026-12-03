import { expect, it, vi } from 'vitest';
import { NotifyPlatformAnomaliesUseCase } from '../../src/core/use-cases/notify-platform-anomalies.use-case';
import type {
  MonitoringSnapshot,
  OperationalAlertRepositoryPort,
} from '../../src/core/ports/monitoring';
import type { TransactionalMailPort } from '../../src/core/ports/transactional-mail.port';
import { errorValue } from '../../src/lib/errors';
import { err, ok } from '../../src/lib/result';
const now = new Date('2026-12-01T12:00:00Z');
const config = { jobsMode: 'all', cronConfigured: true, mailMode: 'test' } as const;
const snapshot: MonitoringSnapshot = {
  lastRun: {
    id: 'run',
    status: 'SUCCEEDED',
    completed: 0,
    deferred: 0,
    startedAt: new Date('2026-12-01T10:59:00Z'),
    finishedAt: new Date('2026-12-01T10:59:00Z'),
  },
  failedMail: 0,
  failedRefund: 0,
  failedFinancial: 0,
  overdue: 0,
  inconsistentPayments: 0,
  failedAlerts: 0,
  pastDueSubscriptions: 0,
};
function setup() {
  const claimed = new Set<string>();
  const repository = {
    state: vi.fn<OperationalAlertRepositoryPort['state']>().mockResolvedValue(
      ok({
        settings: { enabled: true, email: 'admin@example.com' },
        snapshot,
      }),
    ),
    claim: vi.fn<OperationalAlertRepositoryPort['claim']>().mockImplementation(async (key) => {
      if (claimed.has(key)) return ok(null);
      claimed.add(key);
      return ok(key);
    }),
    finish: vi.fn<OperationalAlertRepositoryPort['finish']>().mockResolvedValue(ok(undefined)),
  };
  const send = vi.fn<TransactionalMailPort['send']>().mockResolvedValue(ok({ id: 'mail_test' }));
  const notifier = new NotifyPlatformAnomaliesUseCase(
    repository,
    { available: true, send },
    config,
    'https://example.com',
  );
  return { repository, send, notifier };
}
it('deduplicates the earlier financial silence alert across concurrent checks and permits the next UTC day', async () => {
  const { repository, send, notifier } = setup();
  const results = await Promise.all([
    notifier.execute(now),
    notifier.execute(now),
    notifier.execute(now),
  ]);
  expect(results.every((result) => result.ok)).toBe(true);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[0]).toMatchObject({
    idempotencyKey: 'platform-alert:2026-12-01',
    text: expect.stringContaining('une heure'),
  });
  expect(repository.finish).toHaveBeenCalledTimes(1);
  await notifier.execute(new Date('2026-12-02T00:01:00Z'));
  expect(send).toHaveBeenCalledTimes(2);
});
it('does not send critical e-mail for the same silence in daily notification mode', async () => {
  const { repository, send } = setup();
  const notifier = new NotifyPlatformAnomaliesUseCase(
    repository,
    { available: true, send },
    { ...config, jobsMode: 'notifications' },
    'https://example.com',
  );
  expect((await notifier.execute(now)).ok).toBe(true);
  expect(repository.claim).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('preserves monitoring unavailability instead of treating it as a healthy snapshot or sending an invented alert', async () => {
  const { repository, send, notifier } = setup();
  const unavailable = err(errorValue('INTERNAL_ERROR', 'MonitoringTest', 'state'));
  repository.state.mockResolvedValue(unavailable);
  expect(await notifier.execute(now)).toEqual(unavailable);
  expect(repository.claim).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
