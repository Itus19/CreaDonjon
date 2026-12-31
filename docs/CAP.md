# Le cap du projet

**Statut :** validé par l'auteur le 8 décembre 2026 (fil « Mettre à plat la direction du projet »). Rédigé par Fable. À lire avant d'ouvrir un backlog ou un thème ; un ticket qui s'en écarte s'arrête et demande.

## 1. La cible, dans les mots de l'auteur

Un **jeu de rôle solo presque entièrement textuel**, avec quelques plans schématiques vus du dessus. Le graphisme n'est pas une priorité.

- **La liberté d'abord** : jouer et improviser comme à une table de Donjons et Dragons, mais en solo.
- **Le moteur simule** : les réactions, les difficultés, la vie d'une société et de chaque personnage. L'inspiration est Dwarf Fortress, vu à hauteur de personnage.
- **L'IA raconte, et n'invente rien** : elle met en récit et en scène ce que le moteur a décidé, environ 250 mots par tour, moins en combat. Une IA est souhaitée, pas obligatoire.
- **Tenir la durée** : une progression juste et un monde qui reste intéressant après 100, 200, 300 heures.
- **Sur un ordinateur portable**, avec le plus petit modèle possible, et un récit qui s'enrichit quand la machine est plus forte.
- **D&D 2024 d'abord**, puis les règles personnelles de l'auteur (même base, classes et niveaux réaménagés, magie plus libre).

La table menée par une personne (wiki, jeu à distance) a posé les bases et reste en service. Elle profite du moteur, mais elle ne dirige plus les priorités.

## 2. Le moteur, en un schéma

```
 La personne écrit une phrase
        │
        ▼
 1. COMPRENDRE        lexique des verbes ──▶ sinon : traduction en vocabulaire fermé
    (quoi, sur qui,                          (approche, cible, but, risque)
     comment, pourquoi)                      ──▶ sinon : le moteur demande
        │
        ▼
 2. RÉSOUDRE          règles du ruleset (D&D 2024, puis règles personnelles) :
    (le moteur seul)  compétence, DD de la chose visée, dés du serveur, combat,
                      ressources ; ou résolution générique pour une action imprévue
        │
        ▼
 3. FAIRE VIVRE       les présents réagissent (psyché, but, savoir, attitude) ;
    (le moteur seul)  l'heure avance ; la ville et le monde bougent ; quêtes, intrigues,
                      réputation ; tout tirage à graine fixe
        │
        ▼
 4. MÉMORISER         journal des événements (en ajout seul), wiki de la partie,
    (le moteur seul)  ce que le personnage sait, ce que chacun sait de lui
        │
        ▼
 5. DONNER À RACONTER les faits du tour, la scène, ce que montrent les présents,
    (le moteur seul)  taillés selon le cran de la machine (petit, moyen, grand)
        │
        ▼
 6. RACONTER          l'IA écrit le récit en texte simple, qui s'affiche à mesure.
    (l'IA seule)      Rien de ce texte ne revient dans le moteur.
```

Les étapes 2 à 4 existent et sont testées sans modèle. L'étape 1 existe pour les actions courantes. Les étapes 5 et 6 sont à refaire : aujourd'hui l'IA raconte **et** propose 28 sortes de données (`docs/audit/2026-12-08-petit-modele-local.md`).

## 2 bis. La place du wiki

Le wiki reste le centre : c'est **la mémoire du monde**, et le changement de cap le renforce. Il a trois usages, et un seul auteur en cours de partie.

- **Le moteur le lit pour simuler.** La psyché d'un PNJ, ses liens, ce qu'il possède, l'état d'une ville, l'histoire du monde : tout ce que le moteur décide part de ces pages (une entité a une facette narrative et une facette mécanique, dans le même modèle).
- **Le moteur l'écrit quand quelque chose arrive.** Une personne rencontrée, un lieu découvert, un secret percé, une mort, un changement de règne : la page naît ou se met à jour. C'est le moteur qui écrit, jamais l'IA.
- **La personne qui joue le consulte comme ses archives.** Elle n'y voit que ce que son personnage sait (ouï-dire d'abord, puis ce qu'il a vu), et les pages s'enrichissent au fil de l'aventure.
- **L'IA en reçoit des extraits, choisis par le moteur**, pour raconter juste : la description du lieu, ce qu'on sait des présents, un fait passé qui compte ce tour. Elle ne lit pas le wiki elle-même et n'y écrit rien.

Ce qui change avec l'IA conteuse : le wiki ne sert plus à « remplir le contexte » d'un modèle qui devrait tout garder en tête. La cohérence est tenue par le moteur ; le wiki en est la trace lisible. **La prose des pages** (choix de l'auteur, 8 décembre : des pages écrites, pas une fiche froide). Le moteur tire les **faits** (pour une personne : stature, cheveux, yeux, signes particuliers), et l'IA en écrit une fois un paragraphe romancé, rangé comme **récit**. La personne qui joue lit le récit ; le moteur et les tours suivants ne relisent que les faits (V4-31).

## 2 ter. Une même règle pour les PNJ et les PJ

Un PNJ et un personnage joué sont traités de la même façon par le moteur. C'est une règle posée par l'auteur en novembre 2026 et reprise le 9 décembre. Elle rend le monde juste et cohérent, et elle découle du cap : le moteur décide, l'IA raconte.

- **Inventaire.** Un PNJ possède un inventaire d'objets, tiré une fois à la création de sa page selon son métier et son contexte. Rien n'y est ajouté ensuite par l'IA.
- **Fiche.** Chaque PNJ a une fiche de personnage. Elle est **allégée** et sans classe pour la plupart ; elle est **complète**, avec une classe, des niveaux et des sorts, pour ceux dont le rôle ou la vie le demandent. Un même jeu de fiches de classe sert aux PJ et aux PNJ.
- **Dés.** Quand un PNJ agit en jeu (attaquer, sauvegarder, tenter une compétence, tenir son moral), il lance ses dés de caractéristiques comme le joueur. Le serveur tire les dés, le moteur applique la règle.
- **Savoir.** Un PNJ ne connaît ni l'équipement ni les caractéristiques du personnage joué. Il doit réussir un jet pour les découvrir. Le moteur tient, en silence, ce que chaque PNJ sait de chaque personnage.
- **Décision.** Le moteur choisit ce qu'un PNJ tente et ce qu'il montre. L'IA ne fait que raconter ces faits.

Écarts connus, à combler :
- hors combat, l'IA propose encore ce qu'un PNJ tente (fouiller, mentir, voler) : le ticket V4-21 fait passer ces décisions au moteur, avec de vrais jets ;
- les réactions des PNJ (attitude, fuite, marchandage) arrivent avec V4-65, en cours ;
- un PNJ à classe complète (mage, paladin) n'a pas encore de vraie fiche de classe : les fiches standard V4-57 et V4-60 serviront aux deux, PJ comme PNJ.

## 3. Les quatre piliers, et où ils en sont

| Pilier | Ce qui existe | Ce qui manque |
|---|---|---|
| **Liberté** | Lexique des verbes, DD d'après la chose visée, réussite automatique, combat ouvert par une attaque | Comprendre une action imprévue et lui donner une issue (V4-29, V4-25) ; les déplacements lus par le moteur (V4-20) |
| **Simulation** | Routines, psyché, savoir et attitude des PNJ, moral en combat, vie des villes, histoire du monde, météo, réputation, intrigues, voyages | Le moteur décide ce que les présents font, montrent et disent à chaque tour (V4-21 à 24) ; des tables plus variées |
| **Récit** | Registre et tons réglables par partie, résultat affiché avant le récit | Un récit en texte simple, court à lire pour le modèle, qui s'écrit sous les yeux, à trois crans selon la machine (V4-16 à 19) |
| **Durée** | Sauvegarde en fichier, journal en ajout seul, fin de partie et relève | **Les règles jouables** : 7 % des aptitudes, 22 % des sorts, aucun objet magique, 17 % des monstres (`docs/couverture-srd.md`) ; une mémoire de l'histoire tenue par le moteur ; la variété sur cent heures |

Le pilier le plus en retard est la durée, et il ne dépend pas du modèle d'IA.

## 4. Ce qui est sur le chemin, et ce qui attend

**Sur le chemin (backlog V4)**
1. L'installateur complet, relié à la base en ligne : c'est l'étape B (V4-3 à V4-7). Il part maintenant. Il retire Vercel du jeu de l'auteur ; la base en ligne reste consommée jusqu'à la V5.
2. En même temps, l'inventaire des règles jouables (V4-30) : il ne consomme presque rien.
3. Mesurer un tour sur la Surface (V4-16).
4. Le récit en texte simple, à trois crans (V4-20, puis V4-17 à 19).
5. La liberté : comprendre et résoudre une action imprévue (V4-29, puis V4-25).
6. Le moteur donne à raconter (V4-21 à 24, V4-26).
7. Tenir la durée : toutes les règles de D&D 2024 jouables, classe par classe, sous-classes de l'auteur comprises ; puis la mémoire de l'histoire et la variété.

**Ensuite** (rangé le 31 décembre 2026 : trois backlogs, pas de V7)
- **Le V4 se ferme** : il termine la simulation, la plume du moteur, le butin assemblé et le socle du début de partie, et ne reçoit plus de thème.
- **V5, le jeu s'agrandit** (`docs/BACKLOG_V5.md`) : les règles personnelles de l'auteur (sans classes, `specs/regles-sans-classes.md`) et la carte du monde à la pièce, en parallèle ; puis les images du monde ; puis le hors ligne, l'étape C (la base embarquée dans l'app, sans Docker, l'échange des sauvegardes, le wiki de la table hors ligne). Toute idée nouvelle y entre.
- **V6, la refonte graphique** (`docs/BACKLOG_V6.md`) : en dernier, écran par écran, quand tous les écrans existent.

- **Un monde neuf à chaque partie** (but à long terme de l'auteur) : une carte générée et des siècles d'histoire émergente, avec des mœurs qui dérivent et s'influencent, des crises aux réponses multiples, des langues de nommage, des classes et des institutions, l'intime et la violence des sociétés (V4-35 à 52), et des traits qui suivent les peuples (V4-32 à 34). Après le récit et les règles jouables.

**En attente, sans date** : toute nouveauté graphique (animations, rendu des cartes au-delà du schématique), les nouveautés du jeu à distance, les suites de l'histoire du monde qui ne servent pas le récit.

## 5. Ce qu'on ne fait pas

- **Changer de moteur.** Aucun moteur libre ne réunit des règles D&D 2024 en données, un wiki unifié et une simulation de société. Le nôtre existe, il est testé, et il est déjà séparé de l'interface (`src/core`). On emprunte des **méthodes** (Dwarf Fortress pour l'histoire, Ironsworn pour résoudre une action imprévue, les « storylets » pour la variété) et, au besoin, de petites bibliothèques, une par une et sur demande.
- **Laisser l'IA produire une donnée.** Ni chiffre, ni fait, ni page.
- **Faire du graphisme une priorité.** Un plan schématique suffit.
- **Ouvrir un chantier qui ne sert aucun des quatre piliers** sans que l'auteur le demande.
- **Ajouter une couche à la simulation du monde avant de l'avoir éprouvée** (décision de l'auteur, 30 décembre 2026, V4-261). Aucune couche nouvelle dans le pas annuel tant que le banc de partie entière (V4-262) et la table des couches (V4-263) ne sont pas faits ; corriger, régler, brancher et concevoir restent permis (`docs/backlog-v4/14-la-simulation-eprouvee/00-contexte.md`).

## 6. Les sources des règles

- Le SRD 5.2.1 est déjà dans le dépôt, en français (`data/srd/fr-source`, CC BY 4.0, `NOTICE.md`) : les douze classes sur vingt niveaux, une sous-classe chacune, les sorts, les monstres. Il suffit pour atteindre « jouable » sur un premier parcours complet.
- Les autres sous-classes et le reste du manuel ne sont pas sous licence libre : ils viennent des textes que l'auteur possède et fournit, saisis comme donnée personnelle (skill `saisir-regles`, jamais dans Git).

## 7. Ce qui a été tranché, et ce qui reste

Tranché le 8 décembre : ce cap ; une seule façon de jouer, l'IA conteuse, à trois crans selon la machine (ADR 0148) ; la V4 fait l'étape B et le hors ligne passe en V5. Tranché le 9 décembre : la symétrie entre PNJ et PJ (section 2 ter).

Reste à trancher, le moment venu : par quelle classe commencer les règles jouables (V4-30 le propose) ; les choix techniques que les essais V4-16, 27, 28 et 29 rendront.
