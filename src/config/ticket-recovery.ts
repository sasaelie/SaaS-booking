export const TICKET_RECOVERY = {
  PREFIX: 'ticket-recovery:',
  MAX_BOOKINGS: 3,
  SOURCE_MAX: 12,
  EMAIL_MAX: 3,
  WINDOW_SECONDS: 86400,
  GLOBAL_HOURLY_MAX: 100,
  HOUR_MS: 3600000,
  BUCKET_MS: 600000,
  API: '/api/participant/resend-ticket',
  PATH: '/retrouver-mon-billet',
  TITLE: 'Recevoir mes billets par e-mail',
  DESCRIPTION:
    'Indiquez l’adresse utilisée lors de la réservation. Vous pourrez recevoir vos trois prochains billets confirmés, sans créer de compte.',
  RESPONSE:
    'Si des réservations confirmées correspondent à cette adresse, un e-mail vous sera envoyé. Vérifiez aussi vos courriers indésirables. Si vous avez déjà fait une demande, patientez avant de réessayer.',
  SUBMIT: 'Demander le renvoi',
  PENDING: 'Demande en cours…',
  INVALID: 'Vérifiez votre adresse e-mail.',
  TEST_NOTICE:
    'Cet aperçu public est une simulation : aucun e-mail n’est envoyé. Conservez le code affiché à la fin de votre réservation de TEST.',
  UNAVAILABLE: 'Le service est momentanément indisponible. Réessayez plus tard.',
} as const;
