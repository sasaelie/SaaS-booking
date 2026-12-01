import type { Result } from '../../lib/result';
export interface MailDeliveryPolicy {
  readonly mode: 'disabled' | 'test' | 'live';
  readonly production: boolean;
  readonly testRecipient?: string;
}
export interface TransactionalMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly senderName?: string;
  readonly replyTo?: string;
  readonly idempotencyKey: string;
}
export interface TransactionalMailPort {
  readonly available: boolean;
  send(message: TransactionalMessage): Promise<Result<{ readonly id: string }>>;
}
