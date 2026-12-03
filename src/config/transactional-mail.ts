import { PLATFORM_BRAND } from './platform-brand';

export const TRANSACTIONAL_MAIL = {
  JOB_TYPES: ['CONFIRMATION', 'REMINDER', 'EVENT_UPDATE', 'VOUCHER', 'CANCELLATION'],
  PLATFORM_NAME: PLATFORM_BRAND.NAME,
  REPLY_LABEL: 'Adresse de réponse aux e-mails',
  REPLY_HINT:
    'Facultatif. Utilisez l’adresse vérifiée d’un responsable de cet espace. Les participants la verront lorsqu’ils répondent aux messages.',
  ORGANIZATION_SUFFIX: `via ${PLATFORM_BRAND.NAME}`,
  NAME_MAX: 120,
  TIMEOUT_MS: 10000,
  MAX_ATTEMPTS: 6,
  RETRY_WINDOW_HOURS: 23,
  ATTEMPT_FIELD: 'firstMailAttemptAt',
  RETRY_STOP_ERROR: 'EMAIL_MANUAL_REVIEW',
  REVIEW_LABEL: 'À vérifier manuellement',
  REVIEW_NEXT: 'Reprise automatique suspendue',
  REVIEW_HINT:
    'L’envoi nécessite une vérification : le fournisseur a refusé la demande ou la limite de reprise sûre est atteinte. Aucun nouvel envoi automatique ne sera tenté.',
  TEST_RECIPIENTS: [
    'delivered@resend.dev',
    'bounced@resend.dev',
    'complained@resend.dev',
    'suppressed@resend.dev',
  ],
  PROBE_SUBJECT: 'Vérification technique de l’envoi des e-mails',
  PROBE_TEXT:
    'Message de vérification technique. Aucune réservation et aucun paiement ne sont associés à cet envoi.',
} as const;
