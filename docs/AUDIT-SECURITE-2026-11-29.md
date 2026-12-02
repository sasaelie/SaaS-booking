# Revue défensive avant fusion — 29 novembre 2026

## État de livraison

Revue initiale sur `fix/security-review-before-merge`, issue de `main` à `e7b709952783713a74d0bcbd42eec378ddb8bec2`. Les résultats ci-dessous décrivent l’état vérifié avant fusion. L’utilisateur a autorisé la fusion le **30 novembre 2026**, sous réserve de cohérence et de réussite des contrôles. Cette autorisation ne comprend pas la bascule des droits SQL hébergés. Aucun paiement, e-mail, changement de rôle ou migration sur la base hébergée n’a été effectué pendant la revue.

La revue porte sur les frontières de sécurité des comptes, des organisations, des participants, de l’administration, des paiements et des opérations coûteuses. Les vérifications d’écriture et de concurrence utilisent exclusivement PostgreSQL local `booking_test` et des identités fictives. Les lectures distantes concernent les métadonnées RLS/privilèges et le nombre de protections administrateur activées. Il ne s’agit pas d’un test de charge de production ni d’une certification d’absence de vulnérabilité.

## Référentiels et portée du rapprochement

Références primaires consultées le **29 novembre 2026** en complément du compte rendu initial : [OWASP ASVS 5.0.0][ASVS] pour les exigences et [OWASP WSTG 4.2][WSTG] pour les familles de vérification. La colonne « Sources » relie chaque contrôle aux publications détaillées en fin de document. Les constats sur notre application reposent sur le code et les essais cités ; les publications justifient les principes de contrôle.

Ce rapprochement couvre les points examinés, sans attester une vérification exhaustive ASVS, un niveau NIST AAL ou une conformité PCI DSS. NIST et ANSSI servent ici de références techniques ; aucune obligation juridique belge n’est déduite de leur seule citation. Les réserves ci-dessous font partie du bilan et ne sont pas effacées par les tests réussis.

## Liste des contrôles et preuves

| Point vérifié | Contrôle constaté dans le projet | Vérification concrète | Sources |
| --- | --- | --- | --- |
| Création de compte | Adresse vérifiée exigée avant connexion ; pas de session accordée à une inscription non vérifiée. | `tests/integration/authentication.test.ts` : inscription, vérification, refus avant vérification. | [ASVS], [NIST] |
| Mot de passe et sessions | Vérification Better Auth côté serveur ; lecture de session sans cache de cookie ; réinitialisation révoquant les sessions existantes. | Même suite : faux cookie refusé, ancienne session et ancien mot de passe refusés après réinitialisation. | [NIST], [Sessions] |
| Cookies | Cookies HTTPS HttpOnly, Secure, SameSite et sans domaine élargi. | `tests/integration/secure-session-cookies.test.ts`. | [Sessions] |
| Privilèges administrateur | Appartenance `platform_operators` vérifiée en base, puis seconde authentification lorsqu’elle est activée. | Suites `administrator-security`, `administrator-totp`, `administrator-email` et `platform-monitoring` ; élévation par champ client refusée. Activation du compte hébergé encore nécessaire. | [Autorisation], [MFA], [NIST] |
| Isolation des organisations | Appartenance et identifiant d’organisation vérifiés dans les transactions et lectures/exportations. | Suites `portal`, `participant-security`, `session-details` et navigateur `security-boundaries`. | [Autorisation], [ASVS] |
| Billets et codes participants | Capacités signées, session navigateur révocable, portées organisation/réservation ; récupération organisateur autorisée et tracée. | Suites `participant-access`, `participant-security`, `participant-recovery` et nouvelles admissions décrites ci-dessous. | [Autorisation], [Sessions] |
| Paiements | Prix issu de la réservation serveur ; montant, devise, compte marchand et référence confrontés à l’événement reçu. | `tests/integration/payment.test.ts`, `financial-webhook.test.ts` et `payment-choices.test.ts`. Aucun paiement fournisseur réel exécuté. | [Paiements], [Metier] |
| Webhooks Stripe | Signature et mode TEST/réel vérifiés avant traitement ; doublons financiers dédupliqués. | `tests/unit/stripe-webhook-mode.test.ts`, suites d’intégration paiement/abonnement/Connect/finance. | [Stripe] |
| Places et crédits | Dernière place verrouillée, report à usage unique, paiement tardif remboursable sans forcer une confirmation. | Suites d’intégration `reservation`, `vouchers`, `payment`, `audit-refund-jobs`. | [Metier] |
| Comptabilité | Documents émis immuables, avoir plafonné, original Stripe limité au client attendu, autorisation avant téléchargement. | Suites navigateur `administration-billing`, unitaires `platform-reporting` / `accounting-workbook` et intégration `subscription-finance`. | [Metier], [Paiements], [Autorisation] |
| CSRF et entrées | Origine canonique exacte pour les mutations par cookie ; JSON et multipart bornés ; schémas Zod. | `tests/unit/http-security.test.ts`, navigateur `security-boundaries`. | [CSRF], [API4] |
| Scripts et données publiques | CSP à nonce, attributs de script interdits ; publication séparée des brouillons et paramètres internes. | Suites navigateur `security-csp` et `security-public-content`. | [CSP], [Autorisation] |
| Intégration sur un site | Messages du widget vérifiés par origine et fenêtre émettrice, taille bornée ; messages vers le site parent limités à la hauteur, à l’état de chargement et au retour. Pages privées exclues des cadres. | `src/adapters/share/widget-health.ts`, `src/lib/embed-health.ts`, `src/proxy.ts`, suites navigateur `embed-*`. | [HTML5], [CSP] |
| Fichiers privés | Jeton signé avec audience et expiration ; images contrôlées ; quota et éligibilité avant décodage. | Suite unitaire `proof-and-auth`, intégration `proof-upload-admission` / `bank-and-pause` / `private-files`, navigateur `bank-proof`. | [Fichiers], [Autorisation] |
| Quotas et coûts | Limites persistées en PostgreSQL ; source de confiance ; compartiments par compte et opérations d’e-mail sensibles limités. | Essai existant de 100 demandes concurrentes ; nouvelles admissions et tests navigateur ci-dessous. | [API4], [Fichiers] |
| Tâches et reprises | Authentification de l’API jobs, effets financiers idempotents, bail et reprise contrôlés. | `tests/integration/audit-job-concurrency.test.ts`, `audit-refund-jobs.test.ts`. La présence de l’API ne prouve pas un ordonnanceur hébergé actif. | [Metier], [API4] |
| Dépendances et livraison | Versions verrouillées, contrôle du registre, analyse statique CI configurée, vérification des fichiers embarqués. | `npm run verify`, `npm run check:security`, compilation et `check:runtime-traces`. Aucun nouvel avis admis par exception ; pas de nouvelle exécution CodeQL de cette branche pendant cette passe. | [Dependances] |
| Base et privilèges | 81 tables privées sur trois schémas avec RLS, zéro droit SELECT/INSERT/UPDATE/DELETE pour `anon`/`authenticated` au relevé hébergé. | Lecture des catalogues ; profil limité éprouvé localement. Le serveur principal hébergé reste à basculer : voir point résiduel. | [PostgreSQL], [Supabase] |

## Défauts confirmés et corrections de cette passe

### S01 — Récupération organisateur hors quota de mutation

- **Référence spécialisée :** [API4], section How To Prevent : encadrer la fréquence et le coût des opérations exposées.
- **Sévérité :** Moyenne.
- **Catégorie :** Protection des quotas.
- **Localisation :** `src/app/api/participant/recover/route.ts`, fonction `POST` ; `src/adapters/db/participant/recovery.ts`, fonction `recover`.
- **Défaut constaté :** la route contrôlait l’origine et l’autorisation mais omettait `portalMutationError`. Chaque récupération autorisée pouvait calculer le code et écrire une trace `ORGANIZER_RECOVERY` sans consommer le budget existant des mutations organisateur.
- **Risque pour l’application :** répétition de transactions et croissance du journal d’accès malgré l’épuisement du budget du compte. Aucun accès au code d’une autre organisation n’est démontré.
- **Correctif défensif :** appeler `portalMutationError(request.headers)` après le contrôle d’origine et avant la création du service, la lecture du corps ou l’exécution. Renvoyer immédiatement le refus. Les vérifications métier et d’appartenance restent en place.
- **Vérification :** `tests/unit/participant-recovery-admission.test.ts` reproduit l’omission avant correction, puis vérifie 401/429 avant lecture et récupération, le refus d’origine et le succès privé sans cache. `tests/e2e/security-admission.spec.ts` vérifie le véritable quota avec cookie et base locale. L’isolation est réexécutée dans `tests/integration/participant-security.test.ts`.

### S02 — Génération et téléchargement de documents sans admission partagée

- **Références spécialisées :** [API4], section How To Prevent ; [Fichiers], section Upload and Download Limits, qui traite aussi des limites sur les téléchargements.
- **Sévérité :** Moyenne.
- **Catégorie :** Protection des quotas.
- **Localisation :** fonctions `GET` de `src/app/api/portal/accounting/route.ts`, `src/app/api/portal/qr/route.ts`, `src/app/api/plateforme/export/route.ts`, `src/app/api/plateforme/documents/route.ts`.
- **Défaut constaté :** les droits étaient contrôlés mais aucun quota n’encadrait ces routes. Elles pouvaient relire les écritures, générer un classeur/QR/PDF ou appeler `stripe.invoices.retrieve` à chaque requête admise par les droits du compte.
- **Risque pour l’application :** un compte autorisé pouvait répéter ces traitements sans plafond applicatif de fréquence, augmentant les calculs, lectures SQL et appels fournisseur. Ce constat ne constitue pas une fuite de données ou un contournement du paiement.
- **Correctif défensif :** ajout de `PortalArtifactAccessUseCase` et `portalArtifactError`, appelés avant les services de ces quatre routes. Le compartiment `portal-artifact:<identité serveur>` est partagé entre formats et documents, distinct des mutations. Le limiteur PostgreSQL existant impose 20 admissions par fenêtre de 60 secondes ; le client ne choisit ni le compte ni la clé du quota. 401 sans session vérifiée, 429 si épuisé, 503 en cas d’indisponibilité du contrôle.
- **Vérification :** les régressions de `tests/unit/portal-artifact-admission.test.ts` échouent avant correction puis confirment le refus avant génération/appel fournisseur et les réponses admises des huit variantes. `portal-artifact-access.test.ts` vérifie l’identité, la clé partagée et le refus en cas de panne. `tests/e2e/security-admission.spec.ts` vérifie anonymat, quota partagé, formats/en-têtes variables, indépendance des mutations et isolation d’un autre compte sur le vrai serveur local.

Ces limites encadrent la fréquence par compte ; elles ne constituent pas un plafond monétaire global et ne remplacent pas une mesure du coût d’un export à très grand volume. [API4] recommande de choisir les limites selon les besoins métier et de configurer des plafonds fournisseur ou des alertes de facturation. Le seuil de **20 admissions par 60 secondes est notre réglage existant**, pas un seuil imposé par OWASP ; son calibrage à un volume représentatif reste à vérifier.

## Point résiduel confirmé : privilèges du serveur hébergé

- **Références spécialisées :** [PostgreSQL], §5.8, et [Supabase], section Bypassing Row Level Security : distinguer les droits du propriétaire et le contournement des politiques RLS.
- **Sévérité :** Haute.
- **Catégorie :** Isolation des données / contrôle d’accès en profondeur.
- **Localisation :** identifiant `DATABASE_URL` du déploiement principal ; profil préparé dans `infrastructure/backend/privileges.sql` ; contrôle `src/adapters/db/role-security.ts`.
- **Défaut constaté :** le dernier diagnostic de connexion hébergée utilisait `postgres`, propriétaire des tables, avec `BYPASSRLS`, `CREATEROLE` et `CREATEDB`. Le relevé de cette passe confirme que `booking_backend` et `booking_application_service` n’existent toujours pas sur cette base. Le rôle isolé de la démonstration publique existe et n’a pas ces privilèges.
- **Risque pour l’application :** une compromission du serveur disposerait de droits SQL dépassant les besoins applicatifs. La RLS des rôles publics ne limite pas ce propriétaire. Cela ne démontre pas un accès externe réussi à la base.
- **Correctif défensif déjà préparé :** créer le profil limité, vérifier ses droits, tester les parcours, puis remplacer l’identifiant du serveur. Les migrations gardent leur compte distinct. Aucun changement de données métier nécessaire.
- **Vérification :** `npm run check:database-role` refuse le propriétaire et accepte le compte local limité ; tests des appartenances administratives et parcours navigateur avec ce compte. Nouvelle vérification hébergée nécessaire après bascule autorisée.
- **État :** non appliqué. Le contrôle automatique d’approbation a refusé la création des rôles, privilèges, politiques et identifiants hébergés faute d’autorisation explicite pour cette bascule durable. Cette passe n’a pas retenté ni contourné ce refus. La fusion du code ne vaut pas autorisation d’appliquer la bascule SQL.

## Réserves issues de la comparaison aux références

- **Politique de mot de passe :** `src/config/saas.ts` fixe `AUTH_MIN_PASSWORD` à 12, appliqué dans `src/adapters/auth/application-auth.ts`. [NIST], §3.1.1.2, exige 15 caractères pour un mot de passe utilisé seul dans son cadre ; notre MFA n’est pas obligatoire sur tous les comptes. C’est un écart vérifié à ce référentiel de comparaison, pas la démonstration d’une compromission. Le passage à 15 pour les nouveaux mots de passe reste à préparer et tester, en préservant l’accès des comptes existants.
- **Force des méthodes administrateur :** `src/adapters/db/administrator-security/email-code.ts`, fonction `verifyEmailCode`, appelle `markVerified` après un code e-mail valide ; l’activation accepte ce facteur. [NIST], §3.1.3, exclut l’e-mail de l’authentification hors bande dans son cadre. Un code saisi manuellement, y compris TOTP, n’est pas résistant au phishing selon §3.2.5. Le fonctionnement testé des trois options ne prouve donc pas une assurance équivalente : privilégier une passkey avec vérification de l’utilisateur pour l’administration, et définir explicitement le rôle de l’e-mail dans l’accès et la récupération. Aucun facteur n’est retiré ou imposé dans cet ajout documentaire.
- **Messages du widget :** [HTML5], section Web Messaging, recommande une origine destinataire précise. Les composants `EmbedHeightReporter.tsx`, `use-embed-status.ts` et `BookingResultActions.tsx` utilisent `*` vers le parent pour des messages publics limités à hauteur/état/retour. Le récepteur vérifie origine, fenêtre et format. Cette exception d’intégration générique est documentée ; elle n’est pas présentée comme une application intégrale de la recommandation. Les tests refusent la présence de billets, jetons ou coordonnées dans ces messages.
- **Sauvegardes et dépenses :** [Sauvegardes], mesure #0116, demande une restauration testée ; [API4] couvre aussi les coûts fournisseur. Les essais SQL et le limiteur applicatif ne prouvent ni cette restauration ni un plafonnement global de facturation. Ces preuves opérationnelles restent absentes de cette passe.

## Vérifications opérationnelles restantes

- Administrateur hébergé : un compte recensé, aucune protection multifacteur activée. Les trois méthodes et les codes de secours sont testés ; l’utilisateur doit effectuer son enrôlement sur son appareil. Aucun facteur n’est créé à sa place et aucun accès n’est verrouillé automatiquement.
- Paiements : application toujours en TEST, paiements réels désactivés. Rectification du 1er décembre 2026 : le relevé Stripe précédent concernait Tsu, dédié au site de vêtements du propriétaire et hors périmètre de MTVC ; il ne valide aucune configuration de MTVC. Identifier le bon compte avant toute nouvelle opération fournisseur. Les tests locaux de signatures/événements restent distincts du raccordement réel.
- E-mails : domaine d’envoi et chaîne de délivrabilité réelle encore à raccorder ; aucun e-mail envoyé dans cet audit. Les notifications de réservation sont testées avec adaptateurs contrôlés, pas présentées comme livrées en production.
- Sauvegardes : aucune restauration isolée de sauvegarde hébergée ni mesure de reprise démontrée par cette passe. Un résultat positif des tests SQL ne remplace pas cette preuve.
- Hébergement : pas de test de saturation ni de manipulation des protections/coûts Vercel pendant cette passe.

## Résultats de cette passe

- `npm run verify` : TypeScript et ESLint réussis, **305 tests unitaires réussis**.
- `npm run test:integration` : **194 tests PostgreSQL réussis**. La première tentative locale n’avait pas accès au réseau de boucle locale dans le bac à sable ; elle a été arrêtée et la suite complète relancée avec cet accès, sans changement applicatif destiné à masquer l’échec.
- `npm run check:security` : contrôle valide, aucun avis non traité ni exception active ; le rapport du registre est conservé dans `qa-results/dependency-audit.json`.
- Contrôle HTTP non destructif de `https://mtvc.be/connexion` : 200, réponse sans cache, CSP à nonce, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff` et politique de référent `no-referrer`. Ce contrôle porte sur la version hébergée antérieure à cette branche. La tentative initiale avec `fetch` direct échouait sur le trajet réseau de l’environnement ; `curl` a permis de lire la réponse HTTPS, sans modification du site.
- Recherche ciblée de formats de clés privées, clés Stripe/Resend et identifiants PostgreSQL Supabase dans 979 fichiers suivis de `src`, `public`, `infrastructure` et `.github` : aucune correspondance. Ce contrôle limité à ces formats et au contenu actuel ne prouve pas l’absence universelle de secret.
- Compilation de production réussie avec le compte local limité ; `npm run check:database-role` confirme l’absence des privilèges d’administration, de possession de tables et de contournement RLS.
- `npm run check:runtime-traces` : **84 manifestes vérifiés, zéro dépendance d’outil de compilation interdite embarquée**.
- Premier passage Chromium complet : **222/224 réussis, deux échecs** dans la navigation du catalogue intégré et le retour au billet après annulation sans stockage navigateur. Le résultat initial n’est pas transformé en un passage entièrement vert : `qa-results/security-browser-initial.json` et les traces initiales sont conservés.
- Les traces ont conduit à stabiliser les interactions des tests avec le cadre : `chooseCourse` dans `tests/e2e/embed-catalog.spec.ts` fait défiler le lien avant le clic ; `finishCookieFreeBooking` dans `tests/e2e/embed-resilience-fixtures.ts` attend l’ajustement de hauteur du cadre et fait défiler le bouton avant le clic de retour. Les assertions de navigation et de statut restent identiques, sans clic forcé ni nouvelle tentative automatique du clic. Aucun composant de l’application n’a été modifié pour ces deux ajustements.
- Rejeu des deux fichiers concernés, **trois répétitions chacun : 18/18 réussis**, y compris les deux scénarios précédemment en échec à chacune de leurs trois répétitions. Commande : `npx playwright test tests/e2e/embed-catalog.spec.ts tests/e2e/embed-cookie-resilience.spec.ts --repeat-each=3 --reporter=list,json --output=qa-results/security-embed-rerun-artifacts`, avec `PLAYWRIGHT_JSON_OUTPUT_NAME=qa-results/security-embed-rerun.json`.
- Les trois nouveaux scénarios navigateur de `security-admission.spec.ts` sont réussis dans le passage complet. Ils vérifient le vrai serveur et PostgreSQL local, en complément des 23 nouveaux tests unitaires.
- `npm run verify` a de nouveau réussi après les ajustements des tests. Les essais navigateur de la revue initiale utilisent Chromium ; Firefox/WebKit et la chaîne de services de paiement/e-mail réelle ne sont pas comptés comme réexécutés dans ce bilan initial. La publication et les contrôles GitHub de la livraison du 30 novembre sont suivis séparément dans la proposition de fusion ; ils ne modifient pas rétroactivement ces résultats.

## Fichiers et preuves manquants

Aucun fichier source critique ne manque pour les deux corrections livrées dans cette branche. Les limites restantes concernent des interventions ou preuves opérationnelles : compte SQL hébergé limité, enrôlement administrateur, configuration réelle des prestataires et restauration de sauvegarde. Leur absence ne permet pas de conclure que l’application est prête pour une exploitation avec paiements réels.

## Sources primaires consultées et application au projet

- [ASVS] — **OWASP, Application Security Verification Standard 5.0.0**, version stable publiée le 30 mai 2025 : exigences pour structurer une revue ; couverture partielle décrite dans la table, sans certification revendiquée.
- [WSTG] — **OWASP, Web Security Testing Guide 4.2** : cadre de tests d’authentification, d’autorisation, de session et de logique métier ; les exécutions concrètes et leurs limites figurent plus haut.
- [NIST] — **NIST, SP 800-63B, édition 4**, §3.1.1.2 (mot de passe), §3.1.3 (hors bande), §3.2.5 (résistance au phishing), §5 (sessions) : comparaison des réglages réellement présents, avec les écarts explicités ci-dessus.
- [MFA] — **ANSSI / MonServiceSécurisé, authentification multifacteur des administrateurs** : référence pour protéger l’accès d’administration ; l’enrôlement hébergé reste à effectuer, sans bloquer arbitrairement le compte existant.
- [Autorisation] — **OWASP, Authorization Cheat Sheet**, sections Enforce Least Privileges, Deny by Default et Validate the Permissions on Every Request : rattachement aux contrôles d’appartenance, d’administrateur et aux refus inter-organisations.
- [Sessions] — **OWASP, Session Management Cheat Sheet**, sections Cookies et Session Expiration : rattachement aux cookies protégés, à la révocation et à l’expiration effectivement testées ; pas de revendication de conformité à toute la fiche.
- [Paiements] — **OWASP, Third Party Payment Gateway Integration**, recommandations de calcul/validation serveur, correspondance montant/devise/commande, authenticité des retours et déduplication : rattachement aux tests de paiement et de facturation. Un statut affiché côté navigateur ne suffit pas à prouver un paiement.
- [Stripe] — **Stripe, Receive Stripe events in your webhook endpoint**, sections Handle duplicate events et Verify events are sent from Stripe : vérification de signature sur le corps brut, secret propre à l’endpoint/environnement et traitement des doublons. La vérification applicative supplémentaire de `livemode` est distincte de la signature. Le raccordement des vrais endpoints et la configuration de leur protection réseau restent à vérifier lors de l’activation fournisseur ; ils ne sont pas attestés par les tests locaux.
- [API4] — **OWASP API Security Top 10, API4:2023**, section How To Prevent : limites de fréquence/volume adaptées aux opérations et plafonds ou alertes de coûts fournisseur ; fondement des correctifs S01/S02, avec leurs limites de portée.
- [PostgreSQL] — **PostgreSQL 17, §5.8 Privileges** : droits inhérents au propriétaire, octrois et révocations ; justification de la séparation entre compte d’application et propriétaire des migrations.
- [Supabase] — **Supabase, Row Level Security**, sections Understand Row Level Security et Bypassing Row Level Security : les octrois et politiques se combinent ; un rôle `BYPASSRLS` ne reçoit pas la même protection. Aucun droit public supplémentaire n’est suggéré pour nos schémas privés.
- [CSRF] — **OWASP, Cross-Site Request Forgery Prevention**, section Using Standard Headers to Verify Origin : comparaison exacte à une origine cible de confiance ; rattachement aux rejets d’origine hostile/absente et à la configuration canonique serveur.
- [CSP] — **OWASP, Content Security Policy**, sections Nonce based et Defense against framing attacks : justification des nonces et restrictions de cadrage ; la CSP reste une protection complémentaire au rendu sûr des données.
- [HTML5] — **OWASP, HTML5 Security**, section Web Messaging : validation de l’origine et des données reçues, destination précise recommandée ; l’exception concernant nos seuls messages publics est déclarée plus haut.
- [Fichiers] — **OWASP, File Upload**, sections File Upload Protection et Upload and Download Limits : contrôle du contenu réel, taille, permissions et fréquence de téléchargement ; rattachement au décodage d’images borné et aux contrôles d’admission.
- [Metier] — **OWASP, Business Logic Security**, sections Prevent Race Conditions on Sensitive Operations et Use Idempotency Keys for External Actions : transactions/verrous, paramètres serveur et reprise des effets externes ; rattachement aux derniers sièges, crédits et remboursements concurrents.
- [Dependances] — **OWASP, Vulnerable Dependency Management** : suivi des avis et vérification des mesures compensatoires/correctifs ; rattachement au contrôle de registre, sans assimiler zéro avis publié à zéro défaut possible.
- [Sauvegardes] — **ANSSI / MonServiceSécurisé, référentiel de mesures, #0116** : sauvegarde et restauration documentées et testées ; preuve de restauration isolée encore à obtenir.

[ASVS]: https://asvs.owasp.org/
[WSTG]: https://wstg.owasp.org/v4.2/
[NIST]: https://pages.nist.gov/800-63-4/sp800-63b.html
[MFA]: https://aide.monservicesecurise.cyber.gouv.fr/fr/article/activer-lauthentification-multifacteur-pour-lacces-des-administrateurs-au-service-pix7pm/
[Autorisation]: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
[Sessions]: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
[Paiements]: https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.html
[Stripe]: https://docs.stripe.com/webhooks
[API4]: https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/
[PostgreSQL]: https://www.postgresql.org/docs/17/ddl-priv.html
[Supabase]: https://supabase.com/docs/guides/database/postgres/row-level-security
[CSRF]: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
[CSP]: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
[HTML5]: https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html
[Fichiers]: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
[Metier]: https://cheatsheetseries.owasp.org/cheatsheets/Business_Logic_Security_Cheat_Sheet.html
[Dependances]: https://cheatsheetseries.owasp.org/cheatsheets/Vulnerable_Dependency_Management_Cheat_Sheet.html
[Sauvegardes]: https://monservicesecurise.cyber.gouv.fr/referentiel-mesures
