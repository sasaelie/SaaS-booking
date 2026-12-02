import type Stripe from 'stripe';
import { billingReturn, type BillingContext } from './context';
export function subscriptionCheckoutParameters(
  context: BillingContext,
  customer: string,
  priceId: string,
): Stripe.Checkout.SessionCreateParams {
  return {
    mode: 'subscription',
    customer,
    line_items: [{ price: priceId, quantity: 1 }],
    billing_address_collection: 'required',
    automatic_tax: { enabled: true },
    customer_update: { address: 'auto', name: 'auto' },
    tax_id_collection: { enabled: true },
    metadata: {
      organization_id: context.organizationId,
      billing_interval: context.interval ?? 'month',
    },
    subscription_data: { metadata: { organization_id: context.organizationId } },
    success_url: `${billingReturn(context)}?retour=paiement`,
    cancel_url: billingReturn(context),
  };
}
