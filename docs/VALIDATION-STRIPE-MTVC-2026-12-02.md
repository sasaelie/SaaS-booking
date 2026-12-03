# Essais privés Stripe MTVC — 2 décembre 2026

Cette passe concerne uniquement **Mtvc, `acct_1UhvjBLlVTjMP5e9`, TEST**.
Tsu et les comptes du site de vêtements ne sont pas utilisés. Les paiements réels
restent désactivés ; aucune coordonnée bancaire réelle n’a été inventée ou ajoutée.

## Parcours vérifiés chez les prestataires

| Parcours | Résultat observé |
| --- | --- |
| Réservation depuis le calendrier | Activité et séance créées dans l’interface organisateur ; prix conservé à 27,50 € dans Checkout et la réservation. |
| Fermeture après paiement | Retour au billet interrompu volontairement ; paiement Stripe `succeeded`, réservation `CONFIRMED`, confirmation envoyée par le serveur. |
| Billet retrouvé | Lien de l’e-mail livré ouvert dans un navigateur sans compte participant ; même montant, QR présent, PDF téléchargé et fragment personnel retiré de l’adresse. |
| Annulation organisateur | Motif et confirmation du nombre de réservations concernés demandés dans l’interface ; réservation annulée et e-mail d’annulation livré. |
| Remboursement | Remboursement Stripe TEST de 2 750 centimes `succeeded` ; état `REFUNDED`, comptabilité rapprochée à 2 750 centimes et aucune tâche restante dans l’organisation de cet essai. |
| Abonnement mensuel | Checkout de 29 €, activation reçue depuis Stripe, résiliation/réactivation depuis l’interface et ouverture du portail des factures. |
| Cycle mensuel | Renouvellement payé, refus au renouvellement suivant, `PAST_DUE`, règlement puis retour à `ACTIVE` ; expiration ensuite reçue. |
| Abonnement annuel | Checkout de 260 €, activation, renouvellement payé, refus puis règlement ; trois factures payées, chacune comptabilisée exactement une fois. |
| Notifications annuelles | Les trois événements `invoice.paid` ont `pending_webhooks=0` chez Stripe ; les montants enregistrés sont chacun de 26 000 centimes. |
| Expiration annuelle | Résiliation confirmée dans l’interface, expiration reçue, retour à Liberté visible et horloge supprimée après vérification des trois écritures. |
| Stripe Tax | Calcul activé sur l’abonnement annuel, total conservé à 260 €, taxe nulle avec la raison fournisseur **`not_collecting`**. |

Les renouvellements utilisent les **horloges de TEST Stripe** ; les dates futures
ne représentent pas des années d’exploitation réelle. Les changements d’état sont
appliqués par les notifications Stripe signées et les adaptateurs existants.
Les statuts et recettes ne sont pas forcés manuellement dans la base.

Le remboursement a été exécuté par le véritable worker applicatif, lancé une fois
sur la seule organisation de cet essai, avec vérification du compte Stripe et du
couple identifiant/slug. Le mode général de recette reste limité aux notifications :
cet essai ne prouve pas l’activation d’un ordonnanceur financier de production.

## Corrections de code

- Les composants serveur d’abonnement utilisent le contrôle complet de l’environnement.
  Auparavant, ils ne transmettaient que le drapeau des paiements réels et désactivaient
  aussi les commandes d’un aperçu Stripe TEST pourtant correctement configuré.
- Les nouveaux Checkout SaaS activent Stripe Tax, conservent l’adresse de facturation
  et proposent le numéro fiscal dans Stripe. Les prix non explicitement « taxes
  comprises » sont refusés avant la création du paiement : le tarif annoncé reste final.
- Les notifications d’abonnement attendent brièvement le verrou financier existant
  au lieu d’exiger immédiatement une nouvelle livraison de Stripe en cas de concurrence.
  L’attente est bornée à cinq secondes ; un verrou encore occupé produit toujours
  une erreur réessayable. Les commandes de l’interface conservent leur verrou immédiat.
- Les scripts de validation vérifient environnement privé, clé TEST, compte MTVC,
  organisation de QA, client, horloge et abonnement concordants. Ils attendent aussi
  chaque écriture de facture avant de terminer le scénario.
- Aucun nouveau menu, écran de paiement interne ou moteur de calendrier n’a été ajouté.

Un premier essai mensuel a révélé une notification de facture encore à relivrer après
un conflit de verrou. Son horloge a été supprimée trop tôt pour observer sa reprise.
Le test de concurrence et la vérification comptable ont été renforcés en conséquence.
Le nouvel essai annuel vérifie les trois écritures **avant** le nettoyage, avec les
trois notifications fournisseur effectivement reçues. Le premier essai n’est pas
utilisé comme preuve d’une comptabilisation complète des trois factures mensuelles.

## Contrôles techniques et visuels

- TypeScript, ESLint et **343 tests unitaires** réussis sur `5123142`.
- PostgreSQL local : **231 tests d’intégration** réussis, avec contrôle d’accès,
  factures étrangères, notifications concurrentes et absence de double recette.
- GitHub Actions sur `5123142` : 343 tests unitaires, 231 tests PostgreSQL,
  232 parcours Chromium et 26 parcours Firefox/WebKit réussis (run `46841238132`).
  Le TEST public isolé et le contrôle de dépendances ont également réussi.
- Le test de concurrence échouait avant la correction ; les deux notifications
  sont maintenant acceptées après libération du verrou, pour une seule recette.
- Écran d’abonnement contrôlé à 320, 390, 768 et 1 440 px : aucun débordement constaté.
  Billet, PDF, annulation et portail Stripe ont également été parcourus dans le navigateur.
- Les journaux sont consultés par déploiement et par fenêtre horaire. Les refus
  d’accès du navigateur participant sans session organisateur sont distingués des
  erreurs financières ; les premiers conflits de verrou ne sont pas masqués.
- Le passage automatique du **2 décembre à 05:32 UTC** est enregistré `SUCCEEDED`.
  Il n’avait aucune tâche éligible à traiter. Les 17 anciennes tâches de TEST restent
  identifiées ; elles n’ont pas été consommées par les essais de cette organisation.

La compilation hébergée contrôle aussi les 31 migrations et les droits du rôle SQL
applicatif limité. Les clés serveur n’ont pas été téléchargées pour exécuter ces essais.
Le [bilan de préparation](PREPARATION-LANCEMENT-2026-12-02.md) conserve les autres
preuves déjà obtenues : restauration locale, renvoi autonome des billets et surveillance.

## Limites avant ouverture commerciale

1. **Fiscalité :** catégorie SaaS utilisé en ligne confirmée, produits TEST configurés
   avec `txcd_10103001` et prix inclusifs. Aucune inscription fiscale enregistrée :
   `not_collecting` confirme l’absence de collecte, pas une dispense de TVA validée.
   Régime, immatriculations et tests de TVA applicable restent à compléter.
2. **Connect externe :** le parcours OAuth d’un véritable organisateur, son compte,
   ses versements et sa fiscalité ne sont pas déclarés validés. Le client OAuth Connect
   reste à configurer ; les réservations de cette passe utilisent la plateforme de TEST.
3. **Production :** coordonnées professionnelles et bancaires, stockage objet privé,
   séparation des données, sauvegardes hébergées et répétition de restauration réelle
   restent nécessaires. Les réservations et recettes fictives ne deviennent pas du réel.
4. **Déploiement :** la liaison Git native du projet Vercel reste à terminer dans
   [ses paramètres Git](https://vercel.com/elis-projects-ddf0bd9d/saas-booking/settings/git).
   La PR de cette passe est [#47](https://github.com/sasaelie/SaaS-booking/pull/47).

Références : [tests Billing](https://docs.stripe.com/billing/testing),
[horloges de TEST](https://docs.stripe.com/billing/testing/test-clocks/api-advanced-usage),
[Checkout et Tax](https://docs.stripe.com/tax/checkout/page),
[collecte des numéros fiscaux](https://docs.stripe.com/tax/checkout/tax-ids),
[mise en place de Stripe Tax](https://docs.stripe.com/tax/set-up).

## Clôture de l’accès privé

- Deux horloges supprimées après réception de l’expiration ; aucun abonnement
  de cette passe ne reste actif.
- Trois notifications Stripe de TEST désactivées, URL canoniques `https://mtvc.be/api/webhooks/...`
  rétablies sans clé. Le catalogue TEST reste disponible pour les prochains essais.
- Clé Vercel révoquée sans remplacement. Sans connexion, l’ancien secret et l’ancien
  cookie redirigent tous vers la protection Vercel (`302`, `/sso-api`).
- Alias de QA remis sur la recette inactive pour Stripe. Réglages Preview rétablis :
  `STRIPE_TEST_ENABLED=false`, adresse de recette habituelle ; `PAYMENTS_ENABLED=false`
  et environnement `staging` conservés sur Preview et Production.
- Session du seul compte organisateur fictif créée pour cette passe révoquée,
  quatre profils de navigateur temporaires supprimés et fichiers privés nettoyés.
  Le compte administrateur du propriétaire et ses sessions ne sont pas modifiés.

Les corrections sont proposées dans la PR #47. Elles ne constituent pas une
autorisation d’ouverture commerciale ni d’activation des paiements réels.

## Essai complémentaire du premier organisateur sur la PR #48

Sur l’aperçu privé de la branche, un organisateur fictif s’est inscrit, a
validé son adresse à partir de l’e-mail reçu et a créé un cours à 27,50 €.
Le bouton « Activer mes paiements » a été contrôlé sur mobile et sur ordinateur.
La clé publique configurée pour cet aperçu correspond exactement à la dernière
clé de test fournie pour MTVC.

Au clic, l’API Stripe du compte MTVC a répondu HTTP 400 à la création du
premier compte de paiement. Un second essai sur le commit `3530a8a` avec le
même organisateur a confirmé le motif. Le diagnostic serveur a identifié
`connect_not_activated` (Connect doit être activé par la plateforme).
La base de test contient zéro réservation et zéro paiement pour cet organisateur.
Le billet et le remboursement de 27,50 € vérifiés plus haut concernent le parcours
payé sur le compte de la plateforme. L’encaissement, la commission, le
remboursement et le versement d’un organisateur externe restent à éprouver.

À ce stade, le compte **Mtvc** devait encore ouvrir Connect en mode test.
Le nouvel essai ci-dessous confirme que cette étape est terminée.
Il faut également contrôler la source des notifications. À la relecture chez
Stripe, les destinations de test créées pour les essais indiquaient `@self`
malgré la demande de recevoir les événements des comptes connectés.
Elles ont été désactivées. L’essai sera concluant après observation d’un événement
signé issu du compte organisateur sur `/api/webhooks/stripe-connect` et de
l’écriture correspondante dans MTVC.

Le parcours à reprendre est celui d’un organisateur puis d’un participant.
Activer le compte de test, réserver le cours, vérifier le prix et la commission,
recevoir le billet, annuler, vérifier le remboursement et rapprocher le versement
de test avec les écritures de l’administration.

Le cours fictif a été archivé et la session organisateur déconnectée. Les accès
anonyme et par l’ancien lien de partage ont tous deux renvoyé vers la connexion
Vercel après révocation. Les réglages généraux de recette ont été rétablis.
Le domaine public est resté sur sa version de test avec les débits réels désactivés.

[Activation Stripe Connect](https://dashboard.stripe.com/connect) ·
[Notifications des comptes connectés](https://docs.stripe.com/connect/webhooks) ·
[Correctifs de la PR #48](https://github.com/sasaelie/SaaS-booking/pull/48)

### Après activation de Connect sur MTVC

Le 2 décembre à 23 h 52 UTC, l’aperçu privé du correctif `89c5c32` a été essayé
sur le compte Stripe MTVC se terminant par `P5e9`. Un nouvel organisateur
a obtenu un compte de paiement et une session d’inscription depuis ses réglages.
Le formulaire Stripe intégré est apparu en français sur mobile. Son bouton
« Ajouter des informations » a ouvert la page sécurisée Stripe qui demande
l’adresse e-mail du représentant de l’organisateur en mode test.

Le premier organisateur, dont la tentative précédait l’activation de Connect,
recevait encore le refus initial. L’application consigne maintenant un refus
explicite de création par une plateforme inactive. Le clic suivant présente une
nouvelle demande à Stripe. Après une réponse réseau incertaine, l’application
réutilise la même demande pour éviter de créer deux comptes. Sur l’aperçu
corrigé, le premier organisateur a lui aussi obtenu le formulaire. Stripe
répertorie deux comptes distincts pour les deux organisations d’essai.

TypeScript, ESLint, 419 tests unitaires et 244 tests PostgreSQL ont réussi.
Les deux comptes d’essai attendent la fin de leur inscription. La commission,
le remboursement, les notifications signées du compte organisateur et le
versement direct restent à vérifier avec un compte habilité en mode test.
