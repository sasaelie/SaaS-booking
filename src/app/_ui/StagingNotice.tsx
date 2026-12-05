import { STAGING, stripeTestEnabled } from '../../config/staging';
import { PUBLIC_TEST, publicTestEnabled } from '../../config/public-test';
import { StagingNoticeMessage } from './StagingNoticeMessage';

export function StagingNotice() {
  if (process.env['APP_ENVIRONMENT'] !== STAGING.MODE) return null;
  const message = publicTestEnabled()
    ? PUBLIC_TEST.NOTICE
    : stripeTestEnabled()
      ? STAGING.STRIPE_NOTICE
      : STAGING.NOTICE;
  return <StagingNoticeMessage message={message} />;
}
