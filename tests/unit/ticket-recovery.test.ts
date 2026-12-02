import { expect, it, vi } from 'vitest';
import { RequestTicketRecoveryUseCase } from '../../src/core/use-cases/request-ticket-recovery.use-case';
import { ok, err } from '../../src/lib/result';
import { errorValue } from '../../src/lib/errors';
function setup() {
  const enqueue = vi.fn().mockResolvedValue(ok([]));
  const source = { accept: vi.fn().mockResolvedValue(ok(undefined)) };
  const email = { accept: vi.fn().mockResolvedValue(ok(undefined)) };
  return {
    enqueue,
    source,
    email,
    service: new RequestTicketRecoveryUseCase({ enqueue }, source, email),
  };
}
it('validates and normalizes addresses before admission and never queries invalid inputs', async () => {
  const { enqueue, service } = setup();
  expect((await service.execute({ email: 'invalid' }, 'source')).ok).toBe(false);
  expect(enqueue).not.toHaveBeenCalled();
  expect((await service.execute({ email: '  OWNER@EXAMPLE.COM  ' }, 'source')).ok).toBe(true);
  expect(enqueue.mock.calls[0]?.[0]).toEqual({ email: 'owner@example.com' });
});
it('uses independent source and recipient budgets and accepts suppressed requests without lookup', async () => {
  const { enqueue, source, email, service } = setup();
  email.accept.mockResolvedValue(err(errorValue('RATE_LIMITED', 'Test', 'email')));
  expect(await service.execute({ email: 'owner@example.com' }, 'source')).toEqual(ok([]));
  expect(source.accept).toHaveBeenCalledWith('ticket-recovery:source:source');
  expect(email.accept).toHaveBeenCalledWith('ticket-recovery:email:owner@example.com');
  expect(enqueue).not.toHaveBeenCalled();
});
it('does not silently hide a storage outage as a successful request', async () => {
  const { source, service } = setup();
  source.accept.mockResolvedValue(err(errorValue('INTERNAL_ERROR', 'Test', 'db')));
  expect((await service.execute({ email: 'owner@example.com' }, 'source')).ok).toBe(false);
});
