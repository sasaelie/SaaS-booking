# Surveillance de l’application — 2 décembre 2026

> Actualisation du 2 décembre 2026 : voir [le compte rendu de préparation](PREPARATION-LANCEMENT-2026-12-02.md). Les états et nombres ci-dessous décrivent leur passe historique. La PR #43 est fusionnée et mtvc.be héberge désormais cette base en TEST.

## Accès et navigation

Administration → Suivi → Surveillance, puis « E-mails de l’application » pour les
envois. Les opérations en attente et l’historique administratif gardent leurs
adresses et restent dans le même groupe Suivi. Aucun menu participant n’est ajouté.

Le journal propose une recherche par nom d’organisation, une catégorie, un niveau,
une période de sept ou trente jours et une pagination serveur de 25 événements.
Les contrôles portent sur toutes les opérations encore ouvertes ; le filtre de
période s’applique au journal. Rouge : à traiter ; orange : à surveiller ; vert :
aucune anomalie détectée par le contrôle concerné.

## Contrôles et journal

- Passage réellement enregistré des traitements automatiques, passage interrompu,
  dernier échec ou absence de nouveau passage depuis trente heures.
- E-mails en erreur, remboursements à examiner, rapprochements financiers en échec.
- Tâches dont la prochaine exécution possible est dépassée de plus d’une heure.
- Montants Stripe confirmés incohérents et remboursements comptables hors limites.
- Échecs d’envoi des alertes administrateur et état de l’automatisation.

Le journal réutilise les réservations, les tâches durables et l’audit administratif.
Il ajoute les passages automatiques et les alertes. L’état d’une tâche à reprendre
correspond à son état courant ; sa date affichée est sa création ou sa clôture,
pas une date inventée pour chaque tentative. Les logs techniques Vercel restent
séparés. Ce module n’est pas une détection exhaustive d’intrusions.

Un e-mail avec référence de prestataire est présenté comme « envoi accepté ».
Cela ne certifie pas sa livraison dans la boîte du destinataire. Une tâche achevée
sans envoi effectif n’est pas présentée comme un e-mail envoyé.

## Recevoir les alertes dans sa boîte administrateur

Ouvrir « Alertes importantes par e-mail », choisir l’adresse privée de réception,
cocher l’activation et enregistrer. L’adresse du compte administrateur est proposée ;
laisser le champ vide la reprend également. Le réglage est désactivé à l’installation.
La boîte de réception des réponses n’est pas ajoutée : le périmètre validé est le
suivi des envois et des erreurs.

Après le passage des tâches, les anomalies critiques produisent un récapitulatif
contenant seulement les types et nombres d’anomalies, ainsi qu’un lien vers le suivi.
La réservation atomique d’une clé unique garantit au maximum un envoi par jour UTC,
y compris si plusieurs passages arrivent simultanément. Un envoi échoué reste
visible et ne lance pas de boucle d’e-mails. Les restrictions de destinataires du
mode TEST sont conservées.

Le cron existant `/api/jobs` reste quotidien à 05:00 UTC. Son authentification,
ses limites TEST et l’activation séparée des purges sont conservées. Une panne
complète de l’application ou de sa planification nécessite un contrôle externe ;
l’application arrêtée ne peut pas envoyer sa propre alerte. Ce raccordement reste
à faire. Les confirmations et rappels de réservation gardent leur circuit existant.

## Scripts de contrôle

| Commande | Contrôle |
| --- | --- |
| `npm run check:operations` | État opérationnel en lecture seule, sans envoyer d’e-mail ni réparer de données |
| `npm run check:security` | Avis de sécurité des dépendances et exceptions limitées dans le temps |
| `npm run check:database-role` | Absence de droits SQL élevés pour l’application |
| `npm run check:mail` | Configuration de l’envoi, sans envoi sauf option explicite existante |
| `npm run check:runtime-traces` | Fichiers réellement inclus dans les fonctions déployées |
| `npm run verify` | TypeScript, ESLint et tests unitaires |

Pour un lecteur JSON, utiliser `npm run --silent check:operations`. Code de sortie
0 : aucune anomalie critique détectée ; 1 : anomalie critique ; 2 : contrôle indisponible.
Les avertissements restent dans la sortie. Le script exige la configuration serveur
habituelle et ne transforme jamais une erreur de contrôle en état normal.

## Données et protection

Migration `029_platform_monitoring.sql` : passages, préférences privées et suivi des
alertes. Appliquée d’abord à PostgreSQL local puis à la base de TEST hébergée.
RLS activée, accès publics/organisateurs révoqués ; rôle serveur limité conservé.
Les lectures et modifications de l’administration vérifient le rôle opérateur et
la seconde authentification quand elle est activée. La modification des préférences
vérifie aussi l’origine, la session, la taille de requête et les quotas existants.

Aucun payload de tâche, code de billet, adresse de participant, clé ou erreur brute
du prestataire n’est affiché dans le journal. L’adresse de réception des alertes
reste visible uniquement dans les réglages administrateur. Les nouvelles traces
de passages achevés et d’alertes sont conservées pendant 90 jours ; la conservation
des données métier et des écritures comptables n’est pas modifiée.

Les échecs du nouveau témoin de passage ne bloquent pas les traitements métier.
Un passage disparu reste signalé comme inconnu ou à vérifier.

## Vérification

- TypeScript/ESLint et 335 tests unitaires validés.
- Suite PostgreSQL complète de 214 tests, puis deux cas supplémentaires validés
  avec les huit tests dédiés à la surveillance : 216 tests distincts au total.
- Huit parcours existants d’administration et trois nouveaux parcours navigateur validés.
- Contrôle visuel mobile/ordinateur et absence de débordement à 320, 390, 768 et 1280 px.
- Tests de rôle, seconde authentification, origine étrangère, pagination,
  confidentialité, envoi concurrent et échec du prestataire.
- Dépendance minimatch corrigée en 11.0.8 ; contrôle de sécurité sans exception.

Les captures emploient des données fictives de volume et d’erreur ; leurs compteurs
ne décrivent pas l’état réel de la plateforme hébergée. Aucun paiement réel activé.
La fusion et l’ouverture commerciale restent soumises à la validation du propriétaire.

## Revue visuelle avant fusion

Le 2 décembre, 32 pages ont été parcourues à 320, 390, 768 et 1440 px :
administration, organisateur, catalogue, réservation et pages publiques.
Les captures mobile et ordinateur ont été inspectées ; les 128 contrôles de largeur
n’ont détecté aucun débordement horizontal ni erreur JavaScript.
Les états vides du journal, les alertes dépliées, le détail d’une séance avec son
horaire, les formulaires de compte et le parcours participant jusqu’au billet ont
été vérifiés séparément. Les données restent fictives, dans PostgreSQL local.

Une correction CSS rétablit le marqueur natif d’ouverture des réglages d’alerte,
masqué par `display: flex`. Ouverture et fermeture au clavier vérifiées ; aucun
changement du fonctionnement métier. Compilation et vérification du code relancées.
La revue des captures utilise Chromium ; elle ne remplace pas un essai sur téléphone
Xiaomi ou iPhone physique. Aucun défaut visuel bloquant constaté sur ce périmètre.

Référence de conception :
https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
