import type Stripe from 'stripe';
import { acceptedPrices, type BillingSettings } from './context';
import { parseBillingEvent, type BillingEvent } from './webhook-event';
import { ok, type Result } from '../../../lib/result';
import { failure } from '../../../lib/errors';
import { ERROR_CODES, SAAS } from '../../../config/constants';
export async function invoiceBillingEvent(
  invoice: Stripe.Invoice,
  eventId: string,
  settings: BillingSettings,
): Promise<Result<BillingEvent | null>> {
  const reference = invoice.parent?.subscription_details?.subscription;
  if (!reference) return ok(null);
  const subscription = await settings.stripe.subscriptions.retrieve(
    typeof reference === 'string' ? reference : reference.id,
  );
  if (!subscription.items.data.some((item) => acceptedPrices(settings).includes(item.price.id)))
    return ok(null);
  const customer = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
  const subscriber =
    typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
  if (!customer || customer !== subscriber || invoice.currency !== SAAS.CURRENCY.toLowerCase())
    return failure(ERROR_CODES.UNAUTHORIZED, 'SubscriptionInvoice', 'customer');
  return parseBillingEvent(eventId, subscription.metadata['organization_id'], subscription.id);
}
