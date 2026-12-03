import { expect, it, vi } from 'vitest';
import {
  CONNECT_DESTINATION_QA as QA,
  closeDestinationArguments,
  closeDestinationEnvironment,
  validateConnectDestination,
} from '../../scripts/stripe-test/connect-destination-guards';
import { closeConnectDestination } from '../../scripts/stripe-test/connect-destination-runtime';

const id = 'ed_mtvcConnectFixture';
const environment = {
  VERCEL_ENV: 'preview',
  APP_ENVIRONMENT: 'staging',
  PAYMENTS_ENABLED: 'false',
  STRIPE_TEST_ENABLED: 'true',
  PUBLIC_TEST_MODE: 'false',
  STRIPE_SECRET_KEY: 'rk_test_private_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
};
function destination() {
  const name = 'mtvc-connect-qa-20261202-fixture';
  return {
    id,
    object: 'v2.core.event_destination',
    livemode: false,
    name,
    metadata: { ...QA.METADATA, qa_run: name },
    status: 'enabled',
    type: 'webhook_endpoint',
    event_payload: 'snapshot',
    events_from: ['@accounts'],
    webhook_endpoint: {
      url: 'https://saas-booking-qa-elis-projects-ddf0bd9d.vercel.app/api/webhooks/stripe-connect?qa=1',
    },
  };
}
function client(initial = destination()) {
  let state = initial;
  return {
    retrieveAccount: vi.fn(async (): Promise<{ id: string }> => ({ id: QA.ACCOUNT_ID })),
    retrieveDestination: vi.fn(async (_id: string) => state),
    disableDestination: vi.fn(async (_id: string) => {
      state = { ...state, status: 'disabled' };
      return state;
    }),
  };
}
it('requires exactly one explicit destination ID', () => {
  expect(closeDestinationArguments([id])).toBe(id);
  for (const args of [[], [id, id], ['*'], ['https://mtvc.be'], ['acct_wrong']])
    expect(() => closeDestinationArguments(args)).toThrow();
});
it.each([
  { VERCEL_ENV: undefined },
  { VERCEL_ENV: 'production' },
  { VERCEL_ENV: 'development' },
  { APP_ENVIRONMENT: 'production' },
  { PAYMENTS_ENABLED: 'true' },
  { STRIPE_TEST_ENABLED: 'false' },
  { PUBLIC_TEST_MODE: 'true' },
  { STRIPE_SECRET_KEY: 'sk_live_forbidden_fixture' },
  { STRIPE_SECRET_KEY: undefined },
  { STRIPE_WEBHOOK_SECRET: undefined },
])('rejects unsafe runtime configuration before any Stripe call: %j', (override) => {
  expect(() => closeDestinationEnvironment({ ...environment, ...override })).toThrow();
});
it('accepts only a private Preview with a TEST credential', () => {
  expect(closeDestinationEnvironment(environment)).toBe(environment.STRIPE_SECRET_KEY);
});
it.each([
  { id: 'ed_another' },
  { object: 'webhook_endpoint' },
  { livemode: true },
  { name: 'regular-connect' },
  { metadata: {} },
  { metadata: { ...QA.METADATA, qa_run: 'mtvc-connect-qa-different' } },
  { status: 'unknown' },
  { type: 'amazon_eventbridge' },
  { events_from: ['@self'] },
  { events_from: ['@accounts', '@self'] },
  { event_payload: 'thin' },
  { webhook_endpoint: {} },
])('rejects a destination outside the explicit QA scope: %j', (override) => {
  expect(() => validateConnectDestination({ ...destination(), ...override }, id)).toThrow();
});
it.each([
  'https://external.example/api/webhooks/stripe-connect',
  'https://mtvc.be.attacker.example/api/webhooks/stripe-connect',
  'https://unrelated-qa.vercel.app/api/webhooks/stripe-connect',
  'http://mtvc.be/api/webhooks/stripe-connect',
  'https://mtvc.be:444/api/webhooks/stripe-connect',
  'https://mtvc.be/api/webhooks/billing',
  'https://mtvc.be/api/webhooks/stripe-connect#fragment',
])('rejects an untrusted webhook target', (url) => {
  expect(() =>
    validateConnectDestination({ ...destination(), webhook_endpoint: { url } }, id),
  ).toThrow();
});
it('limits the historical exception to its exact ID while preserving TEST, source and URL checks', () => {
  const fixture = {
    ...destination(),
    id: QA.EXISTING_FIXTURE_ID,
    name: '',
    metadata: {},
    status: 'disabled',
    events_from: ['@self'],
  };
  expect(validateConnectDestination(fixture, fixture.id).id).toBe(fixture.id);
  for (const override of [
    { livemode: true },
    { events_from: ['@accounts'] },
    { webhook_endpoint: {} },
    { status: 'enabled' },
  ])
    expect(() => validateConnectDestination({ ...fixture, ...override }, fixture.id)).toThrow();
});
it('disables one destination only and verifies it by reading it again', async () => {
  const stripe = client();
  expect(await closeConnectDestination(stripe, id)).toEqual({
    destinationId: id,
    disabled: true,
    changed: true,
  });
  expect(stripe.retrieveAccount).toHaveBeenCalledOnce();
  expect(stripe.disableDestination).toHaveBeenCalledExactlyOnceWith(id);
  expect(stripe.retrieveDestination).toHaveBeenCalledTimes(2);
  expect(stripe.retrieveDestination.mock.calls.every((args) => args[0] === id)).toBe(true);
});
it('does not mutate an already disabled destination', async () => {
  const stripe = client({ ...destination(), status: 'disabled' });
  expect((await closeConnectDestination(stripe, id)).changed).toBe(false);
  expect(stripe.disableDestination).not.toHaveBeenCalled();
});
it('refuses another Stripe account before reading any destination', async () => {
  const stripe = client();
  stripe.retrieveAccount.mockResolvedValue({ id: 'acct_unrelated' });
  await expect(closeConnectDestination(stripe, id)).rejects.toThrow();
  expect(stripe.retrieveDestination).not.toHaveBeenCalled();
  expect(stripe.disableDestination).not.toHaveBeenCalled();
});
it('does not mutate an unsafe destination', async () => {
  const stripe = client({ ...destination(), livemode: true });
  await expect(closeConnectDestination(stripe, id)).rejects.toThrow();
  expect(stripe.disableDestination).not.toHaveBeenCalled();
});
it('fails verification if the provider still returns an enabled destination', async () => {
  const stripe = client();
  stripe.retrieveDestination.mockResolvedValue(destination());
  await expect(closeConnectDestination(stripe, id)).rejects.toThrow();
  expect(stripe.disableDestination).toHaveBeenCalledOnce();
});
it('only reads the historical disabled self-account fixture', async () => {
  const stripe = client({
    ...destination(),
    id: QA.EXISTING_FIXTURE_ID,
    events_from: ['@self'],
    status: 'disabled',
    name: '',
  });
  expect((await closeConnectDestination(stripe, QA.EXISTING_FIXTURE_ID)).changed).toBe(false);
  expect(stripe.disableDestination).not.toHaveBeenCalled();
});
it('refuses to mutate the historical fixture if it unexpectedly becomes enabled', async () => {
  const stripe = client({ ...destination(), id: QA.EXISTING_FIXTURE_ID, events_from: ['@self'] });
  await expect(closeConnectDestination(stripe, QA.EXISTING_FIXTURE_ID)).rejects.toThrow();
  expect(stripe.disableDestination).not.toHaveBeenCalled();
});
