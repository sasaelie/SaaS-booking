export const AVAILABILITY = {
  ORIGIN: 'https://mtvc.be',
  TIMEOUT_MS: 15_000,
  RETRY_DELAY_MS: 2_000,
  ATTEMPTS: 2,
  MAX_BYTES: 1_048_576,
  CHECKS: [
    { path: '/', contentType: 'text/html', marker: 'marketing-root' },
    { path: '/connexion', contentType: 'text/html', marker: 'name="password"' },
    { path: '/widget.js?v=4', contentType: 'javascript', marker: 'booking-widget:ready' },
  ],
} as const;
