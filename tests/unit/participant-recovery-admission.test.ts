import { beforeEach, expect, it, vi } from 'vitest';
import { ok } from '../../src/lib/result';
const probes = vi.hoisted(() => ({
  access: vi.fn(),
  service: vi.fn(),
  execute: vi.fn(),
  body: vi.fn(),
}));
vi.mock('../../src/composition/runtime', () => ({
  runtime: () => ok({ env: { NEXT_PUBLIC_APP_URL: 'https://booking.example' } }),
}));
vi.mock('../../src/composition/portal-mutation', () => ({ portalMutationError: probes.access }));
vi.mock('../../src/composition/participant-recovery', () => ({
  participantRecovery: probes.service,
}));
vi.mock('../../src/lib/http-body', () => ({ boundedJson: probes.body }));
import { POST } from '../../src/app/api/participant/recover/route';
function request(origin = 'https://booking.example') {
  return new Request('https://booking.example/api/participant/recover', {
    method: 'POST',
    headers: { origin },
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  probes.access.mockResolvedValue(null);
  probes.service.mockReturnValue(ok({ execute: probes.execute }));
  probes.execute.mockResolvedValue(ok('synthetic-reservation-code'));
  probes.body.mockResolvedValue(ok({ organizationId: 'organization', bookingId: 'booking' }));
});
it.each([401, 429])(
  'rejects admission with %i before reading or recovering a code',
  async (status) => {
    probes.access.mockResolvedValue(Response.json({ success: false }, { status }));
    expect((await POST(request())).status).toBe(status);
    expect(probes.body).not.toHaveBeenCalled();
    expect(probes.service).not.toHaveBeenCalled();
    expect(probes.execute).not.toHaveBeenCalled();
  },
);
it('rejects an untrusted origin before consuming the organizer mutation budget', async () => {
  expect((await POST(request('https://untrusted.example'))).status).toBe(403);
  expect(probes.access).not.toHaveBeenCalled();
  expect(probes.body).not.toHaveBeenCalled();
  expect(probes.execute).not.toHaveBeenCalled();
});
it('preserves admitted recovery and its private non-cacheable response', async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(await response.json()).toEqual({ success: true, code: 'synthetic-reservation-code' });
  expect(probes.execute).toHaveBeenCalledWith({
    organizationId: 'organization',
    bookingId: 'booking',
  });
});
