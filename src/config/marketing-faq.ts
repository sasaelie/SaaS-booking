export const MARKETING_FAQ = [
  {
    question: 'À qui s’adresse ce logiciel de réservation ?',
    answer:
      'Aux indépendants, ateliers, clubs et associations qui organisent des séances avec un nombre de places et un prix définis. Une réservation correspond à une place. Vous pouvez proposer des activités ponctuelles ou récurrentes, gratuites ou payantes.',
  },
  {
    question: 'Mes participants doivent-ils créer un compte ?',
    answer:
      'Non. Ils ouvrent votre lien, choisissent une séance disponible et renseignent les informations nécessaires à leur inscription. Ils disposent ensuite d’un lien personnel sécurisé pour gérer leur réservation.',
  },
  {
    question: 'Ai-je besoin d’un site internet ?',
    answer:
      'Non. Votre organisation dispose de sa propre page de réservation à partager. Studio Pro permet aussi d’intégrer le calendrier sur un site existant et de télécharger un QR code pour vos affiches.',
  },
  {
    question: 'Comment fonctionnent les frais en Liberté ?',
    answer:
      'Avec Liberté, vous payez une commission uniquement sur les réservations payantes. Pour un cours affiché à 30 €, le participant paie 30 € et la commission de plateforme est de 1,50 €. Avec les paiements intégrés, Stripe déduit aussi ses frais de traitement des 28,50 € restants. Ces frais dépendent du moyen de paiement.',
  },
  {
    question: 'Studio Pro supprime-t-il tous les frais de paiement ?',
    answer:
      'Studio Pro supprime la commission de plateforme. Les frais réels de traitement Stripe restent à votre charge pour les paiements en ligne. Pro permet également de proposer un virement direct sur votre compte avec une communication structurée belge ; son encaissement reste à vérifier par l’organisateur.',
  },
  {
    question: 'Quand choisit-on et paie-t-on son abonnement ?',
    answer:
      'Vous pouvez choisir une offre depuis cette page puis créer votre compte ou vous connecter. La formule est attachée à l’espace organisateur concerné. Pour Pro, vous choisissez ensuite le paiement mensuel ou annuel dans « Ma formule » et confirmez sur la page de paiement sécurisée. Cliquer sur une carte ne débite rien. Aucun paiement réel n’a lieu dans la version de test.',
  },
  {
    question: 'Que se passe-t-il si un participant annule ?',
    answer:
      'Il utilise son lien sécurisé. Les conditions que vous avez définies s’appliquent : si le délai de prévenance est respecté, un code de report peut être émis pour une autre séance de votre organisation. Le report ne constitue pas un remboursement bancaire automatique ; les droits légaux applicables restent préservés.',
  },
  {
    question: 'Puis-je tester avant de partager ma page ?',
    answer:
      'Oui. Depuis les réglages d’apparence, vous accédez à une simulation réservée à votre organisation. Les réservations portent la mention TEST et restent visibles dans votre espace de tests jusqu’à leur suppression. Les paiements y sont simulés, sans occuper de vraie place ni envoyer d’e-mail.',
  },
  {
    question: 'Que deviennent mes données si je quitte Studio Pro ?',
    answer:
      'Vous conservez votre historique et la gestion des réservations déjà engagées. Le retour à Liberté concerne les nouvelles réservations : deux activités restent ouvertes et les nouveaux virements deviennent indisponibles. Les opérations bancaires déjà initiées conservent leurs instructions et leur délai.',
  },
] as const;
