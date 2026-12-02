import { canCollectOnline } from '../../core/domain/payment-configuration';
import type { Executor } from './transaction';
import { and, eq, asc } from 'drizzle-orm';
import type { PublicCatalogPort } from '../../core/ports/public-catalog.port';
import type { DrizzlePgDb } from './client';
import { atomic } from './transaction';
import { organizations, activities } from './schema';
import { organizationBranding } from './schema/saas';
import { ok } from '../../lib/result';
import { failure } from '../../lib/errors';
import { ERROR_CODES } from '../../config/constants';
import { initializeCommercialSelection } from './commercial-access';
export class DrizzlePublicCatalogRepository implements PublicCatalogPort {
  constructor(private readonly db: DrizzlePgDb) {}
  find(slug: string) {
    return atomic(this.db, 'Catalog', async (tx) => {
      const organization = await findOrganization(tx, slug);
      if (!organization) return failure(ERROR_CODES.NOT_FOUND, 'Catalog', 'find');
      const state = await initializeCommercialSelection(tx, organization.id);
      const list = await publishedActivities(tx, organization.id);
      return ok({
        organizationId: organization.id,
        name: organization.name,
        socialLinks: organization.socialLinks,
        slug: organization.slug,
        participantHue: organization.branding?.participantHue ?? null,
        theme: organization.branding?.theme ?? 'SAGE',
        hasBackground: Boolean(organization.branding?.backgroundStorageKey),
        storyTextTone: organization.branding?.storyTextTone ?? 'WHITE',
        storyLayout: organization.branding?.storyLayout ?? null,
        hasLogo: Boolean(organization.branding?.logoStorageKey),
        showPlatformSignature: !state.pro,
        activities: list.map(({ paymentMode, ...activity }) => ({
          ...activity,
          reservationsOpen:
            !state.access.suspendedAt &&
            (state.pro || state.selected.includes(activity.id)) &&
            canCollectOnline(
              { paymentMode, priceCents: activity.priceCents },
              state.pro,
              organization,
            ),
        })),
      });
    });
  }
}

async function findOrganization(tx: Executor, slug: string) {
  const [organization] = await tx
    .select({
      id: organizations.id,
      socialLinks: organizations.socialLinks,
      stripeReady: organizations.stripeReady,
      merchantAccountId: organizations.merchantAccountId,
      usesPlatformPayments: organizations.usesPlatformPayments,
      name: organizations.name,
      slug: organizations.slug,
      branding: organizationBranding,
    })
    .from(organizations)
    .leftJoin(organizationBranding, eq(organizationBranding.organizationId, organizations.id))
    .where(eq(organizations.slug, slug));
  return organization;
}

function publishedActivities(tx: Executor, organizationId: string) {
  return tx
    .select({
      id: activities.id,
      name: activities.name,
      description: activities.description,
      priceCents: activities.priceCents,
      paymentMode: activities.paymentMode,
      currency: activities.currency,
      audiencePolicy: activities.audiencePolicy,
    })
    .from(activities)
    .where(and(eq(activities.organizationId, organizationId), eq(activities.isActive, true)))
    .orderBy(asc(activities.name));
}
