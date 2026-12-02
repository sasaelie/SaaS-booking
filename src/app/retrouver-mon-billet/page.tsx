import type { Metadata } from 'next';
import { TICKET_RECOVERY as UI } from '../../config/ticket-recovery';
import { TicketRecoveryForm } from './TicketRecoveryForm';
import { AppLink } from '../_ui/AppLink';
import { publicTestEnabled } from '../../config/public-test';
export const metadata: Metadata = {
  title: UI.TITLE,
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  readonly searchParams: Promise<{ organisation?: string }>;
}) {
  const { organisation } = await searchParams;
  return (
    <main className="portal-auth">
      <AppLink href="/connexion?acces=participant">Retour à l’accès participant</AppLink>
      <section className="ice-cube-shell portal-auth-card">
        <h1>{UI.TITLE}</h1>
        <p>{publicTestEnabled() ? UI.TEST_NOTICE : UI.DESCRIPTION}</p>
        {!publicTestEnabled() ? <TicketRecoveryForm organizationSlug={organisation} /> : null}
      </section>
    </main>
  );
}
