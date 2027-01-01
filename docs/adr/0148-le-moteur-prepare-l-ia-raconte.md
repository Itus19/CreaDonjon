# 0148 — Le moteur prépare, l'IA raconte : une IA conteuse, à trois crans selon la machine

**Date :** 2026-12-08
**Statut :** acceptée le 8 décembre 2026, avec le cap du projet (`docs/CAP.md`). L'auteur a retenu une seule façon de jouer, réglée par cran, plutôt que les deux rôles d'abord proposés (option C). Amende l'ADR 0104 (« l'IA propose »), l'ADR 0113 et l'ADR 0145 (classement), et précise l'ADR 0146 (le récit s'écrit sous les yeux).

## Contexte

Cible de l'auteur (8 décembre) : le plus petit modèle local non censuré possible sur sa Surface de 16 Go, un moteur qui porte les données et la simulation, une IA qui ne fait que raconter. Or l'appel du récit (`solo_turn`) demande au modèle, en plus du texte, jusqu'à 28 champs de données sous schéma JSON, après une consigne et un contexte estimés à 8 000 à 12 000 jetons (`docs/audit/2026-12-08-petit-modele-local.md`). Sur cette machine, chaque appel dépasse son délai (essai V4-8).

## Options

- **A — Ne rien changer**, et attendre une machine ou un modèle plus forts. Le solo local reste injouable sur le poste de l'auteur.
- **B — « Conteuse » seulement, partout.** Le plus simple à maintenir, mais on perd ce qu'un grand modèle apporte déjà (inventions validées, notes pour le wiki).
- **C — Deux rôles, au choix de la partie.** Proposée d'abord ; écartée par l'auteur, qui veut que l'app tourne toujours de la même façon.
- **D — Une seule façon de jouer, l'IA conteuse, avec un cran selon la machine.** Retenue : c'est l'option B, plus un réglage qui adapte la richesse du récit au modèle.

## Décision

1. **Une seule façon de jouer : l'IA conte.** Petit ou grand modèle, les règles, les jets, ce que font les PNJ et l'état du monde sont les mêmes. Seul le récit est plus ou moins riche.
   **Le cran** (`petit`, `moyen`, `grand`) est un réglage de la partie, dans `campaigns.table_settings.recit` (aucune migration), modifiable en cours de partie. Il règle la longueur du récit (de 80 à 200 mots, jusqu'à 300 à 400), la matière donnée au modèle (les faits du tour seuls, ou en plus les récits précédents, le détail des présents, des passages du wiki) et la longueur des consignes de style. L'app peut proposer un cran d'après la vitesse mesurée du modèle.
2. **Le moteur a tout décidé avant l'appel.** Ce que l'IA proposait (déplacement, durée, ce que font, montrent, savent et disent les présents, gestes du personnage, quêtes) devient un tirage ou une lecture du moteur, à graine fixe, **donné à raconter** comme un fait établi.
3. **Un seul appel par tour, en texte simple** : ni outil, ni schéma. La parole des PNJ est dans le récit.
4. **Le texte du récit n'est jamais relu pour en tirer une donnée.** *(1er janvier 2027, V4-317 : le texte de la plume peut être donné à un modèle minuscule qui le reformule, au cran « reformulé » ; un garde compare les deux textes, et aucun des deux n'est relu comme une donnée.)* Ce que le récit ajoute de son cru n'existe pas pour le moteur : le wiki et l'état du jeu ne changent que par le moteur.
5. **Un budget par cran, vérifié par un test.** Au cran `petit` : consigne stable de 600 jetons au plus, contexte du tour de 900 au plus, récit de 80 à 200 mots. Toujours rangé du plus stable au plus changeant. Seules les consignes utiles au tour sont envoyées.
6. **Le secret du MJ n'entre dans le contexte que s'il agit ce tour** (le moteur l'a décidé). L'exception de la règle 11 (ADR 0117) reste, en plus étroit.
7. **Le récit s'écrit sous les yeux**, avec un délai de silence au lieu d'un délai total, et un seul essai en local.
8. **L'ancien chemin disparaît famille par famille.** Tant que le moteur n'a pas repris une famille de champs (V4-20 à V4-24), l'ancien appel structuré reste disponible pour un grand modèle, comme transition ; il n'est pas une seconde façon de jouer à entretenir. *(27 décembre : V4-20 a repris les déplacements et la durée, V4-21 ce que font et montrent les présents, V4-22 ce qu'ils disent, V4-23 les gestes du personnage, ses hauts faits et ses surnoms. 28 décembre : V4-24 a repris les quêtes, leurs étapes et l'aide aux intrigues. Vingt-six champs sont partis ; restent `npc_reaction` et `world_note`.)*
9. **Comprendre une action imprévue** reste ouvert à un modèle, mais seulement comme traducteur vers un vocabulaire fermé (V4-29) : il range, le moteur tranche.
10. Inchangé : règles 8, 9, 10, 12 et 13 ; le jeu reste jouable sans aucune IA.

## Conséquences

- L'IA n'invente plus de page ni de note pour le wiki. Ce que le monde gagne en cours de partie vient des tirages du moteur (agrégats, tables, histoire du monde).
- Le moteur grossit : cinq familles à reprendre (V4-20 à V4-24), chacune testable sans modèle, dans `src/core`.
- Tant qu'une famille n'est pas reprise, elle manque au chemin en texte simple (par exemple : aucune quête offerte en cours de récit avant V4-24). L'écran du réglage le dit.
- Une machine plus forte ne change pas le jeu : elle le raconte mieux.
