import { expect, test } from '@playwright/test';
import { administrationFinance } from './administration-fixtures';
import {
  browserDatabase,
  closeBrowserDatabase,
  login,
  noHorizontalOverflow,
} from './portal-fixtures';
test.afterAll(closeBrowserDatabase);
async function reviewSpace() {
  const space = await administrationFinance(),
    refundId = `re_${crypto.randomUUID()}`;
  const pool = browserDatabase();
  await pool.query(
    `INSERT INTO financial_entries(organization_id,booking_id,source_key,kind,amount_cents,reference)
    VALUES($1,$2,$3,'REFUND',-3000,$5),($1,$2,$4,'REFUND',3000,$5)`,
    [
      space.organizationId,
      space.bookingId,
      `refund:${refundId}`,
      `refund-reversal:${refundId}`,
      refundId,
    ],
  );
  await pool.query(`UPDATE bookings SET refund_status='PENDING',refund_id=$2 WHERE id=$1`, [
    space.bookingId,
    refundId,
  ]);
  await pool.query(
    `INSERT INTO outbox_jobs(organization_id,type,deduplication_key,payload,attempts,last_error)
    VALUES($1,'REFUND',$2,$3::jsonb,0,'PAYMENT_PROVIDER_ERROR')`,
    [
      space.organizationId,
      `refund-review:${refundId}`,
      JSON.stringify({
        bookingId: space.bookingId,
        paymentReference: 'pi_administration_test',
        amountCents: 3000,
        refundId,
        refundStatus: 'FAILED',
        idempotencyKey: `refund-review:${refundId}`,
      }),
    ],
  );
  return space;
}
test('shows a failed refund and its financial reversal coherently on mobile and desktop', async ({
  page,
}, info) => {
  const space = await reviewSpace();
  await login(page, space);
  await page.goto(`/plateforme/finances?search=${space.slug}`);
  const reversal = page
    .locator('.administration-ledger-row')
    .filter({ hasText: 'Annulation de remboursement' });
  await expect(reversal).toContainText('30,00');
  await expect(reversal).toContainText('Organisateurs');
  const csv = await page.request.get(`/api/plateforme/export?search=${space.slug}&format=csv`);
  expect(csv.ok()).toBe(true);
  expect(await csv.text()).toContain('Annulation de remboursement');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await reversal.scrollIntoViewIfNeeded();
    await expect(reversal).toBeInViewport();
    await noHorizontalOverflow(page);
    await page.screenshot({
      path: info.outputPath(`refund-finance-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  }
  await page.goto(`/plateforme/operations?search=${space.slug}&status=RETRY`);
  const job = page.locator('.administration-entry').filter({ hasText: 'Remboursement par carte' });
  await expect(job).toContainText('À réessayer');
  await expect(job.locator('.status-badge')).toHaveAttribute('data-tone', 'red');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await noHorizontalOverflow(page);
    await page.screenshot({ path: info.outputPath(`refund-review-${width}.png`), fullPage: true });
  }
});
