import { sql } from 'drizzle-orm';
import { JOB_TYPES } from '../../../config/constants';
import { TRANSACTIONAL_MAIL } from '../../../config/transactional-mail';
import type { JobBatchOptions } from '../../../core/ports/jobs.port';
export interface NotificationScope {
  readonly organizationId: string;
  readonly bookingIds: readonly string[];
  readonly deduplicationPrefix?: string;
  readonly type: typeof JOB_TYPES.CONFIRMATION | typeof JOB_TYPES.CANCELLATION;
}
export type JobScope = NotificationScope | JobBatchOptions;
export function notificationScope(scope?: JobScope) {
  if (scope && 'notificationsOnly' in scope) {
    const types = scope.notificationsOnly
      ? sql`AND type IN (${sql.join(
          TRANSACTIONAL_MAIL.JOB_TYPES.map((type) => sql`${type}`),
          sql`,`,
        )})`
      : sql``;
    return sql`${types}
      ${scope.organizationId ? sql`AND organization_id=${scope.organizationId}` : sql``}
      ${scope.createdSince ? sql`AND created_at>=${scope.createdSince.toISOString()}::timestamptz` : sql``}`;
  }
  return scope
    ? sql`AND organization_id=${scope.organizationId} AND type=${scope.type} AND payload->>'bookingId' IN (${sql.join(
        scope.bookingIds.map((id) => sql`${id}`),
        sql`,`,
      )}) ${scope.deduplicationPrefix ? sql`AND deduplication_key LIKE ${`${scope.deduplicationPrefix}%`}` : sql``}`
    : sql``;
}
