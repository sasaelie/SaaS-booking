import { sql, eq } from 'drizzle-orm';
import { outboxJobs } from '../schema';
import { rows, atomic } from '../transaction';
import type { DrizzlePgDb } from '../client';
import { notificationScope, type JobScope } from './job-filter';
import { JOB_RULES, JOB_TYPES, TIME } from '../../../config/constants';
import { ok } from '../../../lib/result';
import { expireMailRetries } from './mail-retries';
import { TRANSACTIONAL_MAIL as M } from '../../../config/transactional-mail';
export function claimJob(db: DrizzlePgDb, scope?: JobScope) {
  return atomic(db, 'Jobs', async (tx) => {
    await expireMailRetries(tx, scope);
    const [candidate] = await rows<{ id: string }>(
      tx,
      sql`SELECT id FROM outbox_jobs WHERE completed_at IS NULL AND available_at<=now()
        AND last_error IS DISTINCT FROM ${M.RETRY_STOP_ERROR} ${notificationScope(scope)}
        ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 1`,
    );
    if (!candidate) return ok(null);
    const now = new Date();
    const [job] = await tx
      .update(outboxJobs)
      .set({
        availableAt: new Date(now.getTime() + JOB_RULES.LEASE_MINUTES * TIME.MINUTE_MS),
        payload: sql`CASE WHEN ${outboxJobs.type}=${JOB_TYPES.REFUND} AND NOT (${outboxJobs.payload} ? 'firstAttemptAt')
          THEN ${outboxJobs.payload} || jsonb_build_object('firstAttemptAt',${now.toISOString()}::text)
          WHEN ${outboxJobs.type} IN (${sql.join(
            M.JOB_TYPES.map((type) => sql`${type}`),
            sql`,`,
          )}) AND NOT (${outboxJobs.payload} ? ${M.ATTEMPT_FIELD})
          THEN ${outboxJobs.payload} || jsonb_build_object(${M.ATTEMPT_FIELD}::text,${now.toISOString()}::text) ELSE ${outboxJobs.payload} END`,
      })
      .where(eq(outboxJobs.id, candidate.id))
      .returning();
    return ok(job ?? null);
  });
}
