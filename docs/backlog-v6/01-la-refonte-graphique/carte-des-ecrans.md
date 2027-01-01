# La carte des écrans

Document de travail du ticket [V6-5](05-la-carte-des-ecrans.md). Premier relevé : 1er janvier 2027, d'après les 73 routes de `app/` sur `master` et les composants de `components/solo/`. **Un ticket qui crée un écran l'ajoute ici** (règle du backlog V5).

**Limite du relevé.** Les routes sont complètes (`find app -name page.tsx`). Les volets, fenêtres et surcouches viennent des noms de composants et des captures de l'audit : la liste en est probablement incomplète, et chaque ticket d'esquisse la vérifie pour sa famille.

## L'idée : huit gabarits, pas soixante-treize écrans

Dessiner chaque écran un par un serait long et donnerait soixante-treize écrans différents. Presque tous se rangent dans huit gabarits. **On propose un gabarit, on le choisit, puis chaque écran de la famille le remplit.** Seuls les écrans marqués « propre » demandent une esquisse à eux.

| Gabarit | Ce que c'est | Écrans | État |
|---|---|---|---|
| **1. La scène** | Le récit ou le plan au centre, l'image du lieu derrière, la fiche à droite, les outils dans le rail | 6 | Maquettes jouables faites (solo, table, MJ qui mène) |
| **2. La fiche de personnage** | La fiche entière : réduite à droite de la scène, complète en volet ou en page | 3 | Fiche réduite et volet maquettés ; la page reste à faire |
| **3. La bibliothèque** | Une liste qu'on filtre à gauche, une page à droite, « + Nouveau » toujours au même endroit | 9 | Maquette du wiki de travail faite |
| **4. La page de lecture** | Une page du wiki ou une règle, en lecture calme | 8 | Wiki publié : inchangé (décision de l'auteur). Règles : à faire |
| **5. L'atelier** | Un outil du MJ en pleine largeur, la scène repliée en bandeau | 13 | Maquetté dans la maquette du MJ, cinq outils sur treize |
| **6. Le chemin par étapes** | Un assistant : des étapes visibles, un résumé, « Suivant » | 17 | À faire ; le début de partie a son esquisse de travail |
| **7. Les réglages** | Des interrupteurs et des choix, rangés par sujet | 7 | Aperçu dans la maquette du MJ |
| **8. L'entrée** | Se connecter, rejoindre, choisir son monde | 9 | À faire |

Hors refonte : 5 routes (voir la fin).

## 1. La scène (6)

| Écran | Route | Pour qui | Notes |
|---|---|---|---|
| La partie solo | `joueur/solo` | Qui joue seul·e | Propre. Maquette jouable |
| Le jeu à distance, côté table | `joueur/distance` | La table | Même gabarit que le solo, le MJ à la place du moteur |
| Le jeu à distance, côté MJ | `mj/distance` | MJ | Même gabarit que « mener » |
| La table en séance | `mj/table` | MJ | Propre. Maquette jouable (« Mener ») |
| L'initiative et la bataille | `mj/initiative` | MJ | Se fond dans « mener » : une colonne, pas un écran |
| L'accueil de la personne qui joue | `joueur/accueil` | La table | À décider : une scène au repos (prochaine séance, reprendre) ou une page d'accueil |

**Volets et surcouches de la scène** (chacun prend le même gabarit de volet) : Quêtes, Changements, Wiki, Carte (du monde à la pièce, V5-12), Règles, Notes, Réglages, Combat, Réputation, Personne, Guilde, Logis, Comptoir et étal, Voyage, Sauvegarde, Pouvoir et agenda du MJ en solo, écran de fin de partie. Surcouches : outil des dés, demandes de jet, fenêtres flottantes de page, palette de commandes, radio.

## 2. La fiche de personnage (3)

| Écran | Route | Notes |
|---|---|---|
| Ma fiche | `joueur/fiche` | Propre. Onglets Actions, Sac, Atelier, Traits, Maîtrises ; jauges circulaires gardées |
| La fiche d'un autre personnage | `joueur/fiche/[entitySlug]` | La même, en lecture |
| Le choix du personnage | `joueur` | Une grille de personnages, puis la fiche |

La fiche sans classe (V5-27), le grimoire et l'atelier de sorts (V5-33) entrent dans ce gabarit.

## 3. La bibliothèque (9)

| Écran | Route | Notes |
|---|---|---|
| Le wiki du MJ | `(monde)` | Propre. Maquette « wiki de travail » : filtres par type, dossiers, récentes, favoris, mes pages |
| Le wiki de la table | `joueur/wiki` | Le même, réduit à ce que la personne connaît |
| Les règles | `regles` | Même gabarit : familles (sorts, classes, dons, objets, créatures…) à la place des types |
| Les règles, côté table | `joueur/regles` | Idem |
| Les règles non jouables | `regles/non-jouables` | Un filtre de la bibliothèque des règles, pas un écran |
| Le livre de sessions | `mj/livre-de-sessions` | Liste des séances, page de la séance |
| Les rencontres | `mj/rencontres` | Liste, puis composition et budget |
| Les notes du MJ | `mj/notes` | Liste, puis note |
| Les notes de la table | `joueur/notes` | Idem |

## 4. La page de lecture (8)

| Écran | Route | Notes |
|---|---|---|
| Une page du wiki, MJ | `(monde)/f/[entitySlug]` | Lecture et modification par blocs, visibilité par bloc |
| Une page du wiki, table | `joueur/wiki/[entitySlug]` | Lecture ; modification de ses propres pages |
| Une règle | `regles/[cle]` | Propre par famille : sort, classe, don, objet, créature (parchemin déjà codé) |
| Une règle, côté table | `joueur/regles/[cle]` | Idem, en lecture |
| La chronologie du MJ | `(monde)/chronologie` | Une frise |
| La chronologie de la table | `joueur/chronologie` | Idem |
| Le wiki publié | `partage/[token]`, `partage/[token]/[entitySlug]` | **Inchangé** (décision de l'auteur, 30 décembre 2026) |

## 5. L'atelier (13)

Les outils du MJ, rangés en quatre tiroirs. En séance, ceux du tiroir « Jouer » s'ouvrent par-dessus la scène.

| Tiroir | Écran | Route |
|---|---|---|
| Jouer | Afflictions | `mj/afflictions` |
| Jouer | Milieu | `mj/milieu` |
| Jouer | Chat | `mj/chat`, `joueur/chat` |
| Préparer | Générateurs | `mj/generateurs` |
| Le monde | Calendrier | `mj/calendrier` |
| Le monde | Journal d'historique | `mj/journal-historique` |
| Le monde | Probabilités | `mj/probabilites` |
| Le monde | Bac à sable des règles | `regles/bac-a-sable` |
| Le monde | Bac à sable des déclencheurs | `regles/bac-a-sable-declencheurs` |
| Régler | Calendrier réel | `mj/calendrier-reel` |
| Régler | Prochaine session, côté table | `joueur/prochaine-session` |
| — | L'accueil du MJ | `mj` |

## 6. Le chemin par étapes (17)

| Écran | Route | Notes |
|---|---|---|
| Le début de partie | `nouvelle-partie` | Propre. V6-22 et V6-23 ; spec `specs/debut-de-partie.md` |
| L'ouverture d'une partie | `joueur/ouverture` | Dernière étape du précédent |
| Créer un personnage, côté table | `joueur/nouveau-personnage` | Propre. Cinq étapes ; la création sans classe (V5-26) y entre |
| Créer un personnage, côté MJ | `mj/creation-personnage` | Le même chemin |
| Le questionnaire de personnalité | `questionnaire/[entityId]` | Une question par étape |
| Créer une règle (11 écrans) | `regles/nouveau-sort`, `nouveau-don`, `nouvel-etat`, `nouvel-historique`, `nouvel-objet`, `nouvelle-arme`, `nouvelle-classe`, `nouvelle-creature`, `nouvelle-espece`, `nouvelle-langue`, `nouvelle-sous-classe` | Un seul gabarit : la fiche en cours à droite, les étapes à gauche |
| Réinitialiser | `reinitialiser/[token]` | Une étape |

## 7. Les réglages (7)

| Écran | Route |
|---|---|
| Gestion de campagne | `mj/gestion-campagne` |
| Règles actives | `mj/regles-actives` |
| Publication | `mj/publication` |
| Personnalisation | `mj/personnalisation` |
| Apparence, côté table | `joueur/apparence` |
| L'administration | `admin` |
| Le compte et le téléchargement de l'app | dans l'accueil |

Les réglages d'une partie en cours (volet « Réglages » de la scène) lisent le même registre que le début de partie.

## 8. L'entrée (9)

| Écran | Route | Notes |
|---|---|---|
| Mes mondes | `/` | Propre. Reprendre, créer, rejoindre |
| Se connecter | `login` | Le nom affiché reste à trancher (« Antre Nous » ou CreaDonjon) |
| Créer un compte | `signup` | |
| Mot de passe oublié | `auth/forgot-password` | |
| Nouveau mot de passe | `auth/reset-password` | |
| Confirmation | `auth/confirm` | |
| Rejoindre une table | `rejoindre/[token]` | |
| Les écrans d'attente et d'erreur | `loading`, `error`, premier démarrage de l'app installée (V5-71) | Six `error.tsx` existent depuis V6-18 ; leur apparence reste à dessiner |
| Les écrans vides | partout | V6-15 : un écran vide dit quoi faire ensuite |

## Hors refonte (5 routes)

- `apercu` et `apercu/[entitySlug]` : l'aperçu du wiki publié, inchangé comme lui.
- `spike-solo` et `joueur/solo/esquisse` : des essais de développement, à retirer ou à laisser tels quels.

## L'ordre proposé pour les propositions

1. **La coquille** : le rail unique et ses quatre tiroirs, le bandeau, le gabarit de volet. Tout le reste s'y pose.
2. **La scène** : finir ce qui est maquetté (accueil de la personne qui joue, jeu à distance).
3. **La fiche de personnage** en page entière.
4. **La bibliothèque et la page de lecture** : les règles, après le wiki de travail.
5. **L'atelier** : les huit outils non maquettés.
6. **Le chemin par étapes** : début de partie, création de personnage, création de règle.
7. **Les réglages**, puis **l'entrée** et les écrans vides.
8. **Le téléphone**, gabarit par gabarit (V6-17).

Chaque étape donne une page de propositions grossières pour le gabarit, puis une maquette complète pour un ou deux écrans « propres », jamais pour tous.
