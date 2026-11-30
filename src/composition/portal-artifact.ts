import 'server-only';
import { runtime } from './runtime';
import { authentication } from './authentication';
import { SessionIdentityAdapter } from '../adapters/auth/session-identity.adapter';
import { PortalArtifactAccessUseCase } from '../core/use-cases/portal/artifact-access.use-case';
import { ERROR_CODES, HTTP_STATUS } from '../config/constants';
export async function portalArtifactError(headers: Headers): Promise<Response | null> {
  const app = runtime();
  const auth = authentication();
  if (!app.ok || !auth.ok) return new Response(null, { status: HTTP_STATUS.UNAVAILABLE });
  const access = await new PortalArtifactAccessUseCase(
    new SessionIdentityAdapter(auth.value, headers),
    app.value.limiter,
  ).execute();
  if (access.ok) return null;
  const status =
    access.error.code === ERROR_CODES.RATE_LIMITED
      ? HTTP_STATUS.RATE_LIMITED
      : access.error.code === ERROR_CODES.UNAUTHORIZED ||
          access.error.code === ERROR_CODES.EMAIL_NOT_VERIFIED
        ? HTTP_STATUS.UNAUTHORIZED
        : HTTP_STATUS.UNAVAILABLE;
  return new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
