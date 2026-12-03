import { PLATFORM_BRAND } from './platform-brand';
export const MARKETING = {
  BRAND: PLATFORM_BRAND.NAME,
  CATEGORY: 'Réservations en ligne',
  TITLE: 'Réservations en ligne pour ateliers et associations',
  DESCRIPTION:
    'Gérez le calendrier, les inscriptions et la comptabilité de votre atelier, club ou association. Acceptez les paiements par carte et, selon disponibilité, par Bancontact.',
  EYEBROW: 'Pour les ateliers, indépendants, clubs et associations',
  HERO_FIRST: 'Vos réservations en ligne.',
  HERO_SECOND: 'Du temps pour ce qui compte.',
  HERO_DESCRIPTION:
    'Publiez vos activités et partagez votre lien. Vos participants réservent leur séance, sans créer de compte.',
  NAV_LABEL: 'Navigation principale',
  ACCOUNT_LABEL: 'Accès au compte',
  NAV: [
    { href: '/#fonctionnement', label: 'Comment ça marche' },
    { href: '/#tarifs', label: 'Tarifs' },
    { href: '/faq', label: 'FAQ' },
  ],
  SIGNUP: 'Créer mon espace',
  LOGIN: 'Connexion',
  SPACES: 'Mes espaces',
  DISCOVER: 'Voir comment ça marche',
  SKIP: 'Aller au contenu',
  REASSURANCE: [
    'Sans carte à l’inscription',
    'Sans compte participant',
    'Un prix public tout compris',
  ],
  PRICING_EYEBROW: 'Une formule par espace',
  PRICING_TITLE: 'Commencez librement. Évoluez à votre rythme.',
  PRICING_DESCRIPTION:
    'Deux offres, un prix affiché respecté pour vos participants. Le choix d’une formule ne déclenche aucun prélèvement.',
  FAQ_PAGE_TITLE: 'Questions fréquentes',
  FAQ_PAGE_DESCRIPTION:
    'Les réponses à vos questions sur les réservations, les offres, les paiements et les reports.',
  CONTACT: 'Nous contacter',
  FOOTER_DESCRIPTION:
    'Votre page de réservation, votre calendrier et vos participants, réunis simplement.',
  FOOTER_LABEL: 'Informations et contact',
  FOOTER_PRODUCT: 'Découvrir',
  FOOTER_LEGAL: 'Informations',
  FOOTER_RIGHTS: 'Tous droits réservés.',
  FOOTER_LINKS: [
    { href: '/mentions-legales', label: 'Mentions légales' },
    { href: '/confidentialite', label: 'Confidentialité' },
    { href: '/conditions', label: 'Conditions d’utilisation' },
    { href: '/accessibilite', label: 'Accessibilité' },
    { href: '/contact', label: 'Contact' },
  ],
} as const;
