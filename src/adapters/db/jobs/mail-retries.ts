import { sql } from 'drizzle-orm';
import type { Transaction } from '../transaction';
import { notificationScope, type JobScope } from './job-filter';
import { TRANSACTIONAL_MAIL as M } from '../../../config/transactional-mail';
import { ERROR_CODES, TIME } from '../../../config/constants';
export function expireMailRetries(tx: Transaction, scope?: JobScope, now = new Date()) {
  const deadline = new Date(now.getTime() - M.RETRY_WINDOW_HOURS * TIME.HOUR_MS);
  return tx.execute(sql`
    UPDATE outbox_jobs SET last_error=${M.RETRY_STOP_ERROR}
    WHERE completed_at IS NULL AND last_error IS DISTINCT FROM ${M.RETRY_STOP_ERROR}
      AND type IN (${sql.join(
        M.JOB_TYPES.map((type) => sql`${type}`),
        sql`,`,
      )})
      AND (attempts>=${M.MAX_ATTEMPTS} OR last_error=${ERROR_CODES.VALIDATION_FAILED}
        OR (payload->>${M.ATTEMPT_FIELD})::timestamptz<=${deadline.toISOString()}::timestamptz)
      ${notificationScope(scope)}
  `);
}
