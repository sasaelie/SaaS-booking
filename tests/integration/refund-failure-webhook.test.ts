import { expect, it } from 'vitest';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { db } from './database';
import {
  bookings,
  financialEntries,
  financialPayments,
  outboxJobs,
} from '../../src/adapters/db/schema';
import { required } from '../../src/adapters/db/transaction';
import { REFUND_EVENTS as R } from '../../src/config/refunds';
import {
  refundFailureFixture as scenario,
  refundFailureEvent as event,
} from './refund-failure-fixtures';
it('reopens a refund that fails after initial success without losing the financial audit trail', async () => {
  const input = await scenario(),
    message = event(input.refundId, input.reference);
  try {
    required(await input.handler.handle(message.body, message.signature));
    expect((await db.select().from(bookings))[0]?.refundStatus).toBe('PENDING');
    expect((await db.select().from(financialPayments))[0]?.refundedCents).toBe(0);
    const entries = (await db.select().from(financialEntries)).filter((e) => e.kind === 'REFUND');
    expect(entries).toHaveLength(2);
    expect(entries.reduce((sum, e) => sum + e.amountCents, 0)).toBe(0);
    const [job] = await db.select().from(outboxJobs).where(eq(outboxJobs.type, 'REFUND'));
    expect(job).toMatchObject({
      completedAt: null,
      lastError: 'PAYMENT_PROVIDER_ERROR',
      payload: expect.objectContaining({ refundId: input.refundId, refundStatus: 'FAILED' }),
    });
  } finally {
    input.retrieve.mockRestore();
  }
});
it('deduplicates failed-refund reversals across repeated signed notifications', async () => {
  const input = await scenario(),
    message = event(input.refundId, input.reference);
  try {
    required(await input.handler.handle(message.body, message.signature));
    required(await input.handler.handle(message.body, message.signature));
    const entries = await db.select().from(financialEntries);
    expect(
      entries.filter((e) => e.sourceKey === `${R.REVERSAL_PREFIX}${input.refundId}`),
    ).toHaveLength(1);
    expect((await db.select().from(financialPayments))[0]?.refundedCents).toBe(0);
  } finally {
    input.retrieve.mockRestore();
  }
});
it('uses the current provider state instead of applying an obsolete failed-refund event', async () => {
  const input = await scenario(),
    message = event(input.refundId, input.reference);
  input.retrieve.mockResolvedValue({
    id: input.refundId,
    payment_intent: input.reference,
    amount: 3000,
    currency: 'eur',
    status: 'succeeded',
  } as Stripe.Response<Stripe.Refund>);
  try {
    required(await input.handler.handle(message.body, message.signature));
    expect(input.retrieve).toHaveBeenCalled();
    expect((await db.select().from(bookings))[0]?.refundStatus).toBe('REFUNDED');
    expect((await db.select().from(financialPayments))[0]?.refundedCents).toBe(3000);
  } finally {
    input.retrieve.mockRestore();
  }
});
it('refuses another connected account and does not change the original refund', async () => {
  const input = await scenario(),
    message = event(input.refundId, input.reference, 'acct_other');
  try {
    expect((await input.handler.handle(message.body, message.signature)).ok).toBe(false);
    expect((await db.select().from(bookings))[0]?.refundStatus).toBe('REFUNDED');
    expect((await db.select().from(financialPayments))[0]?.refundedCents).toBe(3000);
  } finally {
    input.retrieve.mockRestore();
  }
});
it('refuses a provider response that does not match the signed refund identity', async () => {
  const input = await scenario(),
    message = event(input.refundId, input.reference);
  input.retrieve.mockResolvedValue({
    id: input.refundId,
    payment_intent: 'pi_other',
    amount: 3000,
    currency: 'eur',
    status: 'failed',
  } as Stripe.Response<Stripe.Refund>);
  try {
    expect((await input.handler.handle(message.body, message.signature)).ok).toBe(false);
    expect((await db.select().from(bookings))[0]?.refundStatus).toBe('REFUNDED');
  } finally {
    input.retrieve.mockRestore();
  }
});
