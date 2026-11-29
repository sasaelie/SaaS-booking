import { lockBookingContext } from '../payment/locks';
import type { Transaction } from '../transaction';
import type { BankTransferRepositoryPort } from '../../../core/ports/bank.port';
import { failure } from '../../../lib/errors';
import { ok, type Result } from '../../../lib/result';
import { ERROR_CODES, PAYMENT_MODES, BOOKING_STATUSES } from '../../../config/constants';
export async function authorizeProofUpload(
  tx: Transaction,
  input: Parameters<BankTransferRepositoryPort['authorizeProofUpload']>[0],
): Promise<Result<void>> {
  const context = await lockBookingContext(tx, input.organizationId, input.bookingId);
  const booking = context?.booking;
  if (
    !booking ||
    !context ||
    context.session.startsAt <= input.now ||
    booking.selfServiceVersion !== input.version ||
    booking.paymentMode !== PAYMENT_MODES.BANK_TRANSFER ||
    ![BOOKING_STATUSES.PENDING_PAYMENT, BOOKING_STATUSES.PROOF_SUBMITTED].some(
      (status) => status === booking.status,
    ) ||
    !booking.lockedUntil ||
    booking.lockedUntil <= input.now
  )
    return failure(ERROR_CODES.UNAUTHORIZED, 'Bank', 'authorizeUpload');
  return ok(undefined);
}
