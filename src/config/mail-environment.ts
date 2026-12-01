import type { z } from 'zod';
interface MailConfiguration {
  readonly APP_ENVIRONMENT?: string;
  readonly RESEND_API_KEY?: string;
  readonly MAIL_FROM?: string;
  readonly MAIL_DELIVERY_MODE?: 'disabled' | 'test' | 'live';
  readonly JOBS_MODE?: 'disabled' | 'notifications' | 'all';
  readonly JOBS_CREATED_SINCE?: string;
}
export function validateMailConfiguration(env: MailConfiguration, context: z.RefinementCtx) {
  const issue = (field: keyof MailConfiguration, message: string) =>
    context.addIssue({ code: 'custom', path: [field], message });
  if (env.MAIL_DELIVERY_MODE === 'live' && env.APP_ENVIRONMENT !== 'production')
    issue('MAIL_DELIVERY_MODE', 'Live mail requires the production environment');
  if (
    env.MAIL_DELIVERY_MODE &&
    env.MAIL_DELIVERY_MODE !== 'disabled' &&
    (!env.RESEND_API_KEY || !env.MAIL_FROM)
  )
    issue('MAIL_FROM', 'Enabled mail requires its server credential and sender address');
  if (env.JOBS_MODE === 'all' && env.APP_ENVIRONMENT !== 'production')
    issue('JOBS_MODE', 'All operational jobs require production');
  if (
    env.JOBS_MODE === 'notifications' &&
    env.APP_ENVIRONMENT === 'staging' &&
    !env.JOBS_CREATED_SINCE
  )
    issue('JOBS_CREATED_SINCE', 'Staging notification jobs require an explicit start time');
  if (
    env.JOBS_MODE === 'notifications' &&
    (!env.MAIL_DELIVERY_MODE || env.MAIL_DELIVERY_MODE === 'disabled')
  )
    issue('JOBS_MODE', 'Notification jobs require explicitly enabled email delivery');
}
