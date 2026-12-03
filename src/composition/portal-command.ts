import { dispatchCommercial } from './dispatch-commercial';
import type { Result } from '../lib/result';
import type { PortalServices } from './portal';
import type { PortalCommand } from '../core/validation/portal-command';
export function dispatchPortal(
  services: PortalServices,
  command: PortalCommand,
): Promise<Result<unknown>> {
  switch (command.action) {
    case 'record-offline-payment':
    case 'record-bank-refund':
    case 'platform-cost':
    case 'redeem-online-voucher':
    case 'liberty-selection':
    case 'manual-voucher':
      return dispatchCommercial(services, command);
    case 'appearance':
      return services.organizations.appearance(command.input);
    case 'embedded-stripe-session':
    case 'refresh-embedded-stripe':
    case 'connect-stripe':
    case 'platform-stripe':
      return dispatchConnect(services, command);
    case 'publish-test-booking':
    case 'update-activity':
    case 'publish-activity':
    case 'add-session':
      return dispatchManagement(services, command);
    case 'create-organization':
      return services.organizations.create(command.input);
    case 'create-activity':
      return services.activities.create(command.input);
    case 'archive-activity':
      return services.activities.archive(command.input);
    case 'settings':
      return services.organizations.settings(command.input);
    case 'grant-access':
      return services.platform.grant(command.input);
    case 'suspend':
      return services.platform.suspend(command.input);
    case 'subscription':
      return services.subscription.execute(command.input);
  }
}

function dispatchManagement(
  services: PortalServices,
  command: Extract<
    PortalCommand,
    { action: 'publish-test-booking' | 'update-activity' | 'publish-activity' | 'add-session' }
  >,
) {
  switch (command.action) {
    case 'publish-test-booking':
      return services.publication.publish(command.input);
    case 'update-activity':
      return services.management.update(command.input);
    case 'publish-activity':
      return services.management.publish(command.input);
    case 'add-session':
      return services.management.addSession(command.input);
  }
}

function dispatchConnect(
  services: PortalServices,
  command: Extract<
    PortalCommand,
    {
      action:
        | 'embedded-stripe-session'
        | 'refresh-embedded-stripe'
        | 'connect-stripe'
        | 'platform-stripe';
    }
  >,
) {
  switch (command.action) {
    case 'embedded-stripe-session':
      return services.connect.embeddedSession(command.input);
    case 'refresh-embedded-stripe':
      return services.connect.refreshEmbedded(command.input);
    case 'connect-stripe':
      return services.connect.authorize(command.input);
    case 'platform-stripe':
      return services.connect.platform(command.input);
  }
}
