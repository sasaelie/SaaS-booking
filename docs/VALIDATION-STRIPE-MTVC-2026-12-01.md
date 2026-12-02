# Validation intégrée Stripe MTVC — 1er décembre 2026

> Actualisation du 2 décembre 2026 : voir [le compte rendu de préparation](PREPARATION-LANCEMENT-2026-12-02.md). Les états et nombres ci-dessous décrivent leur passe historique. La PR #43 est fusionnée et mtvc.be héberge désormais cette base en TEST.

Cette note clôt la passe interrompue par l'indisponibilité de l'environnement Cloud.
Source applicative vérifiée : `b2bfbf9decfcbf90f1124b4d5411d402f3d7f843`.
Branche : `fix/production-payment-verification`, PR #43, non fusionnée.
Les notes préparatoires locales non poussées ne constituent pas le compte rendu final.

## Périmètre exact

- Compte Stripe `Mtvc`, `acct_1UhvjBLlVTjMP5e9`, TEST uniquement.
- Aucun compte du site de vêtements utilisé dans cette passe.
- Organisation QA distincte, propriétaire fictif sans rôle administrateur de plateforme.
- Compte QA préactivé : l'inscription avec e-mail fictif a rencontré la restriction
  de destinataires de TEST. L'inscription avec livraison d'e-mail n'est donc pas validée ici.
- Organisation et activité créées dans l'interface organisateur ; accès Pro offert et
  encaissement plateforme configurés comme fixtures limitées à cette organisation.
- Activité fictive à 27,50 EUR, séance du 8 décembre 2026, capacité huit places.
- Les réservations ont été ouvertes par un participant anonyme, sans compte organisateur.
- Ceci ne valide ni l'onboarding Connect d'un organisateur externe ni ses transferts.

## Résultats constatés

| Vérification | Résultat et limite |
| --- | --- |
| Tarif organisateur vers paiement | 2 750 centimes dans l'activité, le parcours de réservation, Checkout et la réservation payée |
| Paiement accepté | Checkout créé par l'application, paiement Stripe réussi, réservation CONFIRMED |
| Refus de carte | Refus affiché dans Checkout ; réservation encore PENDING_PAYMENT, montant payé nul |
| Nouvel essai | Même Checkout ensuite payé avec succès ; réservation confirmée |
| Authentification bancaire | Challenge Stripe 3D Secure de TEST accompli, paiement et réservation confirmés |
| Notifications signées | De vrais événements Stripe ont confirmé les réservations dans PostgreSQL |
| Confirmation e-mail | Cinq confirmations, chacune livrée à la boîte du propriétaire déjà autorisée pour les essais |
| Remboursement partiel puis total | 750 puis 2 000 centimes, remboursements réussis ; rapprochement à 2 750 centimes, deux écritures inverses distinctes |
| Remboursement différé | État Stripe pending observé, puis succeeded ; montant rapproché à 2 750 centimes |
| Échec après succès initial | État Stripe succeeded puis failed ; réservation signalée PENDING pour suivi, tâche portant refundStatus FAILED et référence conservée |
| Absence de deuxième remboursement | Après réexécution du worker : un seul objet de remboursement pour ce paiement, aucun nouveau débit de remboursement |
| Worker isolé | 13 traitements terminés dans un premier passage, puis quatre terminés et un différé dans le second, uniquement pour l'organisation QA |

Les remboursements de cette passe ont été initiés via l'API Stripe, puis reçus et
rapprochés par l'application. Ce résultat ne valide pas encore le bouton d'annulation
organisateur de bout en bout. Le cas différé échoué reste volontairement à examiner :
le système ne transforme pas un échec en remboursement réussi et n'en crée pas un autre.

Les frais Stripe rapprochés sont les valeurs du prestataire. Le prix public n'a pas été
remplacé par zéro. Aucun paiement réel, inscription fiscale, produit ou abonnement
commercial n'a été créé dans cette passe.

## Modification de code et contrôles

Le moteur existant accepte désormais un filtre facultatif `organizationId` pour
`runBatch`. Le filtre s'applique aussi à la programmation des rappels.
La commande serveur `scripts/run-organization-test-jobs.ts` :
- exige le mode staging avec Stripe TEST actif et les paiements réels désactivés ;
- vérifie le compte Stripe attendu ;
- vérifie ensemble l'identifiant et le slug de l'organisation ;
- utilise le même handler et le même runner que l'application, sans nouvelle API publique.

Deux tests PostgreSQL prouvent que les tâches financières et les rappels des autres
organisations restent intacts. Le comportement global existant est conservé.

Contrôles exécutés après cette modification :
- `npm run verify` : TypeScript, ESLint, 329 tests unitaires réussis ;
- suite PostgreSQL complète : 208 tests réussis ;
- compilation Vercel réussie, contrôles du rôle SQL limité réussis ;
- deux exécutions réelles du worker avec les secrets conservés côté Vercel.

Le précédent résultat CI de 793 tests concernait un commit antérieur ; il ne constitue
pas une nouvelle exécution des navigateurs sur ce commit.

## Rendu et parcours encore incomplets

Le calendrier participant et Checkout ont été capturés à 390 px ; le tarif et la
mise en page de Checkout ont été inspectés. Une vérification visuelle exhaustive,
toutes tailles et tous parcours de retour, n'est pas déclarée réussie.

Après le redémarrage, les requêtes du navigateur et du shell ont reçu des erreurs
réseau également sur des sites neutres. L'environnement Cloud est ensuite devenu
indisponible. L'essai de création d'une seconde activité n'a pas abouti.

À reprendre :
- fermeture du navigateur avant chargement du billet puis récupération indépendante ;
- annulation depuis l'interface organisateur et remboursement automatique complet ;
- répétition de notifications, cas asynchrones et retours intégré/autonome ;
- contrôle visuel des billets, PDF, annulations et remboursements sur mobile/ordinateur ;
- souscriptions, renouvellements, impayés et résiliation dans le compte MTVC ;
- onboarding Connect et circulation effective vers un organisateur de TEST.

## Configuration et arrêt contrôlé de QA

La clé d'automatisation Vercel a été créée après autorisation explicite de sa portée
sur les aperçus du projet et de l'absence d'expiration automatique.
Elle a permis aux notifications Stripe d'atteindre la QA privée.
La protection Vercel, la connexion applicative et les signatures Stripe sont restées exigées.

À la fin de cette passe :
- clé d'automatisation révoquée, réponse Vercel relue : aucun bypass conservé ;
- trois endpoints Stripe TEST désactivés et remis sur leurs chemins canoniques mtvc.be,
  sans jeton dans leurs URLs ;
- `STRIPE_TEST_ENABLED=false` pour les prochains aperçus ;
- URL de base Preview rétablie sur la recette habituelle ;
- alias QA remis sur l'aperçu antérieur avec Stripe TEST inactif ;
- secrets Stripe de TEST/signatures conservés dans Vercel Preview uniquement ;
- `PAYMENTS_ENABLED=false` et `APP_ENVIRONMENT=staging` conservés ;
- déploiement public mtvc.be inchangé : `dpl_DTZ8hdfsyhb2YqpywUUGVgDGMnok`,
  source `b16e0db66cffe1b3fb8459e5a3253e243af25f3e`.

Les notifications de TEST devront être réactivées vers un aperçu accessible avant
une nouvelle passe de paiement ; les URLs canoniques seules ne sont pas une activation.

## Conditions avant ouverture réelle

Stripe Tax Settings est actif en Belgique, mais aucune inscription fiscale n'a été
retournée. Le régime TVA de MTVC, ses inscriptions et le vendeur fiscal des activités
doivent être confirmés. Les abonnements/frais MTVC et les activités des organisateurs
doivent conserver leur propre traitement fiscal et leur prix final publié.

Le plan Stripe reste en brouillon tant que ces choix ne sont pas renseignés.
Le webhook Billing a été désactivé pendant les essais : ses tarifs Stripe ne sont pas
encore configurés. Son refus initial était une erreur de configuration, pas une preuve
de rejet de signature. Il n'est pas déclaré opérationnel.

Les moyens de paiement réels, les tarifs d'abonnement, Connect, la fiscalité, les
tâches planifiées complètes et les derniers parcours visuels restent à valider.
Cette passe ne constitue pas une autorisation de fusion ou d'ouverture des paiements réels.

## Contrôle de sécurité détecté pendant cette passe

Le job GitHub Actions Security maintenance du commit applicatif a échoué sur
`npm run check:security`. Les trois identifiants non revus sont :
`GHSA-cf2h-pxjq-68xw`, `GHSA-c859-jr93-m5j4`, `GHSA-hqmv-qgp3-jx75`.
Les avis officiels portent sur minimatch ; le projet impose actuellement 11.0.5.
Les avis mis à jour le 1er décembre indiquent 11.0.8 comme version corrigée commune.

Mise à jour du 2 décembre : l'override et le lockfile utilisent maintenant 11.0.8.
L'installation, npm run verify et check:security ont été exécutés avec succès.
Cette correction reste dans la branche de travail jusqu'à validation de la fusion.
Aucune exception de sécurité n'a été ajoutée pour masquer ces alertes.
La présence d'une version concernée est vérifiée ; l'exploitabilité depuis les
entrées publiques du SaaS n'est pas affirmée sans revue des chemins et traces déployés.

L'environnement Cloud a ensuite été rétabli ; le verrou de dépendances est validé.
Le pipeline Verify du commit applicatif a validé les étapes TypeScript, ESLint,
unitaires, PostgreSQL, rôle SQL et compilation, puis a été remplacé par la nouvelle
exécution du commit documentaire pendant l'installation des navigateurs.
Aucun succès de cette suite navigateur n'est revendiqué pour ce commit.

Sources :
- https://github.com/advisories/GHSA-cf2h-pxjq-68xw
- https://github.com/advisories/GHSA-c859-jr93-m5j4
- https://github.com/advisories/GHSA-hqmv-qgp3-jx75

## Références

- https://docs.stripe.com/testing
- https://docs.stripe.com/checkout/fulfillment
- https://docs.stripe.com/tax/set-up
- https://vercel.com/docs/deployment-protection/automated-agent-access
