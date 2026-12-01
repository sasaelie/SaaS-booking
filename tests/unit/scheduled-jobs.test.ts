import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  env: {
    CRON_SECRET: 'local-job-test-secret',
    JOBS_MODE: 'notifications',
    JOBS_CREATED_SINCE: '2026-12-01T00:00:00.000Z',
    OPERATIONAL_PURGE_ENABLED: 'false',
  },
  runBatch: vi.fn(),
  retention: vi.fn(),
}));
vi.mock('../../src/composition/runtime', () => ({
  runtime: () => ({ ok: true, value: { env: state.env, runner: { runBatch: state.runBatch } } }),
}));
vi.mock('../../src/composition/administration', () => ({
  administration: () => ({ gdpr: { runScheduledUnpaidAnonymization: state.retention } }),
}));
import { GET, POST } from '../../src/app/api/jobs/route';
const request = (authorized = true) =>
  new Request('https://booking.example.com/api/jobs', {
    headers: authorized ? { authorization: 'Bearer local-job-test-secret' } : {},
  });
beforeEach(() => {
  vi.clearAllMocks();
  state.env.JOBS_MODE = 'notifications';
  state.env.OPERATIONAL_PURGE_ENABLED = 'false';
  state.runBatch.mockResolvedValue({ ok: true, value: { completed: 1, deferred: 0 } });
  state.retention.mockResolvedValue({ ok: true, value: {} });
});
it('rejects anonymous GET and POST without claiming jobs or touching retention', async () => {
  for (const handler of [GET, POST]) expect((await handler(request(false))).status).toBe(401);
  expect(state.runBatch).not.toHaveBeenCalled();
  expect(state.retention).not.toHaveBeenCalled();
});
it('supports authenticated cron GET while preserving notification scope and the cutover timestamp', async () => {
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(state.runBatch).toHaveBeenCalledWith({
    notificationsOnly: true,
    createdSince: new Date(state.env.JOBS_CREATED_SINCE),
  });
  expect(state.retention).not.toHaveBeenCalled();
});
it('requires separate explicit activation before anonymizing data', async () => {
  state.env.JOBS_MODE = 'all';
  await POST(request());
  expect(state.retention).not.toHaveBeenCalled();
  state.env.OPERATIONAL_PURGE_ENABLED = 'true';
  await POST(request());
  expect(state.retention).toHaveBeenCalledOnce();
});
it('leaves all queued work untouched when the scheduler is disabled', async () => {
  state.env.JOBS_MODE = 'disabled';
  expect((await GET(request())).status).toBe(503);
  expect(state.runBatch).not.toHaveBeenCalled();
});
