import { expect, it } from 'vitest';
import { DrizzleRateLimit } from '../../src/adapters/db/drizzle-rate-limit';
import { db } from './database';
it('shares one atomic request budget across concurrent server instances without blocking another account', async () => {
  const first = new DrizzleRateLimit(db),
    second = new DrizzleRateLimit(db),
    key = `portal-mutation:${crypto.randomUUID()}`;
  const results = await Promise.all(
    Array.from({ length: 100 }, (_, index) => (index % 2 === 0 ? first : second).accept(key)),
  );
  expect(results.filter((result) => result.ok)).toHaveLength(20);
  expect(results.filter((result) => !result.ok)).toHaveLength(80);
  expect(results.every((result) => result.ok || result.error.code === 'RATE_LIMITED')).toBe(true);
  expect((await second.accept(`portal-mutation:${crypto.randomUUID()}`)).ok).toBe(true);
});
