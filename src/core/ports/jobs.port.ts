import type { Result } from '../../lib/result';
export interface JobEffect {
  readonly mailMessageId?: string;
  readonly preserveProof?: true;
  readonly refundId?: string;
  readonly status?: import('../../config/refunds').RefundState;
}
export interface JobHandlerPort {
  execute(type: string, payload: unknown, idempotencyKey: string): Promise<Result<JobEffect>>;
}
export interface JobBatchOptions {
  readonly notificationsOnly: boolean;
  readonly createdSince?: Date;
  readonly organizationId?: string;
}
export interface JobRunnerPort {
  runTicketRecovery(
    organizationId: string,
    bookingIds: readonly string[],
  ): Promise<Result<{ readonly completed: number; readonly deferred: number }>>;
  runConfirmation(
    organizationId: string,
    bookingId: string,
  ): Promise<Result<{ readonly completed: number; readonly deferred: number }>>;
  runCancellationBatch(
    organizationId: string,
    bookingIds: readonly string[],
  ): Promise<Result<{ readonly completed: number; readonly deferred: number }>>;
  runBatch(
    options?: JobBatchOptions,
  ): Promise<Result<{ readonly completed: number; readonly deferred: number }>>;
}
