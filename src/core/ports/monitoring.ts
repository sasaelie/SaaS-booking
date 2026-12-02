import type { Result } from '../../lib/result';
import type { PortalActor } from './portal-models';
import type { MonitoringFilter, MonitoringSettingsInput } from '../validation/monitoring';
export type MonitoringLevel = 'info' | 'warning' | 'critical';
export interface OperationalRun {
  readonly id: string;
  readonly status: 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  readonly startedAt: Date;
  readonly finishedAt: Date | null;
  readonly completed: number;
  readonly deferred: number;
}
export interface MonitoringCounts {
  readonly failedMail: number;
  readonly failedRefund: number;
  readonly failedFinancial: number;
  readonly overdue: number;
  readonly inconsistentPayments: number;
  readonly failedAlerts: number;
  readonly pastDueSubscriptions: number;
}
export interface MonitoringSnapshot extends MonitoringCounts {
  readonly lastRun: OperationalRun | null;
}
export interface MonitoringConfiguration {
  readonly jobsMode: 'disabled' | 'notifications' | 'all';
  readonly cronConfigured: boolean;
  readonly mailMode: 'disabled' | 'test' | 'live';
}
export interface MonitoringCheck {
  readonly code: string;
  readonly title: string;
  readonly detail: string;
  readonly level: MonitoringLevel;
  readonly href: string;
}
export interface MonitoringEvent {
  readonly id: string;
  readonly organizationName: string | null;
  readonly category: 'PAYMENT' | 'REFUND' | 'MAIL' | 'ACCESS' | 'SYSTEM';
  readonly level: MonitoringLevel;
  readonly code: string;
  readonly type: string | null;
  readonly occurredAt: Date;
}
export interface MonitoringSettings {
  readonly enabled: boolean;
  readonly email: string;
}
export interface MonitoringPage {
  readonly snapshot: MonitoringSnapshot;
  readonly entries: readonly MonitoringEvent[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly settings: MonitoringSettings;
}
export interface MonitoringRepositoryPort {
  read(actor: PortalActor, filter: MonitoringFilter): Promise<Result<MonitoringPage>>;
  saveSettings(actor: PortalActor, input: MonitoringSettingsInput): Promise<Result<void>>;
}
export interface OperationalAlertRepositoryPort {
  state(): Promise<
    Result<{ readonly snapshot: MonitoringSnapshot; readonly settings: MonitoringSettings | null }>
  >;
  claim(key: string): Promise<Result<string | null>>;
  finish(id: string, messageId: string | null): Promise<Result<void>>;
}
