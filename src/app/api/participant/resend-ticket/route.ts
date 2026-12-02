import { after } from 'next/server';
import { ticketRecovery } from '../../../../composition/ticket-recovery';
import { runtime } from '../../../../composition/runtime';
import { publicTestEnabled } from '../../../../config/public-test';
import { ERROR_CODES, HTTP_STATUS } from '../../../../config/constants';
import { trustedOrigin } from '../../../../lib/trusted-origin';
import { boundedJson } from '../../../../lib/http-body';
import { clientSource } from '../../../../lib/client-source';
const headers = { 'Cache-Control': 'private, no-store' };
export async function POST(request: Request) {
  const app = runtime();
  if (!app.ok)
    return Response.json({ success: false }, { status: HTTP_STATUS.UNAVAILABLE, headers });
  if (!trustedOrigin(request, app.value.env.NEXT_PUBLIC_APP_URL))
    return Response.json({ success: false }, { status: HTTP_STATUS.FORBIDDEN, headers });
  if (publicTestEnabled(app.value.env)) return Response.json({ success: true }, { headers });
  const service = ticketRecovery();
  if (!service.ok)
    return Response.json({ success: false }, { status: HTTP_STATUS.UNAVAILABLE, headers });
  const body = await boundedJson(request);
  const result = await service.value.request.execute(
    body.ok ? body.value : null,
    clientSource(request.headers),
  );
  if (!result.ok)
    return Response.json(
      { success: false },
      {
        status:
          result.error.code === ERROR_CODES.VALIDATION_FAILED
            ? HTTP_STATUS.BAD_REQUEST
            : HTTP_STATUS.UNAVAILABLE,
        headers,
      },
    );
  after(async () => {
    for (const scope of result.value)
      await service.value.runner.runTicketRecovery(scope.organizationId, scope.bookingIds);
  });
  return Response.json({ success: true }, { headers });
}
