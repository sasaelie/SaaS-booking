import { expect, it } from 'vitest';
import { embeddedAccountStatus } from '../../src/adapters/payments/connect-status';
const ready = { charges_enabled: true, payouts_enabled: true, details_submitted: true };
it('can keep a working account active while requesting a new verification document', () => {
  expect(
    embeddedAccountStatus({
      ...ready,
      requirements: {
        disabled_reason: null,
        currently_due: ['individual.verification.document'],
        past_due: [],
      },
    }),
  ).toEqual({ ready: true, status: 'needs_information' });
});
it('distinguishes review, missing verification and restrictions', () => {
  expect(
    embeddedAccountStatus({
      ...ready,
      payouts_enabled: false,
      requirements: {
        currently_due: [],
        past_due: [],
        disabled_reason: 'requirements.pending_verification',
      },
    }),
  ).toEqual({ ready: false, status: 'in_review' });
  expect(embeddedAccountStatus({ ...ready, details_submitted: false })).toEqual({
    ready: false,
    status: 'needs_information',
  });
  expect(
    embeddedAccountStatus({
      ...ready,
      payouts_enabled: false,
      requirements: {
        currently_due: [],
        past_due: [],
        disabled_reason: 'rejected.terms_of_service',
      },
    }),
  ).toEqual({ ready: false, status: 'restricted' });
});
