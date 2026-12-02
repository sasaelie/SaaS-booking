import { expect, test, type Page } from '@playwright/test';
import { drizzle } from 'drizzle-orm/node-postgres';
import { administrationFinance } from './administration-fixtures';
import { browserDatabase, closeBrowserDatabase, login } from './portal-fixtures';
import { DrizzleJobRunner } from '../../src/adapters/db/jobs/runner';
import { ProductionJobHandler } from '../../src/adapters/jobs/handler';
import type { PaymentGatewayPort } from '../../src/core/ports/payment-gateway.port';
import { required } from '../../src/adapters/db/transaction';
import { ok } from '../../src/lib/result';
test.afterAll(closeBrowserDatabase);
test('cancels from the organizer screen and persists one successful refund through the real worker', async ({
  page,
}) => {
  const space = await administrationFinance();
  const reference = `pi_browser_${crypto.randomUUID()}`;
  await browserDatabase().query('UPDATE bookings SET payment_reference=$2 WHERE id=$1', [
    space.bookingId,
    reference,
  ]);
  await browserDatabase().query(
    'UPDATE financial_payments SET payment_reference=$2 WHERE booking_id=$1',
    [space.bookingId, reference],
  );
  await login(page, space);
  await page.goto(
    `/app/${space.organizationId}/seances/${space.activityId}?startsAt=${encodeURIComponent(space.date.toISOString())}`,
  );
  await cancelSession(page);
  await expect(page.getByText('Séance annulée', { exact: true })).toBeVisible();
  const calls: unknown[] = [];
  const runner = refundRunner(calls);
  required(
    await runner.runBatch({ organizationId: space.organizationId, notificationsOnly: false }),
  );
  required(
    await runner.runBatch({ organizationId: space.organizationId, notificationsOnly: false }),
  );
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ amountCents: 3000, paymentReference: reference });
  await refundedOnce(space.bookingId);
  await page.reload();
  await page.locator('.portal-booking-card > summary').click();
  await expect(page.getByText('Remboursement effectué', { exact: true })).toBeVisible();
});
async function refundedOnce(bookingId: string) {
  const booking = await browserDatabase().query(
    'SELECT status,refund_status FROM bookings WHERE id=$1',
    [bookingId],
  );
  expect(booking.rows[0]).toEqual({ status: 'CANCELLED_BY_ORGANIZER', refund_status: 'REFUNDED' });
  const ledger = await browserDatabase().query(
    "SELECT amount_cents FROM financial_entries WHERE booking_id=$1 AND kind='REFUND'",
    [bookingId],
  );
  expect(ledger.rows).toEqual([{ amount_cents: -3000 }]);
}
async function cancelSession(page: Page) {
  await page
    .locator('.portal-session-details > details')
    .filter({ has: page.getByText('Annuler cette séance', { exact: true }) })
    .locator('summary')
    .click();
  await page.getByLabel('Motif', { exact: true }).fill('Annulation de validation locale');
  await page.getByRole('button', { name: 'Annuler cette séance', exact: true }).click();
  await page.getByLabel('Je confirme cette opération.', { exact: true }).check();
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
}
function refundRunner(calls: unknown[]) {
  const gateway: PaymentGatewayPort = {
    mode: 'STRIPE',
    initiatePayment: async () => {
      throw Error('This is not a Checkout test');
    },
    verifyWebhookAndParse: async () => ok(null),
    refundPayment: async (input) => {
      calls.push(input);
      return ok({ refundId: `re_${input.idempotencyKey}`, status: 'SUCCEEDED' });
    },
  };
  const handler = new ProductionJobHandler({
    db: drizzle(browserDatabase()),
    gateway,
    storage: {
      uploadPrivateProof: async ({ storageKey }) => ok({ storageKey }),
      getTemporaryAdminViewUrl: async () => ok({ presignedUrl: '' }),
      deleteProofImmediately: async () => ok({ deleted: true }),
    },
    mail: {
      available: false,
      send: async () => {
        throw Error('No external mail in this local test');
      },
    },
    appUrl: 'http://127.0.0.1:3030',
    secret: process.env['SELF_CANCEL_HMAC_SECRET'] ?? '',
  });
  return new DrizzleJobRunner(drizzle(browserDatabase()), handler);
}
