import Stripe from 'stripe';
import { afterEach, expect, it, vi } from 'vitest';
import { reconcileStripePayout } from '../../src/adapters/payments/stripe-payout';

const stripe = new Stripe('sk_test_fixture');
const input = { organizationId: 'org', payoutId: 'po_fixture', merchantAccountId: 'acct_fixture' };
const scope = { stripeAccount: input.merchantAccountId };

afterEach(() => vi.restoreAllMocks());

function payout(reconciliation_status: Stripe.Payout.ReconciliationStatus, automatic = true) {
  return {
    id: input.payoutId,
    automatic,
    status: 'paid',
    currency: 'eur',
    reconciliation_status,
  } as Stripe.Response<Stripe.Payout>;
}

function transactions(sources: unknown[]) {
  return vi.spyOn(stripe.balanceTransactions, 'list').mockReturnValue({
    async *[Symbol.asyncIterator]() {
      for (const source of sources) yield { source };
    },
  } as unknown as ReturnType<typeof stripe.balanceTransactions.list>);
}

it('retries a paid payout until Stripe exposes its complete list for the connected account', async () => {
  const retrieve = vi
    .spyOn(stripe.payouts, 'retrieve')
    .mockResolvedValueOnce(payout('in_progress'))
    .mockResolvedValueOnce(payout('completed'));
  const list = transactions([
    { payment_intent: 'pi_direct' },
    { payment_intent: 'pi_direct' },
    { source_transfer: { source_transaction: { payment_intent: 'pi_transfer' } } },
  ]);
  expect(await reconcileStripePayout(stripe, input)).toMatchObject({
    ok: false,
    error: { code: 'CONFLICT' },
  });
  expect(list).not.toHaveBeenCalled();
  expect(await reconcileStripePayout(stripe, input)).toEqual({
    ok: true,
    value: { status: 'paid', paymentReferences: ['pi_direct', 'pi_transfer'] },
  });
  expect(retrieve).toHaveBeenCalledWith(input.payoutId, {}, scope);
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ payout: input.payoutId }), scope);
});

it.each([true, false])(
  'does not assign reservations to a non-itemized payout (automatic=%s)',
  async (automatic) => {
    vi.spyOn(stripe.payouts, 'retrieve').mockResolvedValue(payout('not_applicable', automatic));
    const list = transactions([{ payment_intent: 'pi_unrelated' }]);
    expect(await reconcileStripePayout(stripe, input)).toMatchObject({
      ok: true,
      value: { paymentReferences: [] },
    });
    expect(list).not.toHaveBeenCalled();
  },
);
