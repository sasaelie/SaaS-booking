import { sql } from 'drizzle-orm';
import { rows, type Executor } from './transaction';
export async function verifiedOrganizationEmail(
  db: Executor,
  organizationId: string,
  candidate?: string,
) {
  if (!candidate) return undefined;
  const [match] = await rows<{ email: string }>(
    db,
    sql`
    SELECT u.email FROM "user" u JOIN organization_members m ON m.user_id=u.id
    WHERE m.organization_id=${organizationId} AND u."emailVerified"=true
      AND lower(u.email)=lower(${candidate.trim()})
    ORDER BY m.created_at,m.user_id LIMIT 1
  `,
  );
  return match?.email;
}
