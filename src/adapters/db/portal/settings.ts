import type { AppearanceInput } from '../../../core/validation/appearance';
import { eq, sql } from 'drizzle-orm';
import { organizations } from '../schema';
import { organizationBranding } from '../schema/saas';
import type { Transaction } from '../transaction';
import { requireMembership } from './authorization';
import type { PortalActor } from '../../../core/ports/portal-models';
import type { OrganizationSettingsInput } from '../../../core/ports/portal-inputs';
import { ok } from '../../../lib/result';
import { failure } from '../../../lib/errors';
import { ERROR_CODES } from '../../../config/constants';
import { verifiedOrganizationEmail } from '../verified-organization-email';
export async function updateSettings(
  tx: Transaction,
  actor: PortalActor,
  input: OrganizationSettingsInput,
) {
  await requireMembership(tx, actor, input.organizationId, true);
  if (
    input.socialLinks?.replyTo &&
    !(await verifiedOrganizationEmail(tx, input.organizationId, input.socialLinks.replyTo))
  )
    return failure(ERROR_CODES.VALIDATION_FAILED, 'Settings', 'reply-email');
  await tx
    .update(organizations)
    .set({
      name: input.name,
      ...(input.socialLinks
        ? {
            socialLinks: sql`coalesce(${organizations.socialLinks},'{}'::jsonb) || ${JSON.stringify(input.socialLinks)}::jsonb`,
          }
        : {}),
      bankIban: input.bankIban,
      bankAccountName: input.bankAccountName,
      autoDeleteBankProof: input.autoDeleteBankProof,
    })
    .where(eq(organizations.id, input.organizationId));
  await tx
    .insert(organizationBranding)
    .values({ organizationId: input.organizationId, theme: input.theme })
    .onConflictDoUpdate({
      target: organizationBranding.organizationId,
      set: { theme: input.theme },
    });
  return ok(undefined);
}

export async function updateAppearance(
  tx: Transaction,
  actor: PortalActor,
  input: AppearanceInput,
) {
  await requireMembership(tx, actor, input.organizationId, true);
  await tx
    .insert(organizationBranding)
    .values(input)
    .onConflictDoUpdate({
      target: organizationBranding.organizationId,
      set: {
        organizerHue: input.organizerHue,
        participantHue: input.participantHue,
        ...(input.storyTextTone ? { storyTextTone: input.storyTextTone } : {}),
        ...(input.storyLayout !== undefined ? { storyLayout: input.storyLayout } : {}),
      },
    });
  return ok(undefined);
}
