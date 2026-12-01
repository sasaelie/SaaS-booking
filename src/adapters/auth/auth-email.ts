import { createHash } from 'node:crypto';
import type { TransactionalMailPort } from '../../core/ports/transactional-mail.port';
import { AUTH_MAIL, ERROR_CODES } from '../../config/constants';
import { failure } from '../../lib/errors';
export async function sendAuthEmail(
  mail: TransactionalMailPort,
  to: string,
  url: string,
  reset: boolean,
) {
  if (!mail.available) {
    failure(ERROR_CODES.CONFIGURATION_ERROR, 'Authentication', 'mail');
    throw Error('Authentication mail unavailable');
  }
  const result = await mail.send({
    to,
    subject: reset ? AUTH_MAIL.RESET_SUBJECT : AUTH_MAIL.VERIFY_SUBJECT,
    text: `${reset ? AUTH_MAIL.RESET_TEXT : AUTH_MAIL.VERIFY_TEXT}\n\n${url}\n\n${AUTH_MAIL.FOOTER}`,
    idempotencyKey: createHash('sha256').update(url).digest('hex'),
  });
  if (!result.ok) {
    failure(ERROR_CODES.INTERNAL_ERROR, 'Authentication', 'mail');
    throw Error('Authentication mail failed');
  }
}
