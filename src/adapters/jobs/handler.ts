import { purgeBrand } from './purge-brand';
import { purgeProof } from './purge';
import type { TransactionalMailPort } from '../../core/ports/transactional-mail.port';
import type { JobHandlerPort, JobEffect } from '../../core/ports/jobs.port';
import type { PaymentGatewayPort } from '../../core/ports/payment-gateway.port';
import type { PrivateProofStoragePort } from '../../core/ports/bank.port';
import type { DrizzlePgDb } from '../db/client';
import { JOB_TYPES, ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok, type Result } from '../../lib/result';
import { RefundJobSchema } from './job-validation';
import { mailContent } from './mail-content';
import { reconcileFinancial } from './reconcile-financial';
import { reconcilePayout } from './reconcile-payout';
interface JobHandlerDeps {
  readonly db: DrizzlePgDb;
  readonly gateway: PaymentGatewayPort;
  readonly storage: PrivateProofStoragePort;
  readonly mail: TransactionalMailPort;
  readonly appUrl: string;
  readonly secret: string;
}
export class ProductionJobHandler implements JobHandlerPort {
  constructor(private readonly deps: JobHandlerDeps) {}
  async execute(type: string, payload: unknown, key: string): Promise<Result<JobEffect>> {
    try {
      if (type === JOB_TYPES.FINANCIAL_PAYOUT)
        return reconcilePayout(this.deps.db, this.deps.gateway, payload);
      if (type === JOB_TYPES.FINANCIAL_RECONCILE)
        return reconcileFinancial(this.deps.db, this.deps.gateway, payload);
      if (type === JOB_TYPES.REFUND)
        return this.deps.gateway.refundPayment({
          ...RefundJobSchema.parse(payload),
          reason: 'Booking refund',
        });
      if (type === JOB_TYPES.MEDIA_PURGE)
        return purgeBrand(this.deps.db, this.deps.storage, payload);
      if (type === JOB_TYPES.PURGE) return purgeProof(this.deps.db, this.deps.storage, payload);
      const content = await mailContent(
        this.deps.db,
        type,
        payload,
        this.deps.appUrl,
        this.deps.secret,
      );
      if (!content) return ok({});
      const sent = await this.deps.mail.send({ ...content, idempotencyKey: key });
      return sent.ok ? ok({ mailMessageId: sent.value.id }) : sent;
    } catch {
      return failure(ERROR_CODES.INTERNAL_ERROR, 'Jobs', 'execute');
    }
  }
}
