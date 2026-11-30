import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { browserUser, browserDatabase, closeBrowserDatabase, login } from './portal-fixtures';
const resources = [
  '/api/portal/accounting',
  '/api/portal/qr',
  '/api/plateforme/export',
  '/api/plateforme/documents',
];
const keyHash = (key: string) => createHash('sha256').update(key).digest('hex');
async function exhaust(key: string) {
  await browserDatabase().query(
    'INSERT INTO request_limits(key_hash,window_start,requests) VALUES($1,now(),20)',
    [keyHash(key)],
  );
}
test.afterAll(closeBrowserDatabase);
test('does not allocate artifact work or quota to an anonymous browser', async ({ page }) => {
  for (const path of resources) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(401);
    expect(response.headers()['cache-control']).toContain('no-store');
  }
});
test('shares the artifact quota across formats, prevents header bypass and isolates another account', async ({
  page,
}) => {
  const first = await browserUser();
  await login(page, first);
  await exhaust(`portal-artifact:${first.actor.id}`);
  for (const path of resources)
    for (const format of ['csv', 'xlsx', 'png', 'pdf']) {
      const response = await page.request.get(`${path}?format=${format}`, {
        headers: { 'x-forwarded-for': crypto.randomUUID() },
      });
      expect(response.status(), path).toBe(429);
    }
  const mutations = await browserDatabase().query(
    'SELECT 1 FROM request_limits WHERE key_hash=$1',
    [keyHash(`portal-mutation:${first.actor.id}`)],
  );
  expect(mutations.rowCount).toBe(0);
  await page.context().clearCookies();
  await login(page, await browserUser());
  for (const path of resources) expect((await page.request.get(path)).status(), path).toBe(403);
});
test('uses the existing organizer mutation quota for code recovery, independently of downloads', async ({
  page,
}) => {
  const user = await browserUser();
  await login(page, user);
  await exhaust(`portal-mutation:${user.actor.id}`);
  const response = await page.request.post('/api/participant/recover', {
    headers: { Origin: new URL(page.url()).origin },
    data: { organizationId: crypto.randomUUID(), bookingId: crypto.randomUUID() },
  });
  expect(response.status()).toBe(429);
  expect((await page.request.get('/api/portal/accounting')).status()).toBe(403);
});
