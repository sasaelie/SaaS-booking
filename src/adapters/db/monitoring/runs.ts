import { sql } from 'drizzle-orm';
import type { DrizzlePgDb } from '../client';
import { atomic, rows } from '../transaction';
import { MONITORING as M } from '../../../config/monitoring';
import { TIME } from '../../../config/constants';
import { ok, type Result } from '../../../lib/result';
export class DrizzleOperationalRuns {
  constructor(private readonly db: DrizzlePgDb) {}
  start() {
    return atomic(this.db, 'OperationalRuns', async (tx) => {
      await tx.execute(
        sql`DELETE FROM operational_runs WHERE started_at<${new Date(Date.now() - M.RETENTION_DAYS * TIME.DAY_MS).toISOString()}::timestamptz AND status<>'RUNNING'`,
      );
      const [entry] = await rows<{ id: string }>(
        tx,
        sql`INSERT INTO operational_runs(status) VALUES('RUNNING') RETURNING id`,
      );
      if (!entry) throw Error('Run not recorded');
      return ok(entry.id);
    });
  }
  finish(id: string, outcome: Result<{ readonly completed: number; readonly deferred: number }>) {
    return atomic(this.db, 'OperationalRuns', async (tx) => {
      await tx.execute(sql`UPDATE operational_runs SET status=${outcome.ok ? 'SUCCEEDED' : 'FAILED'},finished_at=now(),
        completed=${outcome.ok ? outcome.value.completed : 0},deferred=${outcome.ok ? outcome.value.deferred : 0}
        WHERE id=${id} AND status='RUNNING'`);
      return ok(undefined);
    });
  }
}
