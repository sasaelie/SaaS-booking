import type Stripe from 'stripe';
import type { EmbeddedAccountStatus } from '../../core/ports/connect-gateway.port';

type AccountState = Pick<
  Stripe.Account,
  'charges_enabled' | 'payouts_enabled' | 'details_submitted'
> & {
  requirements?: Pick<
    Stripe.Account.Requirements,
    'disabled_reason' | 'currently_due' | 'past_due'
  > | null;
};
export function embeddedAccountStatus(account: AccountState): EmbeddedAccountStatus {
  const ready = Boolean(
    account.charges_enabled && account.payouts_enabled && account.details_submitted,
  );
  const reason = account.requirements?.disabled_reason;
  if (reason?.startsWith('rejected.') || reason === 'listed' || reason === 'platform_paused')
    return { ready: false, status: 'restricted' };
  const needsInformation =
    !account.details_submitted ||
    Boolean(account.requirements?.currently_due?.length || account.requirements?.past_due?.length);
  if (needsInformation) return { ready, status: 'needs_information' };
  if (ready) return { ready, status: 'active' };
  const underReview =
    !reason || reason === 'requirements.pending_verification' || reason === 'under_review';
  return { ready, status: underReview ? 'in_review' : 'needs_information' };
}
