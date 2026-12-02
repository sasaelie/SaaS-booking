import type { Result } from '../../lib/result';
import type { TicketRecoveryInput } from '../validation/ticket-recovery';
export interface TicketRecoveryScope {
  readonly organizationId: string;
  readonly bookingIds: readonly string[];
}
export interface TicketRecoveryPort {
  enqueue(input: TicketRecoveryInput, now: Date): Promise<Result<readonly TicketRecoveryScope[]>>;
}
