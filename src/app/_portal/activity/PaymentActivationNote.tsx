import { ACTIVITY_UI } from '../../../config/constants';
export function PaymentActivationNote({ organizationId }: { readonly organizationId: string }) {
  return (
    <p className="portal-notice">
      {ACTIVITY_UI.PAYMENT_PREPARATION}{' '}
      <a href={`/app/${organizationId}/reglages#paiements`}>
        {ACTIVITY_UI.PAYMENT_SETTINGS}
      </a>
    </p>
  );
}
