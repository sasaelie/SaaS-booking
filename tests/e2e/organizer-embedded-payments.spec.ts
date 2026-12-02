import { expect, test, type Page } from '@playwright/test';
import { PLAN_UI } from '../../src/config/commercial';
import { embeddedStripePublishableKey } from '../../src/config/embedded-stripe';
import { paymentsEnabled, stripeTestEnabled } from '../../src/config/staging';
import { ACTIVITY_UI, SETTINGS_UI as UI } from '../../src/config/constants';
import {
  browserDatabase,
  browserSpace,
  closeBrowserDatabase,
  login,
  noHorizontalOverflow,
} from './portal-fixtures';

const embedded = stripeTestEnabled() && Boolean(embeddedStripePublishableKey());
const providerOrigin = 'https://connect-js.stripe.com';
const provider = `${providerOrigin}/v1.0/connect.js`;

async function signInAsOwner(page: Page) {
  const org = await browserSpace();
  await browserDatabase().query('DELETE FROM platform_operators WHERE user_id=$1', [org.actor.id]);
  await browserDatabase().query(
    'UPDATE organization_access SET complimentary=false WHERE organization_id=$1',
    [org.organizationId],
  );
  await login(page, org);
  return `/app/${org.organizationId}`;
}

async function enterPaymentSettingsFromNewActivity(page: Page) {
  const root = await signInAsOwner(page);
  await page.goto(`${root}/activites/nouvelle`);
  const navigation = page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() &&
      new URL(response.url()).pathname === `${root}/reglages`,
  );
  await page.getByRole('link', { name: ACTIVITY_UI.PAYMENT_SETTINGS }).click();
  expect((await navigation).headers()['content-security-policy']).toContain(providerOrigin);
}

const stripeFixture = `
window.StripeConnect = { init: () => ({ connect: {}, logout: async () => {} }) };
customElements.define('stripe-connect-account-onboarding', class extends HTMLElement {
  setConnector() { this.textContent = 'Dossier de démonstration'; }
  setOnLoadErrorInternalOnly() {}
  setOnLoaderStartInternalOnly(callback) { callback({}); }
  setOnExitInternalOnly(callback) { this.addEventListener('click', callback); }
});
`;

async function fakeStripe(page: Page, failFirstLoad: boolean) {
  const attempts = { requests: 0 };
  await page.route(provider, (route) => {
    if (failFirstLoad) {
      failFirstLoad = false;
      return route.abort();
    }
    return route.fulfill({ contentType: 'application/javascript', body: stripeFixture });
  });
  await page.route('**/api/portal/command', (route) => {
    switch (route.request().postDataJSON().action) {
      case 'embedded-stripe-session':
        attempts.requests++;
        return route.fulfill({
          json: { success: true, data: { clientSecret: 'synthetic-browser-only' } },
        });
      case 'refresh-embedded-stripe':
        return route.fulfill({
          json: { success: true, data: { ready: false, status: 'needs_information' } },
        });
      default:
        return route.continue();
    }
  });
  return attempts;
}

async function refuseActivation(page: Page) {
  const sent = Promise.withResolvers<boolean>();
  const release = Promise.withResolvers<boolean>();
  let checks = 0;
  await page.route(provider, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: stripeFixture }),
  );
  await page.route('**/api/portal/command', async (route) => {
    switch (route.request().postDataJSON().action) {
      case 'embedded-stripe-session':
        sent.resolve(true);
        await release.promise;
        return route.fulfill({
          status: 400,
          json: { success: false, code: 'PAYMENT_PROVIDER_ERROR' },
        });
      case 'refresh-embedded-stripe':
        checks++;
        if (checks === 1)
          return route.fulfill({ status: 503, json: { success: false, code: 'INTERNAL_ERROR' } });
    }
    return route.continue();
  });
  return { sent: sent.promise, release: () => release.resolve(true), checks: () => checks };
}

test.afterAll(closeBrowserDatabase);

if (!paymentsEnabled() && process.env['PUBLIC_TEST_MODE'] !== 'true') {
  test('parked payments do not offer Stripe enrollment', async ({ page }) => {
    const root = await signInAsOwner(page);
    await page.goto(`${root}/reglages#paiements`);
    await expect(page.getByRole('heading', { name: UI.STRIPE, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: UI.ACTIVATE })).toHaveCount(0);
  });
}

if (embedded) {
  test('owner can retry verification and activate again after an interrupted request', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const request = await refuseActivation(page);
    const root = await signInAsOwner(page);
    await page.goto(`${root}/reglages#paiements`);
    const panel = page.locator('#paiements');
    const activation = panel.getByRole('button', { name: UI.ACTIVATE });
    await activation.click();
    await request.sent;
    await panel.getByRole('button', { name: UI.FINISH_LATER }).click();
    await expect(panel.getByRole('status')).toHaveText(UI.VERIFYING);
    expect(request.checks()).toBe(0);
    request.release();
    await expect(panel.getByRole('status')).toHaveText(UI.VERIFY_ERROR);
    await panel.getByRole('button', { name: UI.RETRY }).click();
    await expect(activation).toBeVisible();
    await activation.click();
    await expect(panel.getByRole('alert')).toHaveText(UI.DOSSIER_ERROR);
    await panel.getByRole('button', { name: UI.FINISH_LATER }).click();
    await expect(activation).toBeVisible();
    await expect(panel.getByRole('button', { name: UI.RESUME })).toHaveCount(0);
  });
  test('owner can retry an interrupted mobile activation and resume an incomplete dossier', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const calls = await fakeStripe(page, true);
    await enterPaymentSettingsFromNewActivity(page);
    const activate = page.getByRole('button', { name: UI.ACTIVATE });
    await expect(activate).toBeVisible();
    expect(calls.requests).toBe(0);
    await noHorizontalOverflow(page);
    await test.info().attach('activation-mobile', {
      body: await page.locator('#paiements').screenshot(),
      contentType: 'image/png',
    });
    const panel = page.locator('#paiements');
    await expect(panel).toContainText(PLAN_UI.EMBEDDED_FEES);
    await page.setViewportSize({ width: 1280, height: 900 });
    await noHorizontalOverflow(page);
    await test.info().attach('activation-bureau', {
      body: await panel.screenshot(),
      contentType: 'image/png',
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await activate.click();
    await expect(panel.getByRole('alert')).toHaveText(UI.DOSSIER_ERROR);
    await page.getByRole('button', { name: UI.RETRY }).click();
    await page.getByText('Dossier de démonstration', { exact: true }).click();
    await expect(panel.getByRole('status')).toContainText(UI.INCOMPLETE_BADGE);
    expect(calls.requests).toBe(1);
    await page.getByRole('button', { name: UI.RESUME }).click();
    await expect(page.getByText('Dossier de démonstration')).toBeVisible();
    expect(calls.requests).toBe(2);
  });
}
