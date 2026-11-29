import { beforeEach, expect, it, vi } from 'vitest';
import { ok } from '../../src/lib/result';
import { failure } from '../../src/lib/errors';
const probes = vi.hoisted(() => ({ limit: vi.fn(), resolve: vi.fn(), submit: vi.fn() }));
vi.mock('../../src/composition/runtime', () => ({
  runtime: () => ({ ok: true, value: { limiter: { accept: probes.limit } } }),
}));
vi.mock('../../src/composition/participant', () => ({ resolveParticipantToken: probes.resolve }));
vi.mock('../../src/composition/administration', () => ({
  administration: () => ({ bank: { submitProof: probes.submit } }),
}));
import { POST } from '../../src/app/api/bank-proof/route';
beforeEach(() => {
  vi.clearAllMocks();
  probes.limit.mockResolvedValue(ok(undefined));
  probes.resolve.mockResolvedValue(ok('validated-token'));
  probes.submit.mockResolvedValue(ok({ status: 'PROOF_SUBMITTED' }));
});
function uploadRequest() {
  const form = new FormData();
  form.set('token', 'participant-token');
  form.set(
    'proof',
    new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }),
    'proof.jpg',
  );
  return new Request('https://app.example/api/bank-proof', { method: 'POST', body: form });
}
it('rejects an exhausted upload quota before reading or parsing the multipart body', async () => {
  probes.limit.mockResolvedValue(failure('RATE_LIMITED', 'Test', 'quota'));
  const request = uploadRequest();
  if (!request.body) throw Error('Upload body required');
  const read = vi.spyOn(request.body, 'getReader');
  const response = await POST(request);
  expect(response.status).toBe(429);
  expect(read).not.toHaveBeenCalled();
  expect(probes.resolve).not.toHaveBeenCalled();
  expect(probes.submit).not.toHaveBeenCalled();
});
it('preserves an admitted upload and forwards only the resolved reservation token', async () => {
  const response = await POST(uploadRequest());
  expect(response.status).toBe(200);
  expect(probes.submit).toHaveBeenCalledWith({
    token: 'validated-token',
    fileBytes: new Uint8Array([255, 216, 255]),
  });
});
