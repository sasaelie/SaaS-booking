import { eq } from 'drizzle-orm';
import { outboxJobs } from '../schema';
import { authorizeProofUpload } from './upload-access';
import { enqueue } from '../jobs/enqueue';
import type { Transaction } from '../transaction';
import type { BankTransferRepositoryPort } from '../../../core/ports/bank.port';
import { ok, type Result } from '../../../lib/result';
import { JOB_TYPES, TIME } from '../../../config/constants';
export async function scheduleUploadCleanup(
  tx: Transaction,
  input: Parameters<BankTransferRepositoryPort['scheduleUploadCleanup']>[0],
): Promise<Result<void>> {
  const permitted = await authorizeProofUpload(tx, input);
  if (!permitted.ok) return permitted;
  const key = `orphan:${input.storageKey}`;
  await enqueue(tx, input.organizationId, JOB_TYPES.PURGE, key, {
    bookingId: input.bookingId,
    storageKey: input.storageKey,
    onlyIfUnattached: true,
  });
  await tx
    .update(outboxJobs)
    .set({ availableAt: new Date(input.now.getTime() + TIME.HOUR_MS) })
    .where(eq(outboxJobs.deduplicationKey, key));
  return ok(undefined);
}
