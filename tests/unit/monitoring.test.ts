import { expect, it } from 'vitest';
import { monitoringChecks } from '../../src/core/domain/monitoring';
import {
  MonitoringFilterSchema,
  MonitoringSettingsSchema,
} from '../../src/core/validation/monitoring';
import type { MonitoringSnapshot } from '../../src/core/ports/monitoring';
const now = new Date('2026-12-01T12:00:00Z');
const config = { jobsMode: 'all', cronConfigured: true, mailMode: 'test' } as const;
const empty: MonitoringSnapshot = {
  lastRun: null,
  failedMail: 0,
  failedRefund: 0,
  failedFinancial: 0,
  overdue: 0,
  inconsistentPayments: 0,
  failedAlerts: 0,
  pastDueSubscriptions: 0,
};
it('does not present a scheduler with no observed run as healthy', () => {
  expect(monitoringChecks(empty, config, now)[0]?.level).toBe('warning');
});
it('distinguishes a stopped worker, financial errors and ordinary inactivity', () => {
  const checks = monitoringChecks(
    {
      ...empty,
      failedRefund: 1,
      lastRun: {
        id: 'run',
        status: 'SUCCEEDED',
        startedAt: new Date('2026-11-29T00:00:00Z'),
        finishedAt: new Date('2026-11-29T00:01:00Z'),
        completed: 0,
        deferred: 0,
      },
    },
    config,
    now,
  );
  expect(checks.filter((check) => check.level === 'critical').map((check) => check.code)).toEqual([
    'WORKER',
    'REFUND',
  ]);
});
it('accepts a recently completed empty batch without inventing failed payments', () => {
  expect(
    monitoringChecks(
      {
        ...empty,
        lastRun: {
          id: 'run',
          status: 'SUCCEEDED',
          startedAt: now,
          finishedAt: now,
          completed: 0,
          deferred: 0,
        },
      },
      config,
      now,
    ).every((check) => check.level === 'info'),
  ).toBe(true);
});
it.each([
  ['all', 59, 'info'],
  ['all', 60, 'info'],
  ['all', 61, 'critical'],
  ['notifications', 61, 'info'],
  ['notifications', 24 * 60, 'info'],
  ['notifications', 30 * 60, 'info'],
  ['notifications', 30 * 60 + 1, 'critical'],
] as const)('checks %s worker freshness after %i minutes as %s', (jobsMode, minutes, level) => {
  const checks = monitoringChecks(
    {
      ...empty,
      lastRun: {
        id: 'run',
        status: 'SUCCEEDED',
        startedAt: new Date(now.getTime() - minutes * 60_000),
        finishedAt: new Date(now.getTime() - minutes * 60_000),
        completed: 0,
        deferred: 0,
      },
    },
    { ...config, jobsMode },
    now,
  );
  expect(checks[0]?.level).toBe(level);
  if (jobsMode === 'all' && level === 'critical') expect(checks[0]?.detail).toContain('une heure');
});
it.each([
  ['FAILED', 0, 0, 'critical'],
  ['RUNNING', 15, 0, 'info'],
  ['RUNNING', 16, 0, 'critical'],
  ['SUCCEEDED', 0, 1, 'warning'],
] as const)(
  'preserves %s run severity independently of silence',
  (status, minutes, deferred, level) => {
    const lastRun = {
      id: 'run',
      status,
      completed: 0,
      deferred,
      startedAt: new Date(now.getTime() - minutes * 60_000),
      finishedAt: null,
    };
    expect(monitoringChecks({ ...empty, lastRun }, config, now)[0]?.level).toBe(level);
  },
);
it('bounds query cost and validates the private alert address', () => {
  expect(MonitoringFilterSchema.safeParse({ page: 1e9 }).success).toBe(false);
  expect(MonitoringFilterSchema.safeParse({ days: 9999 }).success).toBe(false);
  expect(MonitoringFilterSchema.safeParse({ pageSize: 10000 }).success).toBe(false);
  expect(
    MonitoringSettingsSchema.safeParse({ enabled: true, email: 'bad\r\nBcc: other@example.com' })
      .success,
  ).toBe(false);
  expect(MonitoringSettingsSchema.safeParse({ enabled: true, email: '' }).success).toBe(true);
});
