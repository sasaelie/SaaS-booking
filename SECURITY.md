# Sécurité et signalement

Ne publiez jamais un code participant, une clé de service, une session, une donnée client ou une charge d’exploitation sensible dans une issue publique.

Pour un signalement, utilisez les coordonnées effectivement publiées sur la page Contact de la plateforme ou le canal privé GitHub du dépôt lorsqu’il a été activé. Aucun e-mail fictif ne sert de contact de sécurité. Le signalement privé GitHub était désactivé lors du relevé du 18 novembre 2026 ; il reste à activer par un compte disposant des droits d’administration du dépôt.

Le rapport `docs/AUDIT-SECURITE-GLOBAL-2026-11-18.md` décrit la portée initiale des contrôles, leurs preuves et leurs limites. La revue complémentaire `docs/AUDIT-SECURITE-2026-11-29.md` précise les nouvelles protections et l’état opérationnel restant à valider. Les essais offensifs restent sur une base locale isolée ; les contrôles de la recette sont non destructifs. N’utilisez pas les données ni les comptes réels pour exécuter les suites d’attaque.

`npm run verify`, `npm run test:integration`, `npm run test:e2e`, `npm run check:security` et, après compilation, `npm run check:runtime-traces` forment les contrôles de livraison. Un résultat d’audit du registre indisponible n’est pas assimilé à une absence de vulnérabilités.

Les éventuelles revues temporaires de dépendances sont individuelles et expirent ; elles ne signifient pas que le paquet a été corrigé. Un correctif fournisseur doit être repris dès sa disponibilité, avec les régressions et la vérification des artefacts de production. Les dépendances ne sont pas fusionnées automatiquement.

Les migrations publiées ne doivent pas être réécrites. Toute nouvelle migration doit être testée sur une base isolée, conserver la séparation des organisations et garder les tables privées sans droit direct pour les rôles API publics.

La surveillance de l’application, l’ordonnanceur, les sauvegardes restaurables, les comptes de service à privilèges minimaux et la MFA administrateur nécessitent leur propre vérification opérationnelle ; un contrôle de code ne les active pas implicitement.

Le profil SQL cible de `infrastructure/backend/privileges.sql` utilise un compte distinct du propriétaire des migrations. Il est appliqué dans les tests locaux et la CI ; la bascule de la base hébergée reste en attente d’autorisation explicite. Le relevé du 29 novembre 2026 confirme que le compte applicatif limité n’y a pas encore été créé. Il ne faut donc pas présenter les garanties de ce profil comme déjà actives sur l’application hébergée.

Avec ce profil, le rôle applicatif ne possède aucune table, ne peut créer de rôle ni de schéma et n’a aucun contournement RLS. Ses politiques autorisent le traitement serveur dans les seuls schémas de réservation ; l’isolation entre organisations reste contrôlée par les autorisations et prédicats applicatifs. Les rôles de navigateur ne reçoivent aucun droit supplémentaire. L’appartenance des administrateurs et le registre des migrations restent en lecture seule ; la seule mise à jour accordée sur `platform_operators.created_at` permet les verrous de lecture PostgreSQL sans autoriser un changement d’administrateur.

`npm run db:provision-backend` prépare ce profil avec un compte de migration autorisé. Sur une base hébergée, il exige un mot de passe généré transmis par `PROVISION_BACKEND_PASSWORD`, jamais placé dans Git. Les migrations et l’attribution d’administrateur doivent continuer à utiliser leurs identifiants de gestion séparés. `npm run check:database-role` refuse les rôles propriétaires, les privilèges d’administration et les appartenances globales PostgreSQL ; il ne publie aucune URL contenant des identifiants. La CI construit et teste l’application avec le compte limité, tout en conservant `TEST_DATABASE_URL` pour ses fixtures locales.

L’activation des paiements exige un environnement et un interrupteur explicites. En production, les clés Stripe doivent être en mode réel, les secrets webhook correspondants présents et l’URL canonique en HTTPS. Les quatre familles de webhooks vérifient la signature et le mode de l’événement avant tout traitement. Les clés Stripe restreintes sont acceptées. Ces contrôles ne remplacent pas la validation d’un compte fournisseur, d’un domaine e-mail authentifié ou d’une restauration de sauvegarde.
