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
