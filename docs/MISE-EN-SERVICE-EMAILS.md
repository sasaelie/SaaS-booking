# Raccordement des e-mails et des tâches planifiées

Le domaine `mtvc.be` a été authentifié dans Resend le 1er décembre 2026.
Le domaine est utilisé pour les messages de compte et les notifications de réservation.
Les coordonnées de l’entreprise et les paramètres de facturation restent à compléter
par le propriétaire ; aucune valeur n’est inventée ni publiée par cette opération.

## Séparation des modes

- `MAIL_DELIVERY_MODE` est désactivé par défaut.
- `test` autorise uniquement les adresses de simulation officielles Resend et
  l’adresse exacte fournie dans `MAIL_TEST_RECIPIENT` après accord du propriétaire.
  Le destinataire réel n’est jamais remplacé silencieusement par une autre adresse.
- `live` exige `APP_ENVIRONMENT=production`. La présence d’une clé ne suffit pas
  à activer les envois.
- Le TEST public conserve son transport d’e-mail désactivé.
- `RESEND_API_KEY` et `CRON_SECRET` restent des secrets serveur Vercel.
  Aucun jeton ni lien personnel n’est inclus dans Git ou les diagnostics.

## Identité des messages

`MAIL_FROM` désigne l’adresse d’envoi du domaine authentifié. Les messages de
réservation affichent le nom de l’organisation suivi de « via MTVC ».
Les messages de compte affichent MTVC. Le nom est nettoyé des caractères de
contrôle et de la syntaxe des en-têtes avant sa transmission au prestataire.

Dans les réglages existants de l’organisation, « Réseaux et contact » propose une
adresse de réponse facultative. Elle n’est pas préremplie à partir d’un compte privé.
L’enregistrement exige une adresse appartenant à un membre vérifié de l’organisation.
Cette condition est revérifiée au moment de préparer le message ; une adresse
supprimée, devenue non vérifiée ou appartenant à un autre espace n’est pas utilisée.
Cette option ne modifie jamais l’adresse d’expédition authentifiée.

## Reprise et traçabilité

Les confirmations restent dans l’outbox PostgreSQL et les envois immédiats ciblés
conservent leurs contrôles de réservation et de paiement existants.
Le transport utilise une clé d’idempotence stable et une attente maximale de dix
secondes. L’identifiant accepté par Resend est conservé dans le traitement terminé,
pour permettre de retrouver son statut chez le prestataire.

Les erreurs transitoires restent à reprendre. Une erreur fournisseur permanente,
six échecs ou une première tentative dépassant vingt-trois heures suspendent la
reprise automatique : l’administration affiche « À vérifier manuellement ».
Le message n’est pas marqué comme livré. Cette borne évite de réutiliser
automatiquement une clé après la fenêtre de déduplication de vingt-quatre heures
du prestataire.

Un résultat d’API accepté n’atteste ni la boîte de réception finale, ni le classement
hors spam, ni l’ouverture par le destinataire. Une adresse personnelle autorisée
et une confirmation de réception restent nécessaires pour cette vérification.

## Traitements planifiés

`GET` et `POST /api/jobs` exigent le même secret Bearer. Le GET permet le déclenchement
par le planificateur Vercel. Les réponses de traitement ne sont pas mises en cache.

- `JOBS_MODE=disabled` par défaut ne prend aucun traitement.
- `notifications` limite le lot aux messages ; il exclut remboursements et suppressions.
- En recette, `JOBS_CREATED_SINCE` est obligatoire. Cette date filtre les messages
  existants et les réservations utilisées pour créer de nouveaux rappels : les
  anciens dossiers ne sont pas repris lors du raccordement.
- `all` exige l’environnement de production. L’anonymisation nécessite en plus
  l’activation explicite de `OPERATIONAL_PURGE_ENABLED`.

L’offre Vercel observée est Hobby. Le calendrier du dépôt est donc quotidien,
à 05 h UTC, avec les limites de précision de cette offre. Les confirmations
immédiates gardent leur fonctionnement existant ; les reprises périodiques et
rappels ne peuvent pas être annoncés comme exécutés toutes les cinq minutes.
Une fréquence et une offre adaptées à l’activité commerciale doivent être choisies
avant l’ouverture. Aucun abonnement payant n’est souscrit automatiquement.

## Contrôles

- `npm run verify` : types, analyse statique et tests unitaires.
- `npm run test:integration` : PostgreSQL local isolé, sans client réel.
- `npm run test:e2e` : parcours et affichage avec le serveur local.
- `npm run check:mail` : configuration uniquement.
- `npm run check:mail -- --send-test` : envoi technique explicite, à l’adresse
  personnelle autorisée si configurée, sinon à la simulation Resend officielle.
- `npm run check:database-role` : rôle serveur limité avant compilation hébergée.

Les envois techniques ne drainent pas les anciens traitements. Ils ne créent
aucune réservation ni aucun paiement.

Le contrôle du 1er décembre a relevé l’avis `GHSA-ghv9-86vm-4v8m` dans l’outil
de développement `cross-spawn`. La version corrigée `7.1.0` est imposée dans
les overrides et le verrou npm. Le contrôle du registre repasse sans exception.

## Limites de lancement distinctes

La configuration e-mail ne fournit pas les comptes de paiement réels, le stockage
S3 privé de production, les sauvegardes hors site et leur restauration éprouvée,
les coordonnées légales/TVA, la transmission Peppol ou l’enrôlement MFA du propriétaire.
Le stockage PostgreSQL actuellement utilisé reste réservé à la recette par le code.
Ces éléments doivent être attestés séparément avant de déclarer le lancement prêt.

## Références primaires

- Resend, tests officiels : https://resend.com/changelog/sending-test-emails
- Resend, idempotence : https://resend.com/docs/dashboard/emails/idempotency-keys
- Vercel, cron et offres : https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing
- Vercel, usage commercial : https://vercel.com/docs/plans/hobby
- Supabase, sauvegardes et restauration : https://supabase.com/docs/guides/platform/backups
- GitHub Advisory Database, correctif cross-spawn : https://github.com/advisories/GHSA-ghv9-86vm-4v8m
