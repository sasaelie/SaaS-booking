import type { AccountingPayment } from '../ports/accounting.port';

type FeePayment = Pick<
  AccountingPayment,
  'balanceTransactionId' | 'commercialPlan' | 'chargeAccountId'
>;

export function feePayer(payment: FeePayment) {
  if (!payment.balanceTransactionId) return '';
  return payment.commercialPlan === 'LIBERTE' && payment.chargeAccountId === null
    ? 'Plateforme'
    : 'Organisateur';
}
