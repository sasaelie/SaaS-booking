import type { OrganizationSummary } from '../../core/ports/portal-models';
import { SETTINGS_UI as UI, PORTAL, MEMBER_ROLES } from '../../config/constants';
import { COMMERCIAL, PLAN_UI } from '../../config/commercial';
import { effectivePlan } from '../../core/domain/commercial';
import { embeddedStripePublishableKey } from '../../config/embedded-stripe';
import { PortalForm } from './PortalForm';
import { STAGING, paymentsEnabled } from '../../config/staging';
import { EmbeddedPaymentSettings } from './payments/EmbeddedPaymentSettings';

type Props = { readonly organization: OrganizationSummary; readonly operator: boolean };
export function ConnectSettings({ organization, operator }: Props) {
  const owner = organization.role === MEMBER_ROLES.OWNER;
  return (
    <section className="portal-panel">
      <h2>{UI.STRIPE}</h2>
      {!paymentsEnabled() ? (
        <p className="portal-notice">{STAGING.PAYMENT_NOTE}</p>
      ) : (
        <>
          <PaymentOptions organization={organization} owner={owner} />
          {operator &&
          owner &&
          !organization.merchantAccountId &&
          !organization.usesPlatformPayments ? (
            <OwnAccountSettings organizationId={organization.id} />
          ) : null}
        </>
      )}
    </section>
  );
}

function PaymentOptions({
  organization: org,
  owner,
}: {
  organization: OrganizationSummary;
  owner: boolean;
}) {
  if (org.usesPlatformPayments || (org.merchantAccountId && !org.embeddedPayments)) {
    return <ExistingConnection organization={org} owner={owner} />;
  }
  if (!owner)
    return <p className="portal-muted">{org.stripeReady ? UI.ACTIVE_BADGE : UI.OWNER_ONLY}</p>;
  const key = embeddedStripePublishableKey();
  if (!key) return <p className="portal-notice">{UI.UNAVAILABLE}</p>;
  const liberty = effectivePlan(org.access, new Date()) === COMMERCIAL.LIBERTE;
  return (
    <>
      {!org.embeddedPayments && <p className="portal-muted">{UI.ACTIVATION_HINT}</p>}
      <p className="portal-muted">
        {liberty
          ? [PLAN_UI.LIBERTE + ' ·', PLAN_UI.COMMISSION, PLAN_UI.EMBEDDED_FEES].join(' ')
          : PLAN_UI.FEES}
      </p>
      <EmbeddedPaymentSettings
        key={org.id}
        organizationId={org.id}
        publishableKey={key}
        started={org.embeddedPayments}
        ready={org.stripeReady}
      />
    </>
  );
}

function ExistingConnection({
  organization: org,
  owner,
}: {
  organization: OrganizationSummary;
  owner: boolean;
}) {
  return (
    <>
      <p className={org.stripeReady ? 'portal-badge' : 'portal-notice'}>
        {org.stripeReady ? UI.STRIPE_CONNECTED : UI.STRIPE_PENDING}
      </p>
      {owner &&
      !org.stripeReady &&
      !org.usesPlatformPayments &&
      process.env['STRIPE_CONNECT_CLIENT_ID'] ? (
        <PortalForm
          action="connect-stripe"
          organizationId={org.id}
          submitLabel={UI.STRIPE_CONNECT}
          compact
        />
      ) : null}
    </>
  );
}

function OwnAccountSettings({ organizationId }: { readonly organizationId: string }) {
  return (
    <details className="portal-details">
      <summary>{UI.PLATFORM_PAYMENTS}</summary>
      <div>
        <p className="portal-muted">{UI.PLATFORM_PAYMENTS_NOTE}</p>
        <PortalForm
          action="platform-stripe"
          organizationId={organizationId}
          submitLabel={UI.PLATFORM_PAYMENTS}
          compact
        >
          <label className="portal-check">
            <input type="checkbox" required />
            {PORTAL.CONFIRM_MANAGEMENT}
          </label>
        </PortalForm>
      </div>
    </details>
  );
}
