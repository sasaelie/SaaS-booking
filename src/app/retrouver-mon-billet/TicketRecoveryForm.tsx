'use client';
import { useState, type FormEvent } from 'react';
import { TICKET_RECOVERY as UI } from '../../config/ticket-recovery';
import {
  TicketRecoverySchema,
  TicketRecoveryResponseSchema,
} from '../../core/validation/ticket-recovery';
import { INPUT_LIMITS } from '../../config/constants';
export function TicketRecoveryForm({ organizationSlug }: { readonly organizationSlug?: string }) {
  const form = useRecoveryForm(organizationSlug);
  return (
    <form className="portal-form" onSubmit={form.submit} aria-busy={form.pending}>
      <label className="portal-field">
        Adresse e-mail de la réservation
        <input
          className="portal-input"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={INPUT_LIMITS.EMAIL_MAX}
        />
      </label>
      <button className="liquid-ice-button portal-button" disabled={form.pending}>
        {form.pending ? UI.PENDING : UI.SUBMIT}
      </button>
      {form.message ? <p role="status">{form.message}</p> : null}
    </form>
  );
}
function useRecoveryForm(organizationSlug?: string) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const parsed = TicketRecoverySchema.safeParse({
      email: new FormData(event.currentTarget).get('email'),
      organizationSlug,
    });
    if (!parsed.success) {
      setMessage(UI.INVALID);
      return;
    }
    setPending(true);
    try {
      const response = await fetch(UI.API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const body: unknown = await response.json();
      setMessage(
        response.ok && TicketRecoveryResponseSchema.safeParse(body).success
          ? UI.RESPONSE
          : UI.UNAVAILABLE,
      );
    } catch {
      setMessage(UI.UNAVAILABLE);
    } finally {
      setPending(false);
    }
  }
  return { pending, message, submit };
}
