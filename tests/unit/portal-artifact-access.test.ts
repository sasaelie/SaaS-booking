import { expect, it, vi } from 'vitest';
import { PortalArtifactAccessUseCase } from '../../src/core/use-cases/portal/artifact-access.use-case';
import { failure } from '../../src/lib/errors';
import { ok } from '../../src/lib/result';
it('does not allocate artifact budget without a verified identity', async () => {
  const accept = vi.fn();
  const service = new PortalArtifactAccessUseCase(
    { current: async () => failure('UNAUTHORIZED', 'Test', 'identity') },
    { accept },
  );
  expect((await service.execute()).ok).toBe(false);
  expect(accept).not.toHaveBeenCalled();
});
it('shares a stable per-account artifact budget distinct from organizer mutations', async () => {
  const accept = vi.fn(async () => ok(undefined));
  const current = async () => ok({ id: 'organizer', name: 'Test', email: 'test@example.com' });
  expect((await new PortalArtifactAccessUseCase({ current }, { accept }).execute()).ok).toBe(true);
  expect(accept).toHaveBeenCalledExactlyOnceWith('portal-artifact:organizer');
});
it('propagates exhausted and unavailable quotas without admitting artifact work', async () => {
  const current = async () => ok({ id: 'organizer', name: 'Test', email: 'test@example.com' });
  for (const code of ['RATE_LIMITED', 'INTERNAL_ERROR'] as const) {
    const accept = async () => failure(code, 'Test', 'quota');
    const result = await new PortalArtifactAccessUseCase({ current }, { accept }).execute();
    expect(result.ok ? null : result.error.code).toBe(code);
  }
});
