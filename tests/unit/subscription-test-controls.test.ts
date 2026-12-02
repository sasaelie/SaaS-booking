import { afterEach, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrganizationSummary } from '../../src/core/ports/portal-models';
import { PlanCheckout } from '../../src/app/_portal/PlanCheckout';
import { SubscriptionActions } from '../../src/app/_portal/SubscriptionActions';
interface FormProps {
  readonly disabled?: boolean;
  readonly submitDisabled?: boolean;
  readonly children?: ReactNode;
}
vi.mock('../../src/app/_portal/PortalForm', () => ({
  PortalForm: (props: FormProps) =>
    createElement(
      'form',
      {
        'data-disabled': String(Boolean(props.disabled || props.submitDisabled)),
      },
      props.children,
    ),
}));
vi.mock('../../src/app/_portal/PlanCheckoutPreview', () => ({
  PlanCheckoutPreview: () => createElement('section', { 'data-preview': 'true' }),
}));
const organization: OrganizationSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'TEST',
  slug: 'test',
  kind: 'OTHER',
  timezone: 'Europe/Brussels',
  role: 'OWNER',
  bankIban: null,
  bankAccountName: null,
  merchantAccountId: null,
  stripeReady: false,
  usesPlatformPayments: false,
  embeddedPayments: false,
  primaryTextColor: 'inherit',
  autoDeleteBankProof: true,
  organizerHue: null,
  participantHue: null,
  storyTextTone: 'WHITE',
  theme: 'GLASS',
  hasLogo: false,
  hasBackground: false,
  access: {
    organizationId: '00000000-0000-4000-8000-000000000001',
    complimentary: false,
    suspendedAt: null,
    status: 'INACTIVE',
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  },
};
function mode(test = true, credential = 'rk_test_fixture') {
  vi.stubEnv('APP_ENVIRONMENT', 'staging');
  vi.stubEnv('PAYMENTS_ENABLED', 'false');
  vi.stubEnv('STRIPE_TEST_ENABLED', String(test));
  vi.stubEnv('STRIPE_SECRET_KEY', credential);
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_fixture');
  vi.stubEnv('PUBLIC_TEST_MODE', 'false');
}
function active(cancelAtPeriodEnd = false): OrganizationSummary {
  return {
    ...organization,
    access: {
      ...organization.access,
      status: 'ACTIVE',
      stripeCustomerId: 'cus_fixture',
      currentPeriodEnd: new Date(Date.now() + 86400000),
      cancelAtPeriodEnd,
    },
  };
}
afterEach(() => vi.unstubAllEnvs());
it('opens real provider TEST checkout while real payments remain disabled', () => {
  mode();
  const html = renderToStaticMarkup(createElement(PlanCheckout, { organization }));
  expect(html).toContain('value="checkout"');
  expect(html).not.toContain('data-preview="true"');
});
it('allows TEST cancellation and billing portal for an active owner', () => {
  mode();
  const html = renderToStaticMarkup(createElement(SubscriptionActions, { organization: active() }));
  expect(html).toContain('value="cancel"');
  expect(html).toContain('value="billingPortal"');
  expect(html).not.toContain('data-disabled="true"');
});
it('allows TEST reactivation without forcing the real-payments flag on', () => {
  mode();
  const html = renderToStaticMarkup(
    createElement(SubscriptionActions, { organization: active(true) }),
  );
  expect(html).toContain('value="reactivate"');
  expect(html).not.toContain('data-disabled="true"');
});
it('retains the simulation in ordinary staging and refuses a live credential in provider TEST', () => {
  for (const [test, credential] of [
    [false, 'rk_test_fixture'],
    [true, 'rk_live_fixture'],
  ] as const) {
    mode(test, credential);
    expect(renderToStaticMarkup(createElement(PlanCheckout, { organization }))).toContain(
      'data-preview="true"',
    );
  }
});
it('keeps already offered access from initiating a paid subscription', () => {
  mode();
  const offered = { ...organization, access: { ...organization.access, complimentary: true } };
  expect(
    renderToStaticMarkup(createElement(PlanCheckout, { organization: offered })),
  ).not.toContain('<form');
});
