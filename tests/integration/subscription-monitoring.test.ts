import { expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { DrizzleMonitoringRepository } from '../../src/adapters/db/drizzle-monitoring.repository';
import { MonitoringFilterSchema } from '../../src/core/validation/monitoring';
import { required } from '../../src/adapters/db/transaction';
it('shows subscription invoice failures in the private journal and current unpaid subscriptions in alerts', async () => {
  const admin = await portalFixture(true);
  await db.execute(
    sql`UPDATE organization_access SET status='PAST_DUE',stripe_subscription_id='sub_test' WHERE organization_id=${admin.organizationId}`,
  );
  await db.execute(
    sql`INSERT INTO saas_billing_events(event_id,organization_id,event_type) VALUES('evt_unpaid',${admin.organizationId},'SUBSCRIPTION_PAYMENT_FAILED')`,
  );
  const page = required(
    await new DrizzleMonitoringRepository(db).read(admin.actor, MonitoringFilterSchema.parse({})),
  );
  expect(page.snapshot.pastDueSubscriptions).toBe(1);
  expect(
    page.entries.some(
      (entry) =>
        entry.code === 'SUBSCRIPTION_PAYMENT_FAILED' &&
        entry.level === 'critical' &&
        entry.category === 'PAYMENT',
    ),
  ).toBe(true);
});
