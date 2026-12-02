import { setTimeout } from 'node:timers/promises';
import { AVAILABILITY as A } from '../src/config/availability';
async function boundedBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error('Empty response');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks).toString('utf8');
      bytes += value.byteLength;
      if (bytes > A.MAX_BYTES) throw Error('Response limit exceeded');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}
async function probe(check: (typeof A.CHECKS)[number]) {
  for (let attempt = 1; attempt <= A.ATTEMPTS; attempt++) {
    try {
      const response = await fetch(new URL(check.path, A.ORIGIN), {
        redirect: 'error',
        signal: AbortSignal.timeout(A.TIMEOUT_MS),
        headers: { 'User-Agent': 'MTVC-availability-check/1.0' },
      });
      const body = await boundedBody(response);
      if (
        response.status !== 200 ||
        !response.headers.get('content-type')?.includes(check.contentType) ||
        !body.includes(check.marker)
      )
        throw Error('Unexpected public response');
      return { path: check.path, ok: true, status: response.status, attempts: attempt };
    } catch {
      if (attempt === A.ATTEMPTS) return { path: check.path, ok: false, attempts: attempt };
      await setTimeout(A.RETRY_DELAY_MS);
    }
  }
  throw Error('Availability attempts not executed');
}
async function main() {
  const checks = await Promise.all(A.CHECKS.map(probe));
  const ok = checks.every((check) => check.ok);
  console.info(
    JSON.stringify({ checkedAt: new Date().toISOString(), origin: A.ORIGIN, ok, checks }),
  );
  if (!ok) process.exitCode = 1;
}
void main().catch(() => {
  console.error('Public availability check unavailable.');
  process.exitCode = 2;
});
