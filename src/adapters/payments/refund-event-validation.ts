import { z } from 'zod';
import { StripeAmountSchema, StripeCurrencySchema } from './stripe-validation';
export const RefundEventIdentitySchema = z.object({
  id: z.string().min(1),
  payment_intent: z.string().min(1),
});
export const FailedRefundSchema = RefundEventIdentitySchema.extend({
  amount: StripeAmountSchema.positive(),
  currency: StripeCurrencySchema,
  status: z.string().nullable(),
});
