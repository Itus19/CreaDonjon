# Le cap du projet

**Statut :** proposé le 8 décembre 2026 par Fable, d'après la mise à plat demandée par l'auteur (fil « Mettre à plat la direction du projet »). Il ne vaut rien tant que l'auteur ne l'a pas validé. Validé, il se lit avant d'ouvrir un backlog ou un thème, et `CLAUDE.md` y renverra.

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

## 3. Les quatre piliers, et où ils en sont

| Pilier | Ce qui existe | Ce qui manque |
|---|---|---|
| **Liberté** | Lexique des verbes, DD d'après la chose visée, réussite automatique, combat ouvert par une attaque | Comprendre une action imprévue et lui donner une issue (V4-29, V4-25) ; les déplacements lus par le moteur (V4-20) |
| **Simulation** | Routines, psyché, savoir et attitude des PNJ, moral en combat, vie des villes, histoire du monde, météo, réputation, intrigues, voyages | Le moteur décide ce que les présents font, montrent et disent à chaque tour (V4-21 à 24) ; des tables plus variées |
| **Récit** | Registre et tons réglables par partie, résultat affiché avant le récit | Un récit en texte simple, court à lire pour le modèle, qui s'écrit sous les yeux, à trois crans selon la machine (V4-16 à 19) |
| **Durée** | Sauvegarde en fichier, journal en ajout seul, fin de partie et relève | **Les règles jouables** : 7 % des aptitudes, 22 % des sorts, aucun objet magique, 17 % des monstres (`docs/couverture-srd.md`) ; une mémoire de l'histoire tenue par le moteur ; la variété sur cent heures |

Le pilier le plus en retard est la durée, et il ne dépend pas du modèle d'IA.

## 4. Ce qui est sur le chemin, et ce qui attend

**Sur le chemin**
1. L'installateur relié à la base en ligne (V4-3 à V4-7) : décidé par l'auteur, il part maintenant.
2. Mesurer un tour sur la Surface (V4-16).
3. Le récit en texte simple, à trois crans (V4-17 à 19, avec V4-20 d'abord).
4. La liberté : comprendre et résoudre une action imprévue (V4-29, puis V4-25).
5. Le moteur donne à raconter (V4-21 à 24, V4-26).
6. Tenir la durée : les règles jouables classe par classe, la mémoire de l'histoire, la variété. Tickets à écrire quand l'auteur aura fourni ses textes de règles.

**Ensuite**
- **V5, le hors ligne** : la base sur le poste, l'échange des sauvegardes, puis le wiki de la table hors ligne. La base en ligne devient le portail des joueurs et le nuage des sauvegardes. Ce sont aujourd'hui V4-9 à V4-14 : à déplacer dans un backlog V5 si l'auteur le confirme.
- **Les règles personnelles** de l'auteur : un ruleset hérité du ruleset officiel (règle 18), quand le solo D&D 2024 tient.

**En attente, sans date** : toute nouveauté graphique (animations, rendu des cartes au-delà du schématique), les nouveautés du jeu à distance, les suites de l'histoire du monde qui ne servent pas le récit.

## 5. Ce qu'on ne fait pas

- **Changer de moteur.** Aucun moteur libre ne réunit des règles D&D 2024 en données, un wiki unifié et une simulation de société. Le nôtre existe, il est testé, et il est déjà séparé de l'interface (`src/core`). On emprunte des **méthodes** (Dwarf Fortress pour l'histoire, Ironsworn pour résoudre une action imprévue, les « storylets » pour la variété) et, au besoin, de petites bibliothèques, une par une et sur demande.
- **Laisser l'IA produire une donnée.** Ni chiffre, ni fait, ni page.
- **Faire du graphisme une priorité.** Un plan schématique suffit.
- **Ouvrir un chantier qui ne sert aucun des quatre piliers** sans que l'auteur le demande.

## 6. Les sources des règles

- Le SRD 5.2.1 est déjà dans le dépôt, en français (`data/srd/fr-source`, CC BY 4.0, `NOTICE.md`) : les douze classes sur vingt niveaux, une sous-classe chacune, les sorts, les monstres. Il suffit pour atteindre « jouable » sur un premier parcours complet.
- Les autres sous-classes et le reste du manuel ne sont pas sous licence libre : ils viennent des textes que l'auteur possède et fournit, saisis comme donnée personnelle (skill `saisir-regles`, jamais dans Git).

## 7. Ce que l'auteur doit encore trancher

1. Valider ce cap.
2. Le rôle de l'IA (ADR 0148) : ce cap retient **une seule façon de jouer, l'IA conteuse, à trois crans selon la machine**, plus la traduction des actions imprévues (V4-29).
3. Déplacer le hors ligne (V4-9 à V4-14) dans un backlog V5.
4. Par quelle classe commencer le chantier des règles jouables.
