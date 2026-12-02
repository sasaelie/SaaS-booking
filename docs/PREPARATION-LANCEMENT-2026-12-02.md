# Préparation du lancement — 2 décembre 2026

Cette note actualise les comptes rendus historiques. Les coordonnées professionnelles,
le régime TVA et les données bancaires restent à compléter par le propriétaire.
L’application reste en TEST : cette passe n’autorise pas les paiements réels.

## État des six étapes

| Étape | Réalisé et vérifié | Limite restante |
| --- | --- | --- |
| Billet et remboursement | Renvoi autonome par e-mail ; fermeture du navigateur puis récupération du même billet ; trois billets existants renvoyés depuis mtvc.be et livrés par Resend ; annulation organisateur et remboursement enregistré une fois dans le vrai worker local | Le prestataire de remboursement est contrôlé dans ce nouveau test local. Le nouvel essai intégré Stripe reste à faire. |
| Abonnements, Connect, Tax | Traitement de `invoice.payment_failed` et `invoice.paid`, resynchronisation depuis Stripe, dédoublonnage, refus des factures d’un compte connecté ou d’un autre client ; journal des incidents d’abonnement | Connect externe, transferts, cycle SaaS complet et Tax ne sont pas déclarés validés chez Stripe. |
| Entreprise et facturation | Écrans existants vérifiés dans la suite navigateur ; brouillon/publication séparés ; emplacement Peppol conservé | Coordonnées, régime TVA et prestataire Peppol à choisir ; aucune identité fiscale inventée. |
| Données et exploitation | Migrations 030 et 031 appliquées au schéma privé `booking` et empreintes vérifiées ; répétition de restauration locale réussie | Base de production propre, sauvegardes hébergées automatiques et stockage objet privé à raccorder avant ouverture. |
| Surveillance | Alerte administrateur de TEST livrée ; journal enrichi ; contrôle HTTP horaire actif dans GitHub Actions et première exécution externe réussie | Le premier passage de l’ordonnanceur applicatif après ajout du journal reste à observer ; il est planifié à 05 h UTC. |
| Déploiement automatique | Vérifications CI conservées ; script de disponibilité réellement exécuté contre `mtvc.be` | Le projet Vercel existant n’est pas relié au dépôt Git. La liaison native doit être terminée dans ses paramètres Git. |

## Modifications de code

- `RequestTicketRecoveryUseCase` valide l’adresse et applique deux quotas indépendants.
  Les clés de quota sont hachées par l’adaptateur existant. La réponse HTTP ne contient
  ni code de billet, ni identifiant de réservation, ni indication d’existence du compte.
- Le dépôt de récupération sélectionne au maximum trois prochains billets confirmés,
  avec leur organisation exacte. Les réservations anonymisées, séances terminées ou
  annulées et accès fermés/révoqués sont exclus. Un index partiel couvre l’adresse normalisée.
- Les renvois réutilisent les messages de confirmation, liens personnels et tâches durables
  existants. Quotas : trois demandes par adresse et douze par source par jour, plafond
  global de cent billets par heure. Les envois sont dédoublonnés par billet et tranche
  de dix minutes ; les demandes supprimées par quota reçoivent la même réponse générique.
- Le worker immédiat est limité aux renvois concernés : il ne consomme pas les anciennes
  confirmations ou tâches d’une autre organisation. Les échecs restent dans la file de reprise.
- La démonstration publique reste sans e-mails : sa page explique cette limite et ne
  propose pas un formulaire qui prétendrait envoyer un billet fictif.
- Les fiches organisateur affichent désormais l’état du remboursement avec les couleurs
  déjà validées. Aucun nouveau menu ou bouton d’administration n’a été ajouté.
- Le nom de lien `retrouver-mon-billet` est réservé pour empêcher la publication
  d’une organisation à l’adresse de cette page de l’application. Aucun conflit existant
  n’a été trouvé dans la base hébergée lors de la vérification.
- Les factures d’abonnement rapprochent le client de la facture, celui de l’abonnement
  Stripe et l’organisation enregistrée avant de modifier l’accès. Un événement payé ne
  réactive pas arbitrairement un abonnement : son état actuel est relu chez Stripe.
- `check:availability` contrôle la page d’accueil, la connexion et le vrai widget avec
  délais, taille maximale de réponse et deux essais bornés. Aucun secret serveur dans GitHub.

## Preuves et journaux

- TypeScript, ESLint et 338 tests unitaires : réussis.
- PostgreSQL local : 229 tests d’intégration réussis, dont treize nouveaux cas sur les
  factures d’abonnement, le journal et la récupération des billets.
- GitHub Actions sur `88b794a` : 338 tests unitaires, 229 tests PostgreSQL,
  232 parcours Chromium, 26 parcours Firefox/WebKit et 6 essais du TEST public réussis,
  soit 831 exécutions. Compilation Next.js et contrôle des 88 manifestes réussis.
- Les trois nouveaux parcours couvrent la fermeture après confirmation, la récupération
  du même billet, l’absence de fuite pour une adresse inconnue et le remboursement unique.
- Après fusion de la PR #45, 16 affichages en ligne contrôlés entre 320 et 1 440 px :
  aucune erreur JavaScript ni débordement constaté. Le formulaire public a déclenché
  trois renvois dans la bonne organisation ; les trois e-mails sont livrés chez Resend.
- Une alerte administrateur de TEST a été livrée. Aucun nouveau paiement créé pour
  ces renvois. Le contrôle externe GitHub `Public availability` a réussi (run 46797803587).
- Journaux Vercel : aucune entrée `error`/`fatal` sur le déploiement vérifié
  `dpl_CBqqpx2unCTdRFZVzYQRWM8J73hK` entre 02:34 et 02:49 UTC. Ce constat est limité
  à cette fenêtre et ne remplace pas une observation en exploitation.
- Les 131 références locales de 83 documents de suivi ont été contrôlées sans lien manquant.
- Dépendances : contrôle `check:security` sans avis non revu à cette date.
- Restauration locale : 44 tables, 303 lignes, empreintes identiques, 237 contraintes,
  12 déclencheurs, RLS sur 44 tables ; factures émises immuables et clés étrangères vérifiées.
  Aucun export ou remplacement des données hébergées. Les droits applicatifs devront
  être reprovisionnés lors d’une restauration réelle.
- Supabase : aucune alerte de sécurité sur le schéma `booking` après les migrations.
  Trois informations « RLS sans politique » concernent des tables `public.tsu_watch_*`
  d’un autre usage ; elles n’ont pas été modifiées.

Les erreurs `UNAUTHORIZED`, `RATE_LIMITED` et les erreurs fournisseur injectées sont
attendues dans leurs tests négatifs. Les essais locaux n’utilisent aucune clé Stripe réelle
et ne prouvent pas, seuls, la livraison d’un e-mail par Resend. Cette livraison a été
contrôlée séparément sur les envois hébergés indiqués ci-dessus.

La file hébergée conserve 17 anciennes tâches de TEST (six confirmations, dix purges
de médias et un remboursement à examiner issu de l’essai d’échec). Leur présence
reste visible ; ces enregistrements ne sont pas des paiements de clients réels.

## Stripe et blocage de l’essai privé

Compte autorisé : **Mtvc, `acct_1UhvjBLlVTjMP5e9`, TEST uniquement**. Aucun appel de
cette passe ne concerne Tsu ou le site de vêtements. Les cinq paiements et remboursements
intégrés antérieurs restent documentés dans [leur relevé](VALIDATION-STRIPE-MTVC-2026-12-01.md).

Stripe Tax est actif avec une adresse de siège belge, mais aucune inscription fiscale
n’est enregistrée. Le régime TVA est en attente de confirmation. Ne pas créer une
immatriculation ou prétendre qu’une taxe est collectée sans cette information.

Les notifications Stripe de QA sont désactivées depuis la fin des essais précédents.
La création d’une nouvelle clé d’automatisation Vercel a été refusée par le contrôle
d’approbation automatique : il demande un accord actuel pour cet accès persistant aux
déploiements protégés. La question est posée au propriétaire. Aucun contournement,
aucune désactivation de protection et aucun nouveau paiement intégré en attente de cet accord.

## À préparer avant les paiements réels

1. Terminer l’essai privé Stripe : annulation depuis l’interface → remboursement
   fournisseur, fermeture après paiement, cycle SaaS et Connect externe.
2. Confirmer le régime TVA, les obligations et inscriptions applicables, les paramètres
   Tax et les prix d’abonnement. Tester les calculs avec les données fiscales confirmées.
3. Raccorder le stockage objet privé : le stockage PostgreSQL actuel est limité à la
   recette et 50 Mio. La validation d’environnement refuse ce mode en production réelle.
4. Choisir la séparation des données de production, sauvegardes, rétention et restauration.
   Ne pas transformer les réservations fictives en transactions réelles ni les supprimer
   automatiquement sans décision sur les données à conserver.
5. Connecter le dépôt existant à Vercel : [paramètres Git](https://vercel.com/elis-projects-ddf0bd9d/saas-booking/settings/git),
   dépôt `sasaelie/SaaS-booking`, branche de production `main`. Aucun second projet à créer.
6. Après validation manuelle du propriétaire, compléter les coordonnées/bancaires,
   raccorder Peppol si nécessaire et activer les paramètres réels dans une passe dédiée.

Le [guide de vérification manuelle](VERIFICATION-MANUELLE-LANCEMENT.md) permet de
contrôler l’expérience sans activer de paiements réels.
