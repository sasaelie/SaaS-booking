import { expect, it, vi } from 'vitest';
import { DrizzleBankRepository } from '../../src/adapters/db/drizzle-bank.repository';
import { BankTransferWorkflowUseCase } from '../../src/core/use-cases/bank-transfer-workflow.use-case';
import { signSelfCancelToken, selfServiceExpiry } from '../../src/core/domain/self-service-token';
import { FILE_SIGNATURES } from '../../src/config/constants';
import type { ProofImagePort } from '../../src/core/ports/bank.port';
import { ok } from '../../src/lib/result';
import { failure } from '../../src/lib/errors';
import { required } from '../../src/adapters/db/transaction';
import { db, pool } from './database';
import { fixture, rawInput, reserve } from './fixtures';
const secret = 'isolated-proof-admission-test-secret-only';
async function workflowProbe(organizationId: string, bookingId: string) {
  const sanitize = vi.fn<ProofImagePort['sanitize']>(async () =>
    ok(new Uint8Array(FILE_SIGNATURES.PNG)),
  );
  const upload = vi.fn(async () => ok({ storageKey: 'unused' }));
  const token = required(
    await signSelfCancelToken(
      {
        organizationId,
        bookingId,
        version: 0,
        expUnixSeconds: selfServiceExpiry(new Date(), new Date()),
      },
      secret,
    ),
  );
  const workflow = new BankTransferWorkflowUseCase({
    secret,
    bankRepo: new DrizzleBankRepository(db),
    imagePort: { sanitize },
    storagePort: {
      uploadPrivateProof: upload,
      deleteProofImmediately: async () => ok({ deleted: true as const }),
      getTemporaryAdminViewUrl: async () => ok({ presignedUrl: 'https://unused.example' }),
    },
    authorization: {
      authorizeOrganizationAdmin: async () => failure('UNAUTHORIZED', 'Test', 'admin'),
    },
  });
  return { workflow, token, sanitize, upload };
}
it.each(['confirmed', 'expired-bank-lock'] as const)(
  'denies a %s booking before any image decoding or file upload',
  async (state) => {
    const context = await fixture(state === 'confirmed' ? 'NONE' : 'BANK_TRANSFER');
    const booking = required(await reserve(rawInput(context)));
    if (state === 'expired-bank-lock')
      await pool.query("UPDATE bookings SET locked_until=now()-interval '1 minute' WHERE id=$1", [
        booking.bookingId,
      ]);
    const probe = await workflowProbe(context.organizationId, booking.bookingId);
    const result = await probe.workflow.submitProof({
      token: probe.token,
      fileBytes: new Uint8Array(FILE_SIGNATURES.PNG),
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
    expect(probe.sanitize).not.toHaveBeenCalled();
    expect(probe.upload).not.toHaveBeenCalled();
  },
);
it('does not create cleanup jobs for invalid images on an otherwise eligible booking', async () => {
  const context = await fixture('BANK_TRANSFER');
  const booking = required(await reserve(rawInput(context)));
  const probe = await workflowProbe(context.organizationId, booking.bookingId);
  probe.sanitize.mockResolvedValue(failure('INVALID_PROOF_FILE', 'Test', 'image'));
  const result = await probe.workflow.submitProof({
    token: probe.token,
    fileBytes: new Uint8Array(FILE_SIGNATURES.PNG),
  });
  expect(result.ok).toBe(false);
  expect(probe.upload).not.toHaveBeenCalled();
  const jobs = await pool.query(
    "SELECT count(*)::int AS count FROM outbox_jobs WHERE organization_id=$1 AND type='PURGE'",
    [context.organizationId],
  );
  expect(jobs.rows[0].count).toBe(0);
});
