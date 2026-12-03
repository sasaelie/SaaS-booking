import type { AdminCommand } from '../core/validation/admin-command';
import type { administration } from './administration';
import type { JobRunnerPort } from '../core/ports/jobs.port';
import { scheduleConfirmedBookingEmail } from './booking-notifications';
export async function dispatchAdmin(
  services: ReturnType<typeof administration>,
  command: AdminCommand,
  runner: JobRunnerPort,
) {
  switch (command.action) {
    case 'close':
      return services.closure.execute(command);
    case 'pause':
      return services.pause.execute(command);
    case 'review-bank': {
      const result = await services.bank.reviewByAdmin(command);
      if (result.ok && command.decision === 'APPROVE')
        scheduleConfirmedBookingEmail(command.organizationId, command.bookingId, runner);
      return result;
    }
    case 'view-proof':
      return services.bank.viewProof(command);
    case 'cancel':
      return services.voucher.cancelByAdministrator(command);
    case 'external-benefit':
      return services.voucher.redeemForOnlineCourse(command);
    case 'privacy':
      return services.gdpr.handleAttendeePrivacyErasureRequest(command);
  }
}
