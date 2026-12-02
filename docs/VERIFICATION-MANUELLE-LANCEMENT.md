# Vérification manuelle avant lancement

Adresse : **https://mtvc.be**. Conserver le mode TEST. Ne saisir aucune carte réelle.
Le compte administrateur habituel reste le même ; le rôle SQL limité n’a créé aucun
nouveau compte de connexion pour le propriétaire.

Pour chaque étape, noter : résultat, appareil/navigateur et, en cas d’écart, capture
de la page et heure. Ne jamais communiquer un mot de passe, un code de secours ou un
lien personnel de billet dans un journal partagé.

## 1. Pages et connexion

- [ ] Ouvrir accueil, tarifs, FAQ et contact sur téléphone puis ordinateur.
- [ ] Vérifier menu, retours, en-tête fixe, titres lisibles et absence de défilement horizontal.
- [ ] Se connecter, se déconnecter et revenir à son espace habituel.
- [ ] Tester le mot de passe oublié avec son adresse autorisée de TEST, puis le nouveau
  mot de passe. Le message de récupération doit arriver dans cette boîte.
- [ ] Tester la seconde authentification administrateur configurée sur son téléphone.
  La biométrie dépend des capacités du navigateur ; les autres méthodes restent disponibles.

## 2. Activités et calendrier

- [ ] Créer une activité de TEST avec le tarif de son choix et une séance future.
- [ ] Vérifier que le tarif public est identique au tarif enregistré, y compris après actualisation.
- [ ] Ajouter plusieurs activités et comparer l’affichage compact avec l’affiche d’une activité seule.
- [ ] Vérifier semaine, samedi, dimanche, changement de semaine et mois.
- [ ] Choisir un jour : vérifier horaire, nom d’activité et places disponibles.

## 3. Partage et intégration

- [ ] Depuis son espace organisateur, ouvrir **Partager** et copier le lien/code qui y est fourni.
- [ ] Tester le lien seul dans un nouvel onglet, comme depuis Instagram.
- [ ] Installer le code copié sur une page de son site ; vérifier le catalogue, les prix et les séances.
- [ ] Sur téléphone, terminer une réservation puis utiliser le retour au site ; rester
  dans un parcours compréhensible et pouvoir recommencer depuis le catalogue.
- [ ] Si le navigateur refuse l’intégration, vérifier le lien d’ouverture proposé.
  Les essais intégrés et le lien autonome utilisent le même moteur de réservation.

## 4. Réservation et billet

- [ ] Faire une réservation fictive avec ses coordonnées de TEST avant la confirmation.
- [ ] Vérifier l’indication TEST, le montant conservé et l’absence de débit réel.
- [ ] Enregistrer le PDF, copier son code et ouvrir à nouveau le billet depuis ce code.
- [ ] Vérifier la réservation dans l’espace organisateur, sans doublon et avec une place occupée.
- [ ] Revenir à la connexion participant puis choisir **Recevoir mes billets par e-mail**.
  Utiliser l’adresse de réservation autorisée pour les e-mails de TEST.
- [ ] Vérifier l’e-mail et l’accès au même billet, sans payer à nouveau.

L’installation de démonstration publique peut utiliser des réservations isolées qui
n’envoient aucun e-mail. Sa page de récupération l’indique ; conserver son code de TEST.
Le renvoi par e-mail concerne les réservations confirmées du moteur principal, avec
les restrictions de destinataires actuellement en place. Il ne faut pas utiliser la
simulation publique pour conclure que Resend a livré un message.

## 5. Organisateur et administration

- [ ] Annuler une séance de TEST avec un motif et contrôler l’état des réservations.
- [ ] Pour un remboursement réellement testé avec Stripe TEST, vérifier séparément
  l’état fournisseur et l’état affiché : un simple statut simulé ne constitue pas un remboursement Stripe.
- [ ] Dans **Administration → Suivi → Surveillance**, vérifier couleurs, filtres,
  pagination, dernier passage automatique et liens vers les opérations à traiter.
- [ ] Ouvrir **E-mails de l’application** : distinguer accepté, à reprendre et terminé sans envoi.
  « Accepté » signifie accepté par le prestataire, pas nécessairement livré dans la boîte.
- [ ] Vérifier les factures et exports avec des données de TEST ; ne pas émettre de
  document commercial réel tant que les coordonnées et règles fiscales ne sont pas validées.
- [ ] Retrouver **Paramètres → Entreprise et contact** et **Raccordement Peppol**.
  Les coordonnées peuvent être complétées plus tard ; un brouillon n’est pas publié.

## 6. À terminer ensemble après ces essais

- Les essais privés de paiement, billet, remboursement et abonnement sont consignés
  dans le [relevé du 2 décembre](VALIDATION-STRIPE-MTVC-2026-12-02.md).
  Connect externe et fiscalité applicable restent à finaliser ; ne pas activer les paiements réels pour ces essais.
- Paramètres et coordonnées réels, stockage privé, sauvegardes hébergées et séparation des données.
- Liaison Git/Vercel si elle n’est pas encore faite et contrôle d’un déploiement automatique.
- Bascule commerciale uniquement après cette validation finale, dans une passe distincte.
