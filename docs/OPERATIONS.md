# Opérations serveur

Les commandes `POST /api/admin` exigent un jeton signé par le fournisseur OIDC configuré, avec `role=admin` et `organization_id` égal à l’organisation demandée. Le fournisseur d’identité doit gérer lui-même comptes, sessions et attribution des droits.

Exemples de corps JSON (identifiants réels à renseigner) :

```json
{"action":"close","organizationId":"UUID","sessionId":"UUID","reason":"Indisponibilité","confirmCancelExistingBookings":false}
```

Le serveur renvoie `CONFIRMATION_REQUIRED`, le nombre de dossiers concernés et un `confirmationHash`. Renvoyer la commande avec `confirmCancelExistingBookings=true` et ce hash. Si les réservations ont changé, une nouvelle confirmation est demandée.

Autres actions :

- `pause` : organisation, activité, `startsAt`, `endsAt` ISO, raison et mêmes champs de confirmation. Les séances manuelles restent prioritaires sur les pauses.
- `review-bank` : organisation, réservation et décision `APPROVE`/`REJECT`.
- `view-proof` : organisation et réservation ; réponse contenant une URL privée temporaire.
- `cancel` : organisation, réservation et booléen `adminOverride` explicite.
- `external-benefit` : organisation et code ; réservé au service de cours en ligne agissant avec une identité organisateur vérifiée.
- `privacy` : organisation et réservation ; demande traitée par un administrateur après identification du demandeur.

Les remboursements bancaires manuels sont conservés dans `bookings.refund_status=MANUAL_PENDING`, avec `refund_deadline` et montant encaissé. Ils doivent être rapprochés du compte bancaire et marqués comme traités par l’organisateur. Les remboursements Stripe et les notifications sont des tâches persistées, pas un traitement synchrone garanti en cas de panne du prestataire.

## Tâches

Un ordonnanceur appelle `POST /api/jobs` avec `Authorization: Bearer <CRON_SECRET>`. Il traite l’anonymisation des dossiers impayés anciens puis un lot de tâches externes. Les tâches utilisent un verrou PostgreSQL et `SKIP LOCKED`. Une tâche échouée garde son état et devient réessayable après le délai configuré. Des exécutions répétées sont nécessaires pour vider une file importante.

Surveiller le nombre et l’ancienneté des tâches en attente, les tentatives, les remboursements manuels et les erreurs de configuration. Les logs masquent les entrées utilisateur et les messages bruts des prestataires.

### Cadence et ouverture des traitements financiers

La cadence actuellement déclarée dans `vercel.json` est quotidienne à 05:00 UTC. Pour ouvrir les traitements financiers (`JOBS_MODE=all`), la cible est un appel authentifié toutes les cinq minutes, sur une offre d’hébergement ou un ordonnanceur qui supporte cette fréquence. Par exemple, un remboursement demandé à 06:00 après le passage quotidien pourrait attendre 23 heures avant sa première tentative : la confirmation du paiement par webhook n’exécute pas à elle seule la file des remboursements.

Avant l’ouverture, configurer puis vérifier cette cadence, l’authentification par `CRON_SECRET`, un passage financier réussi et le traitement d’un paiement/remboursement de TEST jusqu’au rapprochement. Contrôler aussi les tâches disponibles en retard et la capacité des lots à vider la file ; un passage récent ne garantit pas que toutes les tâches sont terminées. La cadence active et les réglages Vercel restent une étape d’exploitation distincte de ces contrôles.

### Fraîcheur, disponibilité et alertes

Le contrôle `WORKER` utilise le dernier passage enregistré : silence de plus d’une heure en mode `all`, ou de plus de trente heures en mode `notifications`, au niveau critique. Un passage échoué reste critique immédiatement, un passage en cours depuis plus de quinze minutes est critique et des tâches différées restent un avertissement. L’absence de passage observé ou un ordonnanceur désactivé reste un avertissement ; l’impossibilité de lire les contrôles est une indisponibilité, pas un état sain. `npm run check:operations` renvoie respectivement 1 en présence d’un contrôle critique et 2 si la vérification est indisponible.

L’administration recalcule ces états à la consultation. Les alertes par e-mail doivent être activées par l’administrateur et l’envoi configuré ; elles sont évaluées après un passage de l’ordonnanceur, avec au maximum un récapitulatif critique par jour UTC. Si l’application ou l’ordonnanceur s’arrête totalement, ce même mécanisme ne peut pas envoyer son propre avis de silence. À la reprise, le nouveau passage peut déjà avoir actualisé la fraîcheur avant l’évaluation du récapitulatif : un e-mail rétrospectif de silence n’est pas garanti. Avant l’ouverture, un contrôle externe indépendant doit vérifier la disponibilité et la fraîcheur des passages ; l’absence d’e-mail n’est pas une preuve de fonctionnement.

## Exploitation des images

Les en-têtes sont filtrés puis une vraie image doit être décodée et réencodée par Sharp. Un simple en-tête JPEG/PNG ne suffit pas. Le bucket doit refuser tout accès public et se situer dans la région requise. Désactiver les versions conservées ou appliquer une politique de suppression qui purge aussi les versions, selon les garanties de votre stockage.

La suppression après décision bancaire est activée par défaut via `organizations.auto_delete_bank_proof`. Si l’organisateur désactive ce réglage, le justificatif reste privé et sa clé reste en base ; aucune tâche de purge liée à la décision n’est créée. Définir alors une durée de conservation adaptée. Les demandes d’effacement continuent de traiter les justificatifs concernés.
