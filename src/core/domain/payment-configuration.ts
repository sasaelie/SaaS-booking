import { PAYMENT_MODES, type PaymentMode } from '../../config/constants';
import { effectivePaymentMode } from './commercial';

interface StripeSettings {
  readonly stripeReady: boolean;
  readonly merchantAccountId: string | null;
  readonly usesPlatformPayments: boolean;
}

export function canCollectOnline(
  activity: { readonly paymentMode: PaymentMode; readonly priceCents: number },
  pro: boolean,
  settings: StripeSettings,
): boolean {
  if (effectivePaymentMode(activity.paymentMode, activity.priceCents, pro) !== PAYMENT_MODES.STRIPE)
    return true;
  return (
    settings.stripeReady &&
    Boolean(settings.merchantAccountId || (pro && settings.usesPlatformPayments))
  );
}
