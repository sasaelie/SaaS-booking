import { describe, expect, it, vi } from 'vitest';
import { Resend } from 'resend';
import { ResendTransactionalMailAdapter } from '../../src/adapters/mail/resend-mail.adapter';
import { mailRecipientAllowed, mailSender } from '../../src/core/domain/mail-delivery';
import { TRANSACTIONAL_MAIL } from '../../src/config/transactional-mail';
const message = {
  to: 'delivered@resend.dev',
  subject: 'Test',
  text: 'Test',
  idempotencyKey: 'mail-test',
};
describe('transactional mail delivery policy', () => {
  it('fails closed until delivery is explicitly configured', () => {
    expect(mailRecipientAllowed(message.to, { mode: 'disabled', production: false })).toBe(false);
    expect(mailRecipientAllowed(message.to, { mode: 'live', production: false })).toBe(false);
    expect(
      mailRecipientAllowed('participant@example.com', { mode: 'live', production: true }),
    ).toBe(true);
  });
  it('allows only provider test addresses and the exact approved mailbox in test mode', () => {
    const policy = { mode: 'test', production: false, testRecipient: 'owner@example.com' } as const;
    expect(mailRecipientAllowed(message.to, policy)).toBe(true);
    expect(mailRecipientAllowed(' OWNER@example.com ', policy)).toBe(true);
    for (const to of [
      'other@example.com',
      'owner@example.com.attacker.test',
      'owner+tag@example.com',
    ])
      expect(mailRecipientAllowed(to, policy)).toBe(false);
  });
  it('keeps the authenticated sender address while safely displaying the organization name', () => {
    expect(mailSender('reservations@mtvc.be', 'Atelier Julie')).toBe(
      '"Atelier Julie via MTVC" <reservations@mtvc.be>',
    );
    const forged = mailSender('reservations@mtvc.be', 'Atelier\r\nBcc: other@example.com <forged>');
    expect(forged).not.toContain('\r');
    expect(forged).not.toContain('\n');
    expect(forged.match(/</g)).toHaveLength(1);
  });
});
it('does not contact the provider for an unauthorized test recipient', async () => {
  const client = new Resend('re_local_test_only');
  const send = vi.spyOn(client.emails, 'send');
  const adapter = new ResendTransactionalMailAdapter(client, 'reservations@mtvc.be', {
    mode: 'test',
    production: false,
  });
  expect((await adapter.send({ ...message, to: 'customer@example.com' })).ok).toBe(false);
  expect(send).not.toHaveBeenCalled();
});
it('preserves the recipient, reply address and stable idempotency key on retry', async () => {
  const client = new Resend('re_local_test_only');
  const send = vi
    .spyOn(client.emails, 'send')
    .mockResolvedValue({ data: { id: 'mail-local-test' }, error: null, headers: null });
  const adapter = new ResendTransactionalMailAdapter(client, 'reservations@mtvc.be', {
    mode: 'test',
    production: false,
  });
  const input = { ...message, senderName: 'Atelier Julie', replyTo: 'julie@example.com' };
  expect((await adapter.send(input)).ok).toBe(true);
  expect((await adapter.send(input)).ok).toBe(true);
  expect(send).toHaveBeenNthCalledWith(
    1,
    {
      from: '"Atelier Julie via MTVC" <reservations@mtvc.be>',
      to: message.to,
      subject: message.subject,
      text: message.text,
      replyTo: input.replyTo,
    },
    { idempotencyKey: message.idempotencyKey },
  );
  expect(send.mock.calls[0]?.[1]).toEqual(send.mock.calls[1]?.[1]);
});
it('keeps provider rejections visible instead of reporting a successful delivery', async () => {
  const client = new Resend('re_local_test_only');
  vi.spyOn(client.emails, 'send').mockRejectedValue(Error('Provider unavailable'));
  const adapter = new ResendTransactionalMailAdapter(client, 'reservations@mtvc.be', {
    mode: 'test',
    production: false,
  });
  expect((await adapter.send(message)).ok).toBe(false);
});
it('ends an unresponsive provider call without claiming success or retaining its timeout', async () => {
  vi.useFakeTimers();
  try {
    const client = new Resend('re_local_test_only');
    vi.spyOn(client.emails, 'send').mockImplementation(() => new Promise(() => {}));
    const adapter = new ResendTransactionalMailAdapter(client, 'reservations@mtvc.be', {
      mode: 'test',
      production: false,
    });
    const result = adapter.send(message);
    await vi.advanceTimersByTimeAsync(TRANSACTIONAL_MAIL.TIMEOUT_MS);
    expect((await result).ok).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
