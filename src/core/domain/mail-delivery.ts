import type { MailDeliveryPolicy } from '../ports/transactional-mail.port';
import { TRANSACTIONAL_MAIL as M } from '../../config/transactional-mail';
export function mailRecipientAllowed(recipient: string, policy: MailDeliveryPolicy): boolean {
  if (policy.mode === 'live') return policy.production;
  if (policy.mode !== 'test') return false;
  const normalized = recipient.trim().toLowerCase();
  return (
    M.TEST_RECIPIENTS.some((value) => value === normalized) ||
    Boolean(policy.testRecipient && normalized === policy.testRecipient.trim().toLowerCase())
  );
}
export function mailSender(address: string, organizationName?: string): string {
  const label = organizationName ? `${organizationName} ${M.ORGANIZATION_SUFFIX}` : M.PLATFORM_NAME;
  const safe = label
    .replace(/[\u0000-\u001f\u007f"\\<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, M.NAME_MAX);
  return `"${safe || M.PLATFORM_NAME}" <${address}>`;
}
