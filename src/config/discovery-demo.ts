import { publicBookingOrigin } from './booking-publication';
import { STAGING } from './staging';

export const DISCOVERY_DEMO = {
  PATH: '/demo',
  ORGANIZER_PATH: '/demo?vue=organisateur',
  WIDGET: '/demo/widget.js',
  SLUG: 'ateliers-mtvc-demo',
  TITLE: 'Essayer MTVC',
  LINK: 'Essayer la démo',
  PARTICIPANT: 'Réserver une séance',
  ORGANIZER: 'Découvrir le côté organisateur',
  NAVIGATION: 'Parcours de démonstration',
  BOOKING_NOTE:
    'Choisissez un atelier et un horaire pour obtenir un billet de démonstration. Utilisez un nom fictif et l’adresse participant@example.invalid.',
  ORGANIZER_NOTE:
    'Explorez trois exemples d’activité. Sélectionnez une séance et simulez une réservation pour voir son effet sur le planning de l’organisateur.',
} as const;

type DemoSettings = Readonly<Record<string, string | undefined>>;
export function discoveryDemoOrigin(settings: DemoSettings = process.env) {
  const url = settings['PUBLIC_BOOKING_URL'];
  if (
    settings['APP_ENVIRONMENT'] !== STAGING.MODE ||
    settings['PAYMENTS_ENABLED'] !== STAGING.DISABLED ||
    settings['PUBLIC_TEST_MODE'] === 'true' ||
    !url ||
    !publicBookingOrigin(url)
  )
    return null;
  const origin = new URL(url).origin;
  return origin === settings['NEXT_PUBLIC_APP_URL']?.replace(/\/$/, '') ? null : origin;
}
