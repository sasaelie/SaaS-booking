import { z } from 'zod';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { readEnvironment } from '../src/config/env';
import { stripeTestEnabled } from '../src/config/staging';
import { createDatabase } from '../src/adapters/db/client';
import { organizations } from '../src/adapters/db/schema';
import { DrizzleJobRunner } from '../src/adapters/db/jobs/runner';
import { ProductionJobHandler } from '../src/adapters/jobs/handler';
import { providers } from '../src/composition/providers';
import { required } from '../src/adapters/db/transaction';

const Arguments = z.tuple([z.uuid(), z.string().min(1).max(80), z.string().regex(/^acct_[A-Za-z0-9]+$/u)]);
async function main() {
  const [organizationId, slug, expectedAccount] = Arguments.parse(process.argv.slice(2));
  const env = required(readEnvironment());
  if (!stripeTestEnabled(env) || !env.STRIPE_SECRET_KEY)
    throw Error('A staging environment with Stripe TEST and real payments disabled is required');
  const account = await new Stripe(env.STRIPE_SECRET_KEY).accounts.retrieve(null);
  if (account.id !== expectedAccount) throw Error('Unexpected Stripe TEST account');
  const { db, pool } = createDatabase(env.DATABASE_URL, env.DATABASE_SCHEMA, env.DATABASE_SSL_CA);
  try {
    const [organization] = await db.select({ id: organizations.id }).from(organizations)
      .where(and(eq(organizations.id, organizationId), eq(organizations.slug, slug)));
    if (!organization) throw Error('Organization ID and slug must match');
    const handler = new ProductionJobHandler({
      db, ...providers(env), appUrl: env.NEXT_PUBLIC_APP_URL, secret: env.SELF_CANCEL_HMAC_SECRET,
    });
    const result = required(await new DrizzleJobRunner(db, handler).runBatch({
      notificationsOnly: false, organizationId,
    }));
    console.info(JSON.stringify({ organizationTestJobs: { organizationId, ...result } }));
  } finally { await pool.end(); }
}
void main().catch(() => {
  console.error('Scoped TEST job run failed. No credentials displayed.');
  process.exitCode = 1;
});
