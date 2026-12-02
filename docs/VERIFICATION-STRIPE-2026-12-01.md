# Vérification Stripe avant ouverture

## Rectification du périmètre — 1er décembre 2026

Le propriétaire précise que Tsu appartient à son site de vêtements et ne doit
pas être utilisé pour MTVC. Les opérations fournisseur ci-dessous ont donc été
effectuées dans le mauvais environnement. Elles sont conservées comme historique
de cette erreur, exclues de la validation des paiements et de la TVA de MTVC.
Leur présence ne prouve aucun raccordement de Stripe à l'application.

Aucune nouvelle opération ne doit être effectuée dans Tsu pour ce projet, même
en TEST. Le compte Stripe destiné à MTVC doit d'abord être identifié et confirmé
par le propriétaire ; une connexion disponible ne suffit pas à définir le périmètre.
Le contrôle Vercel après cette clarification ne recense aucune variable `STRIPE_*`
dans `saas-booking`. Aucun identifiant de Tsu n'est inscrit dans le code applicatif.

Le 1er décembre 2026, les opérations ci-dessous ont été exécutées dans le compte
Stripe « environnement de test Tsu », `acct_1Udhj7AhCx4Oonhf`, avec `livemode=false`.
Le montant de chaque paiement technique est 30 EUR. Aucun compte de production
ni carte réelle n’a été utilisé. Les opérations portent une métadonnée `qa_run`.

| Scénario chez Stripe | Résultat observé |
| --- | --- |
| Paiement par carte | Checkout `complete`, paiement `paid` |
| Remboursement partiel de 10 EUR, puis des 20 EUR restants | Deux remboursements `succeeded` |
| Demande supplémentaire après remboursement intégral | Refus `Charge … has already been refunded` |
| Carte refusée | Checkout maintenu `open` et `unpaid`, erreur visible |
| Nouvel essai valide sur le même Checkout | Paiement `paid`, puis remboursement intégral `succeeded` |
| Authentification 3D Secure obligatoire | Challenge de test autorisé, Checkout `paid`, remboursement `succeeded` |
| Remboursement différé | `pending`, puis `succeeded` |
| Refus tardif par la banque | `succeeded`, puis `failed`, motif `expired_or_canceled_card` |

Références de preuve, sans lien personnel ni secret :

- Paiement initial : `pi_3UhuYgAhCx4Oonhf0vbxPYmT` ; remboursements
  `re_3UhuYgAhCx4Oonhf01pr3OhK` et `re_3UhuYgAhCx4Oonhf00G7DLmF`.
- Refus puis nouvel essai : `pi_3UhubAAhCx4Oonhf0adn1Mpf` ; remboursement
  `re_3UhubAAhCx4Oonhf0SYo2GYE`.
- 3D Secure : `pi_3UhuglAhCx4Oonhf1EgOLhcC` ; remboursement
  `re_3UhuglAhCx4Oonhf1eUj9CHu`.
- Remboursement différé : `re_3UhufVAhCx4Oonhf1B55G6ZI`.
- Remboursement refusé après succès : `re_3UhueIAhCx4Oonhf0wgJdy2S`.

L'absence de comptes organisateurs et de webhooks constatée dans Tsu ne permet
aucune conclusion sur la configuration Stripe de MTVC. Le parcours complet reste
à exécuter dans le bon compte, après son identification et son raccordement.

Les instructions précédentes demandant une clé de Tsu sont retirées. Une future
clé limitée devra provenir exclusivement du compte confirmé pour MTVC et être
enregistrée dans `STRIPE_SECRET_KEY`, portée Preview, type Secret/Sensitive.
La clé ne doit pas être transmise dans la conversation ni commise dans Git.

## Correction du remboursement refusé

Un test PostgreSQL a reproduit une lacune : `refund.failed` était ignoré et une
réservation pouvait rester marquée remboursée après un refus bancaire tardif.
Le correctif relit le remboursement chez Stripe, vérifie son identité, sa devise,
son montant et le compte concerné, puis remet le dossier dans le suivi existant.
Il conserve l’historique financier avec une contre-écriture dédupliquée et garde
la référence de remboursement pour que les reprises relisent le résultat au lieu
de créer automatiquement un second remboursement.

Le journal affiche « Annulation de remboursement ». Le compteur, le filtre et
l’indicateur rouge des opérations incluent aussi les erreurs signalées avant
la première relance du traitement. Aucun nouveau menu n’est ajouté.

Les contrôles locaux couvrent notamment les notifications répétées, l’état
fournisseur plus récent que le message reçu, un mauvais compte Stripe, une
référence incohérente, l’export et l’affichage du suivi. Les six nouveaux tests
PostgreSQL passent ; le total de cette suite atteint 206 tests.
Le contrôle `npm run verify` réussit avec TypeScript, ESLint et 329 tests unitaires.

## Validation Stripe dans l’application

La recette habituelle continue de désactiver les paiements. Pour tester les
adaptateurs existants sans changer de moteur :

- `APP_ENVIRONMENT=staging` et `PAYMENTS_ENABLED=false` restent obligatoires ;
- `STRIPE_TEST_ENABLED=true` est une activation explicite de la validation Stripe ;
- elle exige une clé `rk_test_` ou `sk_test_` et `STRIPE_WEBHOOK_SECRET` ;
- elle est refusée en production et avec `PUBLIC_TEST_MODE=true` ;
- les clés live sont également refusées par le sélecteur d’adaptateur ;
- les écrans existants et le bandeau indiquent le mode Stripe TEST.

Ce réglage n’est pas activé dans Vercel par cette vérification. La validation
privée devra d'abord confirmer que la clé appartient au compte destiné à MTVC, préparer
un webhook Stripe effectivement joignable, puis créer une réservation isolée
depuis l’interface et en vérifier le billet, l’e-mail et le remboursement.

## Stripe Tax

Le propriétaire souhaite Stripe Tax. Les relevés précédents concernent Tsu et
ne décrivent pas la TVA de MTVC. Le calcul historique `taxcalc_1UhugkAhCx4OonhfrCtFmwsv`
a retourné `taxability_reason=not_collecting` dans cet environnement hors périmètre.
Les paramètres Stripe Tax de MTVC n'ont pas encore été vérifiés.

Le calcul et les Checkouts techniques utilisent un prix incluant les taxes : le
total reste 30 EUR. Le code fiscal par défaut de ce compte de test est celui de
services électroniques ; il ne valide pas la classification fiscale des cours.
Le compte responsable de la TVA, les inscriptions et la classification des
activités doivent être confirmés avant de raccorder Stripe Tax au produit.
Aucune adresse d’entreprise ni inscription fiscale n’a été inventée ou modifiée.

## Vérification visuelle

Les 28 parcours navigateur ciblés passent : calendriers semaine/mois, choix de
séance, billet, retour du participant, intégration et gestion financière.
Le journal et le suivi du remboursement ont été contrôlés à 320, 390, 768 et
1440 pixels. Les captures sont prises après défilement pour vérifier le contenu
réellement peint. Le style Liquid Glass et la navigation existante sont conservés.

## Références officielles

- Cartes et remboursements différés : https://docs.stripe.com/testing
- Authentification 3D Secure : https://docs.stripe.com/payments/3d-secure/authentication-flow
- Échecs et suivi des remboursements : https://docs.stripe.com/refunds
- Paramètres et collecte Stripe Tax : https://docs.stripe.com/tax/set-up
- Fiscalité avec Connect : https://docs.stripe.com/tax/connect
- Clés à droits limités : https://docs.stripe.com/keys#manage-your-api-keys
