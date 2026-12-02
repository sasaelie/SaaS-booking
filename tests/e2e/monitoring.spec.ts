import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  browserDatabase,
  browserSpace,
  browserUser,
  closeBrowserDatabase,
  login,
  noHorizontalOverflow,
} from './portal-fixtures';
test.afterAll(closeBrowserDatabase);
test('protects the journal and alert configuration from ordinary organizers and foreign origins', async ({
  page,
}) => {
  const ordinary = await browserUser();
  await login(page, ordinary);
  await page.goto('/plateforme/surveillance');
  await expect(
    page.getByRole('heading', {
      name: 'Cet espace est réservé aux administrateurs de la plateforme.',
    }),
  ).toBeVisible();
  expect(
    (
      await page.request.post('/api/plateforme/monitoring', {
        data: { enabled: true, email: 'intruder@example.com' },
      })
    ).ok(),
  ).toBe(false);
  const space = await browserSpace();
  await page.context().clearCookies();
  await login(page, space);
  expect(
    (
      await page.request.post('/api/plateforme/monitoring', {
        headers: { origin: 'https://foreign.example.invalid' },
        data: { enabled: true, email: 'intruder@example.com' },
      })
    ).status(),
  ).toBe(403);
});
test('shows a private searchable mail journal and keeps the approved design responsive', async ({
  page,
}, info) => {
  const space = await browserSpace();
  await browserDatabase().query(
    "INSERT INTO outbox_jobs(organization_id,type,deduplication_key,payload,attempts,last_error) VALUES($1,'CONFIRMATION',$2,$3,2,'RAW-ERROR-SECRET')",
    [
      space.organizationId,
      crypto.randomUUID(),
      { secret: 'private-ticket-secret', email: 'private-participant@example.com' },
    ],
  );
  await login(page, space);
  await page.goto('/plateforme');
  await page.getByRole('link', { name: 'Suivi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Surveillance', exact: true })).toBeVisible();
  await page.getByLabel('Catégorie', { exact: true }).selectOption('MAIL');
  await page.getByRole('button', { name: 'Filtrer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'E-mails de l’application', exact: true }),
  ).toBeVisible();
  await captureMonitoring(page, info);
});
test('saves private administrator delivery preferences and can turn them off again', async ({
  page,
}) => {
  const space = await browserSpace();
  await login(page, space);
  await page.goto('/plateforme/surveillance');
  await page.getByText('Alertes importantes par e-mail', { exact: true }).click();
  await page
    .getByLabel('Adresse de réception privée', { exact: true })
    .fill('delivered@resend.dev');
  await page.getByLabel('Recevoir les alertes importantes', { exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer les alertes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Préférences enregistrées.');
  expect(
    (
      await browserDatabase().query(
        'SELECT enabled,email FROM operational_alert_settings WHERE id=1',
      )
    ).rows[0],
  ).toMatchObject({ enabled: true, email: 'delivered@resend.dev' });
  await page.getByLabel('Recevoir les alertes importantes', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer les alertes', exact: true }).click();
  await expect
    .poll(
      async () =>
        (await browserDatabase().query('SELECT enabled FROM operational_alert_settings WHERE id=1'))
          .rows[0]?.enabled,
    )
    .toBe(false);
});

async function captureMonitoring(page: Page, info: TestInfo) {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload({ waitUntil: 'networkidle' });
    await noHorizontalOverflow(page);
    const body = await page.locator('main').innerText();
    for (const secret of [
      'private-ticket-secret',
      'private-participant@example.com',
      'RAW-ERROR-SECRET',
    ])
      expect(body).not.toContain(secret);
    await page.screenshot({
      path: info.outputPath(`surveillance-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    if ([390, 1280].includes(width)) await captureMonitoringDetails(page, info, width);
  }
}
async function captureMonitoringDetails(page: Page, info: TestInfo, width: number) {
  await page.screenshot({
    path: info.outputPath(`surveillance-${width}-haut.png`),
    animations: 'disabled',
  });
  await page
    .getByText('Rapprochement des paiements', { exact: true })
    .first()
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath(`surveillance-${width}-controles.png`),
    animations: 'disabled',
  });
}
