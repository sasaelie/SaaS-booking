import { expect, it } from 'vitest';
import { contentSecurityPolicy } from '../../src/lib/content-security-policy';
it('allows the configured public calendar only on the organizer sharing page', () => {
  const origin = 'https://calendar.example';
  const policy = (path: string, target = origin) =>
    contentSecurityPolicy('nonce', path, 'https://app.example', false, target);
  expect(policy('/app/organization/partager')).toContain("frame-src 'self' " + origin);
  expect(policy('/plateforme')).toContain("frame-src 'self';");
  expect(policy('/app/organization/partager', 'javascript:alert(1)')).toContain(
    "frame-src 'self';",
  );
  expect(policy('/app/organization/partager', 'https://user:pass@calendar.example')).toContain(
    "frame-src 'self';",
  );
});
it('restricts the private website simulation to its own origin while leaving public embeds available', () => {
  for (const path of [
    '/embed/studiocreatif360/preview',
    '/embed/studiocreatif360/preview/activity',
  ])
    expect(contentSecurityPolicy('nonce', path, 'https://example.invalid', false)).toMatch(
      /frame-ancestors 'self'$/,
    );
});
it('allows only nonced scripts in production and refuses objects, injected handlers and untrusted framing', () => {
  const policy = contentSecurityPolicy(
    'example-random-nonce',
    '/plateforme',
    'https://example.invalid',
    false,
  );
  expect(policy).toContain("script-src 'self' 'nonce-example-random-nonce' 'strict-dynamic'");
  expect(policy).not.toContain('unsafe-eval');
  expect(policy).toContain("script-src-attr 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("base-uri 'none'");
});
it('keeps approved external HTTPS embedding without enabling HTTP framing in a hosted deployment', () => {
  const policy = contentSecurityPolicy('nonce', '/embed/studio', 'https://example.invalid', false);
  expect(policy).toContain("frame-ancestors 'self' https:");
  expect(policy).not.toContain('http://localhost');
  expect(contentSecurityPolicy('nonce', '/embed/studio', 'http://127.0.0.1:3000', true)).toContain(
    'http://127.0.0.1:*',
  );
});
it('limits Stripe Connect framing to organizer settings', () => {
  for (const [path, enabled] of [
    ['/app/organization/reglages', true],
    ['/app/organization/reglages/', true],
    ['/org/reglages', false],
    ['/embed/reglages', false],
    ['/app/organization/activites', false],
  ] as const) {
    const policy = contentSecurityPolicy('nonce', path, 'https://app.example', false);
    expect(
      policy.includes("frame-src 'self' https://connect-js.stripe.com https://js.stripe.com"),
    ).toBe(enabled);
    expect(policy).toContain("'strict-dynamic'");
  }
});
