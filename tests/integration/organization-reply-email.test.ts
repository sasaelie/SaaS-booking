import { expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from './database';
import { portalFixture } from './portal-fixtures';
import { verifiedOrganizationEmail } from '../../src/adapters/db/verified-organization-email';
import { required } from '../../src/adapters/db/transaction';
it('keeps reply addresses opt-in, verified and restricted to a member of the organization', async () => {
  const owner = await portalFixture();
  const outsider = await portalFixture();
  const input = settings(owner.organizationId);
  expect(
    (
      await owner.repository.updateSettings(owner.actor, {
        ...input,
        socialLinks: { replyTo: outsider.actor.email },
      })
    ).ok,
  ).toBe(false);
  required(
    await owner.repository.updateSettings(owner.actor, {
      ...input,
      socialLinks: { replyTo: owner.actor.email },
    }),
  );
  expect(await verifiedOrganizationEmail(db, owner.organizationId, owner.actor.email)).toBe(
    owner.actor.email,
  );
  expect(
    await verifiedOrganizationEmail(db, outsider.organizationId, owner.actor.email),
  ).toBeUndefined();
  await db.execute(sql`UPDATE "user" SET "emailVerified"=false WHERE id=${owner.actor.id}`);
  expect(
    await verifiedOrganizationEmail(db, owner.organizationId, owner.actor.email),
  ).toBeUndefined();
  expect(
    (
      await owner.repository.updateSettings(owner.actor, {
        ...input,
        socialLinks: { replyTo: owner.actor.email },
      })
    ).ok,
  ).toBe(false);
  required(
    await owner.repository.updateSettings(owner.actor, { ...input, socialLinks: { replyTo: '' } }),
  );
});
function settings(organizationId: string) {
  return {
    organizationId,
    name: 'Atelier',
    bankIban: null,
    bankAccountName: null,
    theme: 'SAGE',
    autoDeleteBankProof: true,
  };
}
