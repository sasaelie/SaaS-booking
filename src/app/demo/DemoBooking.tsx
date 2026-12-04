'use client';
import { useEffect, useRef } from 'react';
import { DISCOVERY_DEMO as DEMO } from '../../config/discovery-demo';
import { EMBED_HEALTH } from '../../config/embed-health';

export function DemoBooking({ origin }: { readonly origin: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = host.current;
    const fallback = container?.querySelector('a');
    if (!container || !fallback) return;
    const script = document.createElement('script');
    script.src = DEMO.WIDGET;
    script.dataset['organization'] = DEMO.SLUG;
    script.dataset['mode'] = 'inline';
    container.append(script);
    return () => {
      container.replaceChildren(fallback);
      fallback.removeAttribute('style');
      fallback.hidden = false;
    };
  }, [origin]);
  return (
    <div ref={host}>
      <a
        className="marketing-text-link"
        href={`${origin}/${DEMO.SLUG}`}
        data-booking-fallback=""
        target="_blank"
        rel="noopener noreferrer"
      >
        {EMBED_HEALTH.OPEN}
      </a>
    </div>
  );
}
