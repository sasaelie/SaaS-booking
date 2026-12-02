let logout: (() => Promise<void>) | undefined;

export function registerStripeLogout(callback: () => Promise<void>) {
  logout = callback;
}
export async function logoutStripeIfOpen() {
  const close = logout;
  logout = undefined;
  await close?.().catch(() => undefined);
}
