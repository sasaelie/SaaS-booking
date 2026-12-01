import type { Resend } from 'resend';
import type {
  MailDeliveryPolicy,
  TransactionalMailPort,
  TransactionalMessage,
} from '../../core/ports/transactional-mail.port';
import { mailRecipientAllowed, mailSender } from '../../core/domain/mail-delivery';
import { TRANSACTIONAL_MAIL as M } from '../../config/transactional-mail';
import { ERROR_CODES, HTTP_STATUS } from '../../config/constants';
import { failure } from '../../lib/errors';
import { ok } from '../../lib/result';
export class ResendTransactionalMailAdapter implements TransactionalMailPort {
  readonly available: boolean;
  constructor(
    private readonly client: Resend | null,
    private readonly from: string | undefined,
    private readonly policy: MailDeliveryPolicy,
  ) {
    this.available = Boolean(
      client && from && policy.mode !== 'disabled' && (policy.mode !== 'live' || policy.production),
    );
  }
  async send(message: TransactionalMessage) {
    if (
      !this.available ||
      !this.client ||
      !this.from ||
      !mailRecipientAllowed(message.to, this.policy)
    )
      return failure(ERROR_CODES.CONFIGURATION_ERROR, 'Mail', 'admission');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('Mail timeout')), M.TIMEOUT_MS);
      });
      const result = await Promise.race([
        this.client.emails.send(
          {
            from: mailSender(this.from, message.senderName),
            to: message.to,
            subject: message.subject,
            text: message.text,
            ...(message.replyTo ? { replyTo: message.replyTo } : {}),
          },
          { idempotencyKey: message.idempotencyKey },
        ),
        deadline,
      ]);
      return providerOutcome(result);
    } catch {
      return failure(ERROR_CODES.INTERNAL_ERROR, 'Mail', 'send');
    } finally {
      clearTimeout(timer);
    }
  }
}
function providerOutcome(result: Awaited<ReturnType<Resend['emails']['send']>>) {
  if (!result.error && result.data?.id) return ok({ id: result.data.id });
  const status = result.error?.statusCode;
  return failure(
    status &&
      status >= HTTP_STATUS.BAD_REQUEST &&
      status < HTTP_STATUS.INTERNAL &&
      status !== HTTP_STATUS.RATE_LIMITED
      ? ERROR_CODES.VALIDATION_FAILED
      : ERROR_CODES.INTERNAL_ERROR,
    'Mail',
    'send',
  );
}
