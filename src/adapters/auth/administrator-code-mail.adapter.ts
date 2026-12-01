import type { TransactionalMailPort } from '../../core/ports/transactional-mail.port';
import type { AdministratorCodeMailPort } from '../../core/ports/administrator-codes';
import type { PortalActor } from '../../core/ports/portal-models';
import { ADMIN_CODES as C } from '../../config/administrator-codes';
import { ok } from '../../lib/result';
export class AdministratorCodeMailAdapter implements AdministratorCodeMailPort {
  readonly available: boolean;
  constructor(private readonly mail: TransactionalMailPort) {
    this.available = mail.available;
  }
  async send(actor: PortalActor, code: string, idempotencyKey: string) {
    const result = await this.mail.send({
      to: actor.email,
      subject: C.EMAIL_SUBJECT,
      text: `${C.EMAIL_TEXT}\n\n${code}\n\n${C.EMAIL_FOOTER}`,
      idempotencyKey,
    });
    return result.ok ? ok(undefined) : result;
  }
}
