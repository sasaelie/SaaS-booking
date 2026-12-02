import { recordSubscriptionInvoice } from './invoice';
import { recordSubscriptionRefund } from './refund';
import type Stripe from 'stripe';
import { invoiceBillingEvent } from './invoice-event';
import { STRIPE_BILLING } from '../../../config/stripe-billing';
import type { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import type { SubscriptionWebhookPort } from '../../../core/ports/subscription-webhook.port';
import { ok, type Result } from '../../../lib/result';
import { failure } from '../../../lib/errors';
import { ERROR_CODES } from '../../../config/constants';
import { atomic, rows, required } from '../../db/transaction';
import type { DrizzlePgDb } from '../../db/client';
import { billingEvent, type BillingEvent } from './webhook-event';
import { billingLock } from './lock';
import { subscriptionValues } from './sync';
import { syncValues } from './sync-values';
import { acceptedPrices, type BillingSettings } from './context';
import { verifyStripeEvent } from '../stripe-webhook';
async function applyEvent(
  db: DrizzlePgDb,
  event: BillingEvent,
  settings: BillingSettings,
  eventType?: string,
) {
  const existing = await rows(
    db,
    sql`SELECT event_id FROM saas_billing_events WHERE event_id=${event.eventId}`,
  );
  if (existing.length) return ok(undefined);
  const subscription = await settings.stripe.subscriptions.retrieve(event.subscriptionId);
  const values = subscriptionValues(subscription, acceptedPrices(settings));
  if (!values.ok) return values;
  return atomic(db, 'SubscriptionWebhook', async (tx) => {
    required(await syncValues(tx, event.organizationId, values.value));
    await tx.execute(
      sql`INSERT INTO saas_billing_events(event_id,organization_id,event_type) VALUES(${event.eventId},${event.organizationId},${eventType ?? null}) ON CONFLICT DO NOTHING`,
    );
    return ok(undefined);
  });
}
export class StripeSubscriptionWebhook implements SubscriptionWebhookPort {
  constructor(
    private readonly pool: Pool,
    private readonly settings: BillingSettings | null,
    private readonly secret: string | undefined,
    private readonly liveMode: boolean,
  ) {}
  async handle(body: string, signature: string): Promise<Result<void>> {
    const settings = this.settings;
    if (!settings || !this.secret)
      return failure(ERROR_CODES.CONFIGURATION_ERROR, 'SubscriptionWebhook', 'configuration');
    const verified = verifyStripeEvent(
      settings.stripe,
      body,
      signature,
      this.secret,
      this.liveMode,
    );
    if (!verified.ok) return verified;
    const event = verified.value;
    if (event.account) return ok(undefined);
    if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed')
      return this.handleInvoice(event, settings);
    if (event.type === 'charge.refunded' && !event.account) {
      const charge = event.data.object;
      return billingLock(
        this.pool,
        charge.id,
        (db) => recordSubscriptionRefund(db, charge, settings),
        true,
      );
    }
    const parsed = billingEvent(event);
    if (!parsed.ok) return parsed;
    const payment = parsed.value;
    return payment
      ? billingLock(
          this.pool,
          payment.organizationId,
          (db) => applyEvent(db, payment, settings),
          true,
        )
      : ok(undefined);
  }
  private async handleInvoice(
    event: Stripe.InvoicePaidEvent | Stripe.InvoicePaymentFailedEvent,
    settings: BillingSettings,
  ): Promise<Result<void>> {
    const mapped = await invoiceBillingEvent(event.data.object, event.id, settings);
    if (!mapped.ok) return mapped;
    const payment = mapped.value;
    if (!payment) return ok(undefined);
    return billingLock(
      this.pool,
      payment.organizationId,
      async (db) => {
        if (event.type === 'invoice.paid') {
          const recorded = await recordSubscriptionInvoice(db, event.data.object, settings);
          if (!recorded.ok) return recorded;
        }
        return applyEvent(
          db,
          payment,
          settings,
          event.type === 'invoice.payment_failed'
            ? STRIPE_BILLING.PAYMENT_FAILED
            : STRIPE_BILLING.INVOICE_PAID,
        );
      },
      true,
    );
  }
}
