import { createHash } from 'node:crypto';
import { readEnvironment } from '../src/config/env';
import { providers } from '../src/composition/providers';
import { TRANSACTIONAL_MAIL as M } from '../src/config/transactional-mail';
async function main() {
  const parsed = readEnvironment();
  if (!parsed.ok) throw Error('Invalid mail configuration');
  const { mail } = providers(parsed.value);
  if (!mail.available) throw Error('Email delivery is not configured');
  if (!process.argv.includes('--send-test')) {
    console.info(
      JSON.stringify({ mailConfiguration: 'configured', mode: parsed.value.MAIL_DELIVERY_MODE }),
    );
    return;
  }
  const recipient = parsed.value.MAIL_TEST_RECIPIENT ?? M.TEST_RECIPIENTS[0];
  const key = createHash('sha256')
    .update(`${parsed.value.NEXT_PUBLIC_APP_URL}:${process.env['VERCEL_URL'] ?? 'local'}`)
    .digest('hex');
  const result = await mail.send({
    to: recipient,
    subject: M.PROBE_SUBJECT,
    text: M.PROBE_TEXT,
    idempotencyKey: key,
  });
  if (!result.ok) throw Error('Email provider rejected the controlled test');
  console.info(
    JSON.stringify({
      mailProbe: {
        accepted: true,
        messageId: result.value.id,
        recipient: parsed.value.MAIL_TEST_RECIPIENT
          ? 'approved-test-mailbox'
          : 'provider-simulator',
      },
    }),
  );
}
void main().catch(() => {
  console.error('Email check failed. No credential, recipient or personal access link displayed.');
  process.exitCode = 1;
});
