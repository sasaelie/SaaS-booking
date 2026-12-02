import { HTTP_STATUS } from '../../../config/constants';
import { timingSafeEqual } from 'node:crypto';
import { runtime } from '../../../composition/runtime';
import { executeScheduledJobs } from '../../../composition/scheduled-jobs';
import { schedulePlatformAlerts } from '../../../composition/monitoring';
export async function POST(request: Request): Promise<Response> {
  const app = runtime();
  if (
    !app.ok ||
    !app.value.env.CRON_SECRET ||
    !app.value.env.JOBS_MODE ||
    app.value.env.JOBS_MODE === 'disabled'
  )
    return Response.json({ success: false }, { status: HTTP_STATUS.UNAVAILABLE });
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${app.value.env.CRON_SECRET}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, { status: HTTP_STATUS.UNAUTHORIZED });
  const jobs = await executeScheduledJobs(app.value);
  schedulePlatformAlerts(app.value);
  return Response.json(jobs.ok ? { success: true, ...jobs.value } : { success: false }, {
    status: jobs.ok ? HTTP_STATUS.OK : HTTP_STATUS.INTERNAL,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
export const GET = POST;
