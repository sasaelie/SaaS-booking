import { loadConnectAndInitialize } from '@stripe/connect-js/pure';
import { SETTINGS_UI as UI } from '../../../config/constants';
import { registerStripeLogout } from './stripe-logout';
import { portalRequest } from '../portal-request';

const scriptUrl = 'https://connect-js.stripe.com/v1.0/connect.js';
let scriptReady: Promise<void> | undefined;

// Load only after activation; let the owner retry if their browser blocks or interrupts the script.
function loadScript(): Promise<void> {
  if (typeof Reflect.get(window, 'StripeConnect')?.init === 'function') return Promise.resolve();
  scriptReady ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    const failed = () => {
      script.remove();
      scriptReady = undefined;
      reject(new Error(UI.DOSSIER_ERROR));
    };
    script.onload = () =>
      typeof Reflect.get(window, 'StripeConnect')?.init === 'function' ? resolve() : failed();
    script.onerror = failed;
    document.head.appendChild(script);
  });
  return scriptReady;
}

async function newSecret(organizationId: string): Promise<string> {
  const result = await portalRequest({ action: 'embedded-stripe-session', input: organizationId });
  if ('error' in result || !result.data?.clientSecret) throw new Error(UI.DOSSIER_ERROR);
  return result.data.clientSecret;
}

interface Options {
  readonly organizationId: string;
  readonly publishableKey: string;
  readonly signal: AbortSignal;
  readonly onExit: () => void;
  readonly onError: () => void;
  readonly onLoad: () => void;
}

export async function mountStripeForm(host: HTMLElement, options: Options) {
  await loadScript();
  if (options.signal.aborted) return;
  let secret: string | undefined = await newSecret(options.organizationId);
  if (options.signal.aborted) return;
  const instance = loadConnectAndInitialize({
    publishableKey: options.publishableKey,
    locale: 'fr',
    fetchClientSecret: async () => {
      if (options.signal.aborted) throw new Error(UI.DOSSIER_ERROR);
      const initial = secret;
      secret = undefined;
      return initial ?? newSecret(options.organizationId);
    },
  });
  registerStripeLogout(instance.logout);
  const form = instance.create('account-onboarding');
  form.setOnExit(options.onExit);
  form.setOnLoadError(options.onError);
  form.setOnLoaderStart(options.onLoad);
  host.replaceChildren(form);
  options.signal.addEventListener('abort', () => form.remove(), { once: true });
}
