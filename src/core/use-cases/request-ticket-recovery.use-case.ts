import type { RateLimitPort } from '../ports/rate-limit.port';
import type { TicketRecoveryPort, TicketRecoveryScope } from '../ports/ticket-recovery.port';
import { TicketRecoverySchema } from '../validation/ticket-recovery';
import { ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok, type Result } from '../../lib/result';
export class RequestTicketRecoveryUseCase {
  constructor(
    private readonly repository: TicketRecoveryPort,
    private readonly sourceLimit: RateLimitPort,
    private readonly emailLimit: RateLimitPort,
  ) {}
  async execute(raw: unknown, source: string): Promise<Result<readonly TicketRecoveryScope[]>> {
    const parsed = TicketRecoverySchema.safeParse(raw);
    if (!parsed.success) return failure(ERROR_CODES.VALIDATION_FAILED, 'TicketRecovery', 'input');
    const admission = await this.sourceLimit.accept(`ticket-recovery:source:${source}`);
    if (!admission.ok)
      return admission.error.code === ERROR_CODES.RATE_LIMITED ? ok([]) : admission;
    const recipient = await this.emailLimit.accept(`ticket-recovery:email:${parsed.data.email}`);
    if (!recipient.ok)
      return recipient.error.code === ERROR_CODES.RATE_LIMITED ? ok([]) : recipient;
    return this.repository.enqueue(parsed.data, new Date());
  }
}
