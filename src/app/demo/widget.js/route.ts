import { publicWidgetScript } from '../../../composition/widget';
import { discoveryDemoOrigin } from '../../../config/discovery-demo';

export function GET(): Response {
  const origin = discoveryDemoOrigin();
  if (!origin) return new Response(null, { status: 404 });
  return new Response(publicWidgetScript(origin), {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
