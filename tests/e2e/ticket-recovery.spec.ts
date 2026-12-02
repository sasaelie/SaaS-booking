import { expect, test, type Page } from '@playwright/test';
import { drizzle } from 'drizzle-orm/node-postgres';
import {
  browserSpace,
  browserDatabase,
  closeBrowserDatabase,
  noHorizontalOverflow,
} from './portal-fixtures';
import { mailContent } from '../../src/adapters/jobs/mail-content';
import { TICKET_RECOVERY } from '../../src/config/ticket-recovery';
test.afterAll(closeBrowserDatabase);
test('recovers a confirmed reservation after its browser page is closed without creating another booking', async ({
  browser,
}, info) => {
  const space = await browserSpace();
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = `recovery-${crypto.randomUUID()}@example.com`;
  await bookThenClose(page, space, email);
  const fresh = await context.newPage();
  await fresh.goto(`/retrouver-mon-billet?organisation=${space.slug}`);
  const response = fresh.waitForResponse('**/api/participant/resend-ticket');
  await fresh.getByLabel('Adresse e-mail de la réservation').fill(email);
  await fresh.getByRole('button', { name: TICKET_RECOVERY.SUBMIT }).click();
  expect(await (await response).json()).toEqual({ success: true });
  await expect(fresh.getByRole('status')).toHaveText(TICKET_RECOVERY.RESPONSE);
  await expect.poll(async () => (await recoveryJob(space.organizationId)).length).toBe(1);
  const [job] = await recoveryJob(space.organizationId);
  const content = await mailContent(
    drizzle(browserDatabase()),
    'CONFIRMATION',
    job?.payload,
    new URL(fresh.url()).origin,
    process.env['SELF_CANCEL_HMAC_SECRET'] ?? '',
  );
  expect(content?.to).toBe(email);
  const link = content?.text.match(/https?:\/\/[^\s]+\/manage#code=[^\s]+/)?.[0];
  expect(link).toBeTruthy();
  await fresh.goto(link ?? '');
  await expect(fresh.getByText('Réservation confirmée · 1 place')).toBeVisible();
  await fresh.screenshot({ path: info.outputPath('billet-retrouve.png'), fullPage: true });
  expect(
    (
      await browserDatabase().query('SELECT id FROM bookings WHERE organization_id=$1', [
        space.organizationId,
      ])
    ).rowCount,
  ).toBe(1);
  await context.close();
});
async function bookThenClose(
  page: Page,
  space: Awaited<ReturnType<typeof browserSpace>>,
  email: string,
) {
  await page.goto(`/${space.slug}/${space.activityId}`);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('textbox', { name: 'Prénom', exact: true }).fill('Alex');
  await page.getByRole('textbox', { name: 'Nom', exact: true }).fill('Participant');
  await page.getByRole('textbox', { name: 'Adresse e-mail', exact: true }).fill(email);
  await page.getByRole('checkbox', { name: /Je certifie/ }).check();
  await page.getByRole('checkbox', { name: /J’ai lu et j’accepte/ }).check();
  const submitted = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && !!response.request().headers()['next-action'],
  );
  await page.getByRole('button', { name: 'Confirmer ma place', exact: true }).click();
  await submitted;
  await page.close();
}
async function recoveryJob(organizationId: string) {
  return (
    await browserDatabase().query<{ payload: unknown }>(
      "SELECT payload FROM outbox_jobs WHERE organization_id=$1 AND deduplication_key LIKE 'ticket-recovery:%'",
      [organizationId],
    )
  ).rows;
}
test('keeps recovery private, responsive and usable from a catalog without revealing an unknown mailbox', async ({
  page,
}, info) => {
  const space = await browserSpace();
  await page.goto(`/${space.slug}`);
  await page.getByRole('link', { name: TICKET_RECOVERY.TITLE }).click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await noHorizontalOverflow(page);
    await page.screenshot({ path: info.outputPath(`recuperation-${width}.png`), fullPage: true });
  }
  await page.getByLabel('Adresse e-mail de la réservation').fill('absent@example.invalid');
  const response = page.waitForResponse('**/api/participant/resend-ticket');
  await page.getByRole('button', { name: TICKET_RECOVERY.SUBMIT }).click();
  expect(await (await response).json()).toEqual({ success: true });
  await expect(page.getByRole('status')).toHaveText(TICKET_RECOVERY.RESPONSE);
  const csrf = await page.request.post('/api/participant/resend-ticket', {
    headers: { Origin: 'https://foreign.example' },
    data: { email: 'absent@example.invalid' },
  });
  expect(csrf.status()).toBe(403);
});
