'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { SETTINGS_UI as UI } from '../../../config/constants';
import { portalRequest } from '../portal-request';
import { mountStripeForm } from './stripe-form';

const paymentStatus = z.enum(['active', 'in_review', 'needs_information', 'restricted']);
type Status = z.infer<typeof paymentStatus> | 'new' | 'pending' | 'error' | 'verifying';
interface Props {
  readonly organizationId: string;
  readonly publishableKey: string;
  readonly started: boolean;
  readonly ready: boolean;
}
const statusMessages: Record<Status, string> = {
  new: '',
  pending: UI.NEW_DOSSIER,
  active: UI.ACTIVE_BADGE,
  in_review: UI.REVIEW_BADGE,
  restricted: UI.RESTRICTED_BADGE,
  needs_information: UI.INCOMPLETE_BADGE,
  error: UI.VERIFY_ERROR,
  verifying: UI.VERIFYING,
};
function actionLabel(status: Status) {
  if (status === 'active' || status === 'in_review') return UI.REVIEW_INFO;
  if (status === 'new') return UI.ACTIVATE;
  return UI.RESUME;
}
export function EmbeddedPaymentSettings({ organizationId, publishableKey, ready, started }: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>(ready ? 'active' : started ? 'pending' : 'new');
  const router = useRouter();
  const close = useCallback(async () => {
    setOpen(false);
    setStatus('verifying');
    try {
      const result = await portalRequest({
        action: 'refresh-embedded-stripe',
        input: organizationId,
      });
      setStatus(paymentStatus.safeParse(result.data?.status).data ?? 'error');
      router.refresh();
    } catch {
      setStatus('error');
    }
  }, [organizationId, router]);
  if (open)
    return (
      <StripeForm organizationId={organizationId} publishableKey={publishableKey} close={close} />
    );
  return (
    <div className="portal-form portal-form-compact">
      {statusMessages[status] && (
        <p className="portal-notice" role="status">
          {statusMessages[status]}
        </p>
      )}
      <button
        className="liquid-ice-button portal-button portal-action-button"
        type="button"
        disabled={status === 'verifying'}
        onClick={() => setOpen(true)}
      >
        {actionLabel(status)}
      </button>
    </div>
  );
}

interface FormProps extends Pick<Props, 'organizationId' | 'publishableKey'> {
  readonly close: () => void;
}
function useStripeForm({ organizationId, publishableKey, close }: FormProps) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'visible' | 'error'>('loading');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!host.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const onError = () => {
      if (!signal.aborted) {
        setState('error');
        controller.abort();
      }
    };
    setState('loading');
    void mountStripeForm(host.current, {
      signal,
      organizationId,
      publishableKey,
      onExit: () => {
        if (!signal.aborted) close();
      },
      onLoad: () => {
        if (!signal.aborted) setState('visible');
      },
      onError,
    }).catch(onError);
    return () => controller.abort();
  }, [organizationId, publishableKey, close, attempt]);
  return { host, state, retry: () => retry((value) => value + 1) };
}
function StripeForm(props: FormProps) {
  const { host, state, retry } = useStripeForm(props);
  return (
    <div aria-label={UI.DOSSIER_OPEN} role="region">
      {state === 'loading' && <p role="status">{UI.DOSSIER_LOADING}</p>}
      {state === 'error' && <p role="alert">{UI.DOSSIER_ERROR}</p>}
      <div ref={host} />
      {state === 'error' && (
        <button className="portal-button" type="button" onClick={retry}>
          {UI.RETRY}
        </button>
      )}
      <button className="portal-button portal-button-quiet" type="button" onClick={props.close}>
        {UI.FINISH_LATER}
      </button>
    </div>
  );
}
