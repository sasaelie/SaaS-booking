import { REFUND_UI } from '../../config/refunds';
import { StatusBadge } from './StatusBadge';
export function BookingRefundStatus({ status }: { readonly status: string | null }) {
  const found = Object.entries(REFUND_UI.STATES).find(([key]) => key === status)?.[1];
  return found ? (
    <>
      <dt>{REFUND_UI.LABEL}</dt>
      <dd>
        <StatusBadge status={found} />
      </dd>
    </>
  ) : null;
}
