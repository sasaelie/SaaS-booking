import type Stripe from 'stripe';
import type { FinancialPaymentInput, ReconciledPayment } from '../../core/ports/financial.port';
import { ok, type Result } from '../../lib/result';
import { failure } from '../../lib/errors';
import { ERROR_CODES } from '../../config/constants';
const EXPAND_CHARGE = {
  DIRECT: ['latest_charge.balance_transaction'],
  DESTINATION: [
    'latest_charge.balance_transaction',
    'latest_charge.application_fee',
    'latest_charge.transfer',
  ],
};
export async function reconcileStripePayment(
  stripe: Stripe,
  input: FinancialPaymentInput,
): Promise<Result<ReconciledPayment | null>> {
  try {
    const intent = await stripe.paymentIntents.retrieve(
      input.paymentReference,
      { expand: EXPAND_CHARGE[input.chargeModel] },
      input.chargeModel === 'DIRECT' && input.merchantAccountId
        ? { stripeAccount: input.merchantAccountId }
        : {},
    );
    if (
      intent.metadata['organization_id'] !== input.organizationId ||
      intent.metadata['booking_id'] !== input.bookingId
    )
      return failure(ERROR_CODES.UNAUTHORIZED, 'Reconciliation', 'scope');
    const valid = validateCommissionAndDestination(intent, input);
    if (!valid.ok) return valid;
    const expanded = expandedCharge(intent, input);
    if (!expanded) return ok(null);
    const { charge, balance } = expanded;
    const fees = processorFee(balance, input);
    if (fees === null) return failure(ERROR_CODES.CONFLICT, 'Reconciliation', 'fee-breakdown');
    const fee = await applicationFee(stripe, charge, input);
    if (!fee.ok) return fee;
    const refunds = await refundValues(stripe, charge, input);
    return ok({ ...chargeValues(charge, balance, fees, fee.value), refunds });
  } catch {
    return failure(ERROR_CODES.PAYMENT_PROVIDER_ERROR, 'Reconciliation', 'retrieve');
  }
}

async function applicationFee(stripe: Stripe, charge: Stripe.Charge, input: FinancialPaymentInput) {
  const reference = charge.application_fee;
  if (!reference) return ok(null);
  const fee =
    typeof reference === 'string' ? await stripe.applicationFees.retrieve(reference) : reference;
  if (input.chargeModel === 'DIRECT' && input.commissionCents) {
    const chargeId = typeof fee.charge === 'string' ? fee.charge : fee.charge.id;
    const accountId = typeof fee.account === 'string' ? fee.account : fee.account.id;
    if (
      fee.amount !== input.commissionCents ||
      fee.currency !== 'eur' ||
      chargeId !== charge.id ||
      accountId !== input.merchantAccountId
    )
      return failure(ERROR_CODES.CONFLICT, 'Reconciliation', 'application-fee');
  }
  return ok(fee);
}

function processorFee(balance: Stripe.BalanceTransaction, input: FinancialPaymentInput) {
  if (input.chargeModel !== 'DIRECT' || !input.commissionCents) return balance.fee;
  // Direct charges include the application fee in the total charged to the connected account.
  const details = balance.fee_details;
  if (!details || details.reduce((sum, item) => sum + item.amount, 0) !== balance.fee) return null;
  const platformFees = details.filter((item) => item.type === 'application_fee');
  const platformFee = platformFees.reduce((sum, item) => sum + item.amount, 0);
  return platformFee === input.commissionCents ? balance.fee - platformFee : null;
}

function chargeValues(
  charge: Stripe.Charge,
  balance: Stripe.BalanceTransaction,
  processorFeeCents: number,
  fee: Stripe.ApplicationFee | null,
): ReconciledPayment {
  const transferId =
    typeof charge.transfer === 'string' ? charge.transfer : (charge.transfer?.id ?? null);
  return {
    transferredCents:
      charge.transfer && typeof charge.transfer !== 'string' && fee
        ? charge.transfer.amount -
          charge.transfer.amount_reversed -
          fee.amount +
          fee.amount_refunded
        : null,
    chargeId: charge.id,
    balanceTransactionId: balance.id,
    amountCents: charge.amount,
    stripeFeeCents: processorFeeCents,
    currency: balance.currency.toUpperCase(),
    transferId,
    refundedCents: charge.amount_refunded,
    commissionRefundedCents: fee?.amount_refunded ?? 0,
  };
}

function validateCommissionAndDestination(
  intent: Stripe.PaymentIntent,
  input: FinancialPaymentInput,
) {
  if (
    input.chargeModel === 'DESTINATION' &&
    (typeof intent.transfer_data?.destination === 'string'
      ? intent.transfer_data.destination
      : intent.transfer_data?.destination?.id) !== input.merchantAccountId
  )
    return failure(ERROR_CODES.UNAUTHORIZED, 'Reconciliation', 'destination');
  if (
    input.commissionCents !== undefined &&
    (intent.application_fee_amount ?? 0) !== input.commissionCents
  )
    return failure(ERROR_CODES.CONFLICT, 'Reconciliation', 'commission');
  return ok(undefined);
}
async function refundValues(stripe: Stripe, charge: Stripe.Charge, input: FinancialPaymentInput) {
  const refunds: { id: string; amountCents: number }[] = [];
  if (!charge.amount_refunded) return refunds;
  for await (const refund of stripe.refunds.list(
    { charge: charge.id },
    input.chargeModel === 'DIRECT' && input.merchantAccountId
      ? { stripeAccount: input.merchantAccountId }
      : {},
  ))
    if (refund.status === 'succeeded') refunds.push({ id: refund.id, amountCents: refund.amount });
  return refunds;
}

function expandedCharge(intent: Stripe.PaymentIntent, input: FinancialPaymentInput) {
  const charge = intent.latest_charge;
  if (
    !charge ||
    typeof charge === 'string' ||
    !charge.balance_transaction ||
    typeof charge.balance_transaction === 'string'
  )
    return null;
  const balance = charge.balance_transaction;
  if (
    intent.status !== 'succeeded' ||
    balance.currency !== 'eur' ||
    ((input.chargeModel === 'DESTINATION' || Boolean(input.commissionCents)) &&
      !charge.application_fee)
  )
    return null;
  return { charge, balance };
}
