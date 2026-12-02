'use client';
import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { MONITORING as M } from '../../../config/monitoring';
export function useMonitoringAlerts() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const router = useRouter();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      try {
        const response = await fetch('/api/plateforme/monitoring', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enabled: form.has('enabled'),
            email: String(form.get('email') ?? ''),
          }),
        });
        setMessage(response.ok ? M.SAVED : M.SAVE_ERROR);
        if (response.ok) router.refresh();
      } catch {
        setMessage(M.SAVE_ERROR);
      }
    });
  }
  return { pending, message, submit };
}
