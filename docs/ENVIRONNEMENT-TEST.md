# Environnement de test sans paiement réel

> Actualisation du 2 décembre 2026 : voir [le compte rendu de préparation](PREPARATION-LANCEMENT-2026-12-02.md). Les états et nombres ci-dessous décrivent leur passe historique. La PR #43 est fusionnée et mtvc.be héberge désormais cette base en TEST.

Branche `feat/staging-environment`, issue de `main` après fusion de la PR 3. L’objectif est de tester le vrai moteur, les comptes, les activités et la gestion des inscriptions sans attendre les prestataires de paiement. **L’application est maintenant déployée en Preview protégée** : voir [RECETTE-EN-LIGNE.md](RECETTE-EN-LIGNE.md) pour l’adresse, les vérifications et les limites restantes.

## Réalisé

- Configuration explicite `APP_ENVIRONMENT=staging` et `PAYMENTS_ENABLED=false`. Une configuration staging autorisant les paiements est rejetée.
- Bandeau de recette sur les pages ; Stripe et Mollie clairement désactivés, sans faux statut « connecté ».
- Blocage serveur des paiements Stripe, remboursements, OAuth et abonnements, même en présence accidentelle d’une clé réelle. Les paramètres ne proposent plus les boutons de connexion/facturation dans ce mode.
- Les activités sans paiement en ligne restent testables. L’administrateur peut accorder un accès offert, par le parcours existant et journalisé ; aucune activation automatique de privilèges.
- Compatibilité du client S3 avec les endpoints personnalisés utilisant des chemins de bucket, dont Supabase Storage.
- Contrôle `npm run check:storage` : création d’une image isolée sous `diagnostics/`, lecture signée, refus d’accès sans signature, suppression et vérification de disparition. Il est limité à la recette. Ce contrôle nécessite les vrais paramètres du bucket et n’a pas encore été validé sur le stockage hébergé.
- Variables Preview préparées dans Vercel pour désactiver les paiements. Aucune clé de paiement ajoutée.

Le mode recette ne simule pas un encaissement Stripe/Mollie. La simulation des prestataires dans les tests automatisés ne constitue pas une connexion à leurs environnements de test officiels.

Contrôles locaux réussis : TypeScript et ESLint, 41 tests unitaires, 41 tests PostgreSQL, compilation Next.js en mode staging et dix parcours Chromium. Le dernier contrôle vérifie le bandeau et l’absence de boutons de connexion Stripe et de souscription payante. Les tests unitaires vérifient aussi qu’aucun SDK Stripe ne démarre lorsque les paiements sont désactivés. Ces résultats ne certifient pas les connexions hébergées encore manquantes.

## Paramètres de connexion — saisir uniquement dans les paramètres sécurisés

[Paramètres Vercel du projet](https://vercel.com/elis-projects-ddf0bd9d/saas-booking/settings/environment-variables). Choisir **Preview**, jamais Production pour cette recette.

| Paramètre | Provenance |
| --- | --- |
| `DATABASE_URL` | Supabase → Connect → Session pooler, port 5432, mot de passe et TLS avec vérification complète. Les clés publiques Supabase ne remplacent pas cette URL. |
| `NEXT_PUBLIC_APP_URL` | Adresse HTTPS stable de la recette, fixée avec l’hébergement. |
| `RESEND_API_KEY`, `MAIL_FROM` | Compte Resend et adresse d’envoi autorisée. Pour tester avec plusieurs destinataires, vérifier le domaine d’expédition. |
| `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET` | Supabase Storage → configuration S3, bucket **privé** dédié à la recette. Copier les valeurs du projet. |
| `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Identifiants S3 serveur dédiés à ce stockage de recette. |

`DATABASE_SCHEMA=booking`, les secrets HMAC, Better Auth et de tâches, et les deux réglages staging/paiements sont déjà préparés en Preview. Ne pas copier les secrets dans Git, les captures ou le chat.

Mise à jour : `DATABASE_URL` a été renseignée par le propriétaire comme Secret Preview. Un diagnostic Vercel a réussi une connexion TLS avec vérification du certificat et du nom d’hôte et a lu les neuf migrations de `booking.schema_migrations`. Le déploiement de diagnostic `dpl_CG3V3D67KmrZSDvcSohP9AiTgcSB` est READY en Preview ; il contient uniquement une page de diagnostic, **pas l’application complète**. Aucune écriture SQL n’a été réalisée par ce contrôle.

Le certificat public officiel Supabase Root 2021 CA est configuré via `DATABASE_SSL_CA` en Preview. Source : https://supabase-downloads.s3.amazonaws.com/prod/ssl/prod-ca-2021.crt ; empreinte SHA-256 : `807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA`. L’application et les scripts appliquent désormais TLS strict aux hôtes Supabase ; un `sslmode=disable` présent dans l’URL ne peut pas désactiver cette vérification. Le certificat est public ; il ne contient pas de mot de passe.

Le compte Resend connecté ne comporte encore aucun domaine ni clé applicative au moment du contrôle. Les identifiants S3, l’expéditeur et l’ordonnanceur restent à préparer ; les parcours complets hébergés ne sont pas encore validés.

L’e-mail de vérification reste obligatoire. Aucun lien de validation, mot de passe ou faux compte privilégié n’est exposé pour contourner la messagerie manquante.

## Hébergement

Le propriétaire demande maintenant une recette accessible pour tester, puis une mise en service payante plus tard. Le projet Vercel séparé existe avec une Preview de diagnostic SQL ; la recette complète de l’application attend les raccordements restants ci-dessus.

La [règle officielle Vercel](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage) réserve Hobby à l’usage personnel non commercial et définit l’usage commercial par la finalité de gain financier du déploiement. Elle n’accorde pas d’exception explicite au test privé d’un futur SaaS commercial. Confirmer l’éligibilité de cet usage auprès de Vercel ou choisir une offre adaptée avant publication. Aucune souscription payante n’est activée automatiquement.

## Vérification avant ouverture de la recette

1. `npm run check:deployment` : présence des paramètres et empreintes des migrations, sans écriture SQL.
2. `npm run check:storage` : vérifier les permissions et la suppression du vrai stockage de recette. Le script retire son fichier en fin de contrôle ; en cas d’échec de suppression, vérifier le préfixe `diagnostics/`.
3. Inscription avec réception d’un vrai e-mail, validation et connexion, puis récupération du mot de passe. Attribuer ensuite le rôle plateforme au compte vérifié du propriétaire choisi explicitement.
4. Créer une organisation de test, accorder l’accès offert, publier une activité sans paiement et réserver une place ; vérifier confirmation, annulation et accès organisateur.
5. Configurer l’ordonnanceur pour appeler `POST /api/jobs` avec son secret, puis vérifier la livraison et les reprises des tâches. La présence de `CRON_SECRET` ne signifie pas qu’un ordonnanceur tourne.
6. Vérifier logo, arrière-plan et justificatif bancaire avec la vraie purge ; contrôle de l’iframe et du QR depuis un autre site.

Les tests destructifs restent réservés à la base locale `booking_test`, jamais à Supabase. Les preuves de recette hébergée seront consignées une fois ces parcours exécutés ; elles ne sont pas remplacées par les résultats locaux.

## Justificatifs et personnalisation — novembre 2026

La recette utilise maintenant `STORAGE_BACKEND=postgres` : vrais fichiers privés dans le schéma `booking`, migration 010, limite d’import de 4 MiB par image (depuis l’audit du 9 novembre) et quota global de 50 MiB. Ce backend est refusé hors staging. La production conserve l’adaptateur S3 ; `check:storage` reste le diagnostic S3. Le parcours PostgreSQL est vérifié par les tests d’intégration et navigateur.

Un participant utilise « Gérer ma réservation », choisit une image puis l’envoie. L’organisateur ouvre **Activités → Voir les inscrits → nom du participant → Consulter le justificatif**. La fiche contient les coordonnées, la séance, le statut et les actions de gestion. Le filtre par activité reste actif pendant la pagination. Le fichier est accessible par un lien signé de cinq minutes ; lorsque la suppression automatique est activée (valeur par défaut), confirmer ou refuser le virement supprime le fichier. Une capture seule ne constitue pas une confirmation bancaire : l’organisateur vérifie son compte avant de confirmer.

Les pages participant ont un fond mauve clair distinct du vert sauge de gestion, en conservant le verre et les textes foncés. La page de gestion comporte un retour à l’activité. **Apparence et réglages** regroupe les thèmes existants, le logo et l’image d’ambiance ; les images utilisent aussi le stockage privé de recette. Les couleurs d’organisation personnalisées restent prioritaires sur les pages publiques.

Le nom court demandé à la création d’un espace compose l’adresse publique de l’organisation (`/coucouture` par exemple). Il ne s’agit pas d’une adresse postale ni d’un achat de domaine.

Sécurité Supabase après migration 010 : RLS activée sur `private_files`, aucun droit pour `PUBLIC`, `anon` ou `authenticated`. Le diagnostic Supabase signale uniquement l’information « RLS Enabled No Policy », attendue pour un schéma privé réservé au serveur (accès client refusé par défaut) : https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy.

## Apparence indépendante et navigation

La migration 011 ajoute deux teintes optionnelles par organisation. Les réglages préexistants restent applicables tant qu’aucune teinte personnalisée n’est enregistrée. Seul le propriétaire peut enregistrer les couleurs ; les bornes 0–359 sont vérifiées par Zod et PostgreSQL.

**Apparence** (`/parametres`) contient le sélecteur Organisateur/Participants, le curseur accessible au clavier, un aperçu immédiat, l’enregistrement explicite et le retour aux couleurs par défaut. La base ivoire et la couleur du texte restent imposées. Le logo et la photo sont dans une section repliable. Les teintes sont appliquées à la console, au catalogue, aux pages d’activité et à la gestion de réservation.

**Réglages** (`/reglages`) regroupe l’identité, l’IBAN, les règles de suppression et les connexions de paiement. Le menu mobile affiche Retour, un titre non interactif et Menu. Les liens de navigation partagent un traitement uniforme et la page active possède un repère distinct ; les actions conservent les boutons de verre.

## Retour participant et distinction réservation / paiement

Les pages publiques du catalogue et d’activité affichent un retour explicite. Lorsqu’un membre de l’organisation ouvre le catalogue depuis Apparence (`?from=appearance`), ce contexte est conservé jusqu’à l’activité et le retour mène aux réglages d’apparence. Les visiteurs non membres ne voient pas de lien vers la console ; leur retour mène au catalogue, puis à l’accueil. L’autorisation est vérifiée côté serveur, sans utiliser le paramètre de provenance comme preuve d’accès.

La confirmation de réservation n’affiche plus le grand pictogramme de validation ni les étapes du formulaire terminé. Pour une activité payante en mode NONE, le résultat indique explicitement que le paiement n’a pas été encaissé en ligne et affiche le montant à régler auprès de l’organisateur. Une séance gratuite ou intégralement couverte par un code ne montre pas ce montant. Les instructions de virement et le paiement Stripe restent conditionnés à leur mode de paiement respectif ; aucune simulation d’encaissement n’est ajoutée.

## Photo et texte de l’encart de présentation

La photo importée via Apparence remplit désormais uniquement l’encart de présentation de l’activité, sur ordinateur comme sur téléphone. L’image est centrée et recadrée avec `object-fit: cover` ; le fond général de la page conserve son dégradé. Les fichiers déjà importés sont réutilisés via le contrat de stockage existant, sans nouvelle importation ni suppression.

Trois choix exclusifs (Blanc, Noir, Vert sapin) apparaissent sous « Texte de l’encart de présentation » dans la vue Participants de l’éditeur. Le même composant rend l’aperçu et l’encart réel. Le voile de contraste s’adapte au texte clair ou foncé. La couleur ne s’applique ni aux champs de réservation ni à la console. Les formes décoratives restent le rendu de repli lorsqu’aucune photo n’est définie.

Migration 012 additive : `story_text_tone`, enum validée par Zod et CHECK PostgreSQL, blanc par défaut. Les mises à jour qui omettent cette propriété conservent le choix existant ; seuls les propriétaires peuvent le modifier. Aucun privilège client ajouté au schéma privé.

La même photo et le même choix de texte s’appliquent aussi aux cartes du catalogue public. Le titre, la description et le tarif partagent le rendu de l’encart ; le bouton de réservation conserve un fond clair et son texte vert sapin. Sans photo, les cartes gardent leur présentation habituelle. Aucun nouveau réglage ni import supplémentaire n’est nécessaire.

## Partage TEST autonome depuis le compte organisateur

Dans Partager, une organisation non publiée voit « Activer mon partage TEST » et une confirmation explicite de publication de sa configuration (activités, horaires, prix et images). Aucun lien privé copiable n’est proposé pendant cette étape. Une fois activée, elle retrouve ses modes Sur mes réseaux sociaux / Sur mon site, avec le code correspondant à son propre identifiant et à l’origine publique.

La publication est enregistrée dans `booking_public_test.publication` et vérifiée en base, sans redéployer pour chaque nouvelle organisation. Le propriétaire active sa propre copie ; la commande exige une session, la même origine, une confirmation et une autorisation propriétaire contrôlée dans la transaction. Les comptes, membres, réservations, coordonnées des participants et mouvements réels ne sont jamais copiés. Les tarifs sont conservés ; les paiements et e-mails restent simulés/désactivés.

L’infrastructure `publication.sql` synchronise uniquement l’organisation concernée. `publication-upgrade.sql` permet aux politiques RLS de sélectionner plusieurs organisations explicitement publiées. Les fonctions restent SECURITY INVOKER avec search_path fixé et sans droit d’exécution pour le rôle public. Celui-ci ne peut ni publier une organisation ni modifier la liste des publications. Le contrôle des routes publiques refuse toujours les accès organisateur, administrateur et inscription ; les catalogues non publiés retournent 404.

Vérification reproductible : `tests/public-test/self-service.ts` pour consentement, propriété, deux publications indépendantes et synchronisation des prix ; `tests/publication/publication-self-service.spec.ts` (commande `npx playwright test --config playwright.publication.config.ts`) pour activation, copie du lien et du script et largeurs 320/390/768/1440. Les scénarios publics vérifient ensuite réservation, paiement simulé, billet, PDF, accès par code et retour au site hôte.

## Base de code destinée au lancement

`main` contient l’implémentation commune de l’application. La page publique et la version intégrée emploient le même `CatalogContent`, le même formulaire de réservation, le même calendrier partagé et les mêmes cas d’usage métier. Les projets Vercel exécutent ce code avec une configuration et des données adaptées à leur environnement. La séparation des essais sert à préserver les comptes et réservations privés ; les fonctionnalités validées continuent d’évoluer dans la branche principale jusqu’au lancement.

Les contrôles de taille de l’intégration attendent la confirmation `booking-widget:ready` avant de mesurer l’iframe. Une page HTML déjà présente pendant le chargement JavaScript ne signifie pas encore que le calendrier a terminé son initialisation.
