> Note préparatoire historique : les états ci-dessous décrivent le travail avant
> les essais intégrés. La conclusion à jour se trouve dans
> [la validation MTVC](VALIDATION-STRIPE-MTVC-2026-12-01.md) et
> [la surveillance administrateur](SURVEILLANCE-ADMINISTRATION.md).

# Revue préparatoire Stripe — MTVC

Revue du 1er décembre 2026 sur `d7f9399`, avant nouvelle modification applicative.
Contexte fourni : https://mtvc.be/, vente d'outils numériques, Payments et Tax.
Le produit existant est le SaaS de réservation : abonnements organisateurs,
frais de plateforme et paiements des participants constituent des flux distincts.

## État de la connexion et du planificateur

Le plugin Stripe et `stripe_implementation_planner` sont disponibles dans cette
session ; aucune installation Claude ni commande de repli n'est nécessaire.
Après l'autorisation confirmée par le propriétaire, le compte `Mtvc` est visible :
`acct_1UhvjBLlVTjMP5e9`, `livemode=false`, correspondant au nom de sa capture.
L'autre accès `environnement de test Mtvc`, `acct_1UgsOfLIjVH98bQw`, est distinct
et n'est pas utilisé dans cette passe. Les comptes de vêtements restent exclus.
Le planificateur a été appelé puis affiné, référence
`iguide_61VrL4ThbeWv3kphi41LlVTjMP5e9`. Le projet de plan couvre maintenant
Checkout, les abonnements et leur fiscalité, ainsi que Connect.

Cette revue s'appuie sur le code et les guides officiels Payments, Billing,
Connect, Tax et Security. Le planificateur est encore au statut `draft` : le régime
TVA et le vendeur des activités doivent être confirmés avant de choisir ses
branches fiscales et de responsabilité. Aucun nouveau modèle de circulation des
fonds, de facturation ou d'onboarding n'est accepté automatiquement.
Le lien de connexion a été fourni dans la conversation ; il n'est pas conservé
dans Git. Aucune clé ne doit être transmise dans la conversation.

## État constaté dans le bon compte MTVC

- Compte belge, paiements et versements autorisés en TEST, aucun champ actuellement
  exigé dans `requirements.currently_due` au contrôle. Aucun passage en réel.
- Tax Settings : `active`, pays du siège BE, code fiscal par défaut `txcd_10103101`,
  comportement `inferred_by_currency`. Ce défaut n'est pas validé pour les activités.
- Aucune inscription fiscale retournée ; aucune collecte de TVA n'est validée.
- Trois endpoints de TEST sont désormais préparés et vérifiés désactivés :
  paiements `we_1UhzMBLlVTjMP5e9eTYitmID`, abonnements
  `we_1UhzMcLlVTjMP5e9SHachpfD`, comptes connectés `we_1UhzMmLlVTjMP5e9hJwVpjzP`.
  Leurs chemins sont `/api/webhooks/stripe`, `/api/webhooks/billing` et
  `/api/webhooks/stripe-connect` sur `https://mtvc.be`. Version des événements
  `2026-08-26.dahlia`, identique à celle du SDK existant 22.6.2.
- `STRIPE_SECRET_KEY` a été vérifiée depuis un aperçu privé Vercel : clé de TEST,
  identité du compte MTVC attendue, compilation réussie, aucun paiement effectué.
- Les trois secrets de signature sont enregistrés comme Secrets Vercel en Preview
  uniquement : `STRIPE_WEBHOOK_SECRET`, `STRIPE_SAAS_WEBHOOK_SECRET` et
  `STRIPE_CONNECT_WEBHOOK_SECRET`. Aucun de leurs contenus n'est conservé ici.
- `PAYMENTS_ENABLED=false` et `APP_ENVIRONMENT=staging` sont conservés.
  `STRIPE_TEST_ENABLED` n'est pas activé avant vérification de la livraison.
- Portail Stripe de TEST configuré et relu : `bpc_1UhzPfLlVTjMP5e9r6NBwVP1`,
  actif et défini par défaut. Historique des factures, mise à jour des coordonnées
  de facturation et du moyen de paiement, résiliation en fin de période activés.
  Aucun changement de formule ou prorata automatique n'est ajouté.
- Aucune création de paiement, inscription fiscale, produit ou abonnement dans
  cette passe. Les seuls objets configurés sont les notifications et le portail
  de TEST, ainsi que leurs secrets serveur. Aucun paiement réel n'est activé.

## Livraison privée : autorisation encore requise

Un alias privé de QA a été préparé. Les requêtes POST testées avec le lien de
partage expirant ne conviennent pas aux notifications Stripe : refus 401 avec
le paramètre d'automatisation, redirection 307 avec `_vercel_share`.
Le lien temporaire inutilisé a été révoqué ; aucune protection n'est désactivée.

La méthode documentée par Vercel pour les webhooks protégés utilise une clé
d'automatisation du projet dans `x-vercel-protection-bypass`. Le contrôle
automatique d'approbation a refusé sa création : portée sur tous les déploiements
protégés du projet et absence d'expiration automatique, alors que l'accord
précédent portait sur un lien temporaire de 23 heures. Aucune autre méthode
n'a servi à contourner ce refus. Une autorisation explicite de cette portée,
avec révocation après les essais, est nécessaire avant de poursuivre cette voie.
Les connexions et signatures de l'application doivent rester exigées.

Les endpoints restent désactivés et les tests de paiement depuis l'application
ne sont pas déclarés réussis. Les produits et tarifs Stripe ne sont pas créés
avant confirmation du régime TVA, demandée au propriétaire. Les montants
existants du code et les prix des activités ne sont pas modifiés.

Référence : https://vercel.com/docs/deployment-protection/automated-agent-access

## Éléments existants à conserver

- `src/adapters/payments/stripe-checkout.ts`, `checkoutParameters` : Checkout
  hébergé avec tarif en centimes et quantité d'une place.
- `src/adapters/payments/stripe-payment.adapter.ts`, `initiatePayment` : clé
  d'idempotence liée à la réservation et compte de débit selon le modèle existant.
- Même adaptateur, `parseEvent` : confirmation seulement pour une session de
  paiement payée, sur `completed` ou `async_payment_succeeded`.
- `src/adapters/payments/stripe-webhook.ts`, `verifyStripeEvent` : signature
  Stripe et concordance du mode TEST/réel vérifiées avant traitement.
- `src/adapters/db/payment/verify.ts`, `matchesBooking` : comparaison du montant,
  de la devise, du compte et de la référence Checkout avec la réservation.
- `src/adapters/db/payment/confirm.ts`, `confirmBooking` : confirmation et mise
  en file de l'e-mail dans la transaction ; l'envoi ne dépend pas de la page retour.
- `src/adapters/payments/stripe-refund.ts`, `refundStripePayment` : remboursements
  idempotents, références persistées et relecture d'un remboursement déjà créé.
- `src/adapters/payments/saas/checkout.ts` : abonnement et portail de facturation
  existants. `saas/webhook.ts` vérifie les événements et les doublons.
- `src/adapters/payments/stripe-connect.adapter.ts` : connexion des comptes des
  organisateurs et validation du paramètre OAuth `state` via `connect-state.ts`.

Ces contrôles de code ne prouvent pas le raccordement des services de MTVC.

## Écarts et décisions avant implémentation

| Sujet | Constat vérifié | Suite proposée |
| --- | --- | --- |
| Tax des activités | Aucun `automatic_tax`, `tax_code` ou `tax_behavior` dans `checkoutParameters` | Définir le responsable fiscal, la classification et les inscriptions du vendeur avant activation |
| Tax des abonnements | `saas/checkout.ts`, `createCheckout`, collecte une adresse mais n'active pas Tax | Prévoir Tax pour les abonnements MTVC, avec les paramètres de l'entreprise et le traitement B2B à confirmer |
| Prix final participant | `matchesBooking` exige le montant exact enregistré | Conserver le TTC publié et une ventilation fiscale cohérente ; éviter un ajout automatique au montant attendu |
| Comptabilité | `saas/invoice.ts` enregistre `invoice.amount_paid` dans le journal | Préparer la ventilation HT/TVA/TTC pour les exports sans dupliquer les factures originales Stripe |
| Moyens de paiement | `stripe-checkout.ts` fixe `payment_method_types` à carte/Bancontact | Étudier la sélection dynamique Stripe, en testant les moyens différés et leurs échecs avant activation |
| Échecs différés | `parseEvent` ignore les événements autres que les deux succès ; `billingEvent` traite Checkout et le cycle de souscription, pas `invoice.payment_failed` | Vérifier les transitions et notifications nécessaires, sans délivrer d'accès ni billet à un paiement impayé |

Le code gère déjà le paiement direct et le paiement avec transfert organisateur.
Ne pas choisir un autre modèle de circulation des fonds par défaut pendant cette
revue. Le planificateur devra comparer le modèle retenu aux exigences MTVC.
Pour les activités des organisateurs, le vendeur fiscal reste à confirmer ; les
inscriptions fiscales de MTVC ne doivent pas être appliquées indistinctement.
Une description « outils numériques » ne suffit pas à classer fiscalement tous
les cours, événements et prestations des organisateurs.

## Ordre de réalisation proposé

1. Accès confirmé au compte MTVC ci-dessus en TEST ; garder ce périmètre et ne
   pas utiliser les comptes du site de vêtements.
2. Terminer le projet de plan du plugin à partir du contexte complet du SaaS,
   Payments et Tax, ainsi que Billing/Connect pour les flux déjà présents.
   Résoudre les décisions fiscales et ne finaliser qu'après confirmation de l'outil.
3. Lire les paramètres Tax existants du bon compte sans les écraser ; confirmer
   l'entreprise émettrice, ses obligations, ses inscriptions et les produits.
   Distinguer sa fiscalité de celle des activités vendues par les organisateurs.
4. Enregistrer une clé de TEST à droits limités dans les variables sensibles
   Preview de Vercel ; contrôler le compte effectivement associé à cette clé.
5. Configurer les webhooks nécessaires, vérifier leur accessibilité et leur
   signature. Les protections d'aperçu Vercel ne doivent pas bloquer Stripe.
6. Étendre les ports, validations et adaptateurs existants pour Tax. Conserver
   les prix publiés et les interfaces validées, sans second moteur de réservation.
7. Tester le parcours complet, puis rendre le résultat et les écarts vérifiables
   avant toute activation de paiements réels.

## Preuves attendues avant validation

- Compte MTVC confirmé et preuve que la clé serveur appartient à son TEST.
- Paramètres Tax et inscriptions lus dans le bon compte. Un calcul en bac à sable
  doit expliquer son `taxability_reason` ; zéro taxe n'est pas une preuve suffisante.
  Ne pas inventer une inscription fiscale ou changer le code produit pour obtenir
  artificiellement de la TVA.
- Réservation au tarif publié, paiement réussi, refus, 3D Secure et nouvel essai.
- Montant final identique dans le catalogue, Checkout, billet et journal.
- Fermeture de la page après paiement : réservation et billet envoyés une fois.
- Notifications répétées, tardives et dans le mauvais mode correctement traitées.
- Remboursements partiel, total, différé et refusé, avec état financier et fiscal
  cohérent selon les objets réellement créés dans Stripe.
- Abonnement organisateur : activation après paiement, renouvellement, impayé,
  résiliation et facture originale ; scénarios exécutés dans le TEST de MTVC.
- Vérification mobile/ordinateur de Checkout et du retour autonome/intégré.

## Références officielles utilisées

- Checkout et livraison : https://docs.stripe.com/checkout/fulfillment
- Moyens dynamiques : https://docs.stripe.com/payments/payment-methods/dynamic-payment-methods
- Tax : https://docs.stripe.com/tax/set-up
- Tax et Connect : https://docs.stripe.com/tax/connect
- Tax et abonnements : https://docs.stripe.com/billing/taxes/collect-taxes
- Notifications des abonnements : https://docs.stripe.com/billing/subscriptions/webhooks
- Clés à droits limités : https://docs.stripe.com/keys#manage-your-api-keys
- Configuration MCP : https://docs.stripe.com/mcp
