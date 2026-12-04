import { expect, it } from 'vitest';
import { discoveryDemoOrigin } from '../../src/config/discovery-demo';
import { contentSecurityPolicy } from '../../src/lib/content-security-policy';
import { publicTestCatalogSlug } from '../../src/config/public-test';
import { OrganizationSlugSchema } from '../../src/core/validation/portal-organization';
const settings = {
  APP_ENVIRONMENT: 'staging',
  PAYMENTS_ENABLED: 'false',
  PUBLIC_BOOKING_URL: 'https://calendar.example.test',
  NEXT_PUBLIC_APP_URL: 'https://mtvc.be',
};
it('only opens the demo on staging with a separate HTTPS booking site and real payments disabled', () => {
  expect(discoveryDemoOrigin(settings)).toBe(settings.PUBLIC_BOOKING_URL);
  for (const change of [
    { APP_ENVIRONMENT: 'production' },
    { PAYMENTS_ENABLED: 'true' },
    { PUBLIC_TEST_MODE: 'true' },
    { PUBLIC_BOOKING_URL: 'https://mtvc.be/' },
    { PUBLIC_BOOKING_URL: '' },
    { PUBLIC_BOOKING_URL: 'https://unknown.example/path' },
  ]) {
    expect(discoveryDemoOrigin({ ...settings, ...change })).toBeNull();
  }
});
it('reserves the demo route and tenant while keeping the fictional catalog available for booking', () => {
  expect(OrganizationSlugSchema.safeParse('demo').success).toBe(false);
  expect(OrganizationSlugSchema.safeParse('ateliers-mtvc-demo').success).toBe(false);
  expect(publicTestCatalogSlug('/demo')).toBeNull();
  expect(publicTestCatalogSlug('/ateliers-mtvc-demo')).toBe('ateliers-mtvc-demo');
});
it('permits the booking frame on the demo page only as configured', () => {
  const policy = (path: string) =>
    contentSecurityPolicy(
      'nonce',
      path,
      settings.NEXT_PUBLIC_APP_URL,
      false,
      settings.PUBLIC_BOOKING_URL,
    );
  expect(policy('/demo')).toContain(`frame-src 'self' ${settings.PUBLIC_BOOKING_URL};`);
  expect(policy('/connexion')).toContain("frame-src 'self';");
});
