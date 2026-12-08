# 0148 — Le moteur prépare, l'IA raconte : un rôle « conteuse » pour un petit modèle local

**Date :** 2026-12-08
**Statut :** proposée (relecture de Fable avant la V4, ticket V4-15 ; l'auteur tranche). Acceptée, elle amende l'ADR 0104 (« l'IA propose »), l'ADR 0113 et l'ADR 0145 (classement), et précise l'ADR 0146 (le récit s'écrit sous les yeux).

## Contexte

Cible de l'auteur (8 décembre) : le plus petit modèle local non censuré possible sur sa Surface de 16 Go, un moteur qui porte les données et la simulation, une IA qui ne fait que raconter. Or l'appel du récit (`solo_turn`) demande au modèle, en plus du texte, jusqu'à 28 champs de données sous schéma JSON, après une consigne et un contexte estimés à 8 000 à 12 000 jetons (`docs/audit/2026-12-08-petit-modele-local.md`). Sur cette machine, chaque appel dépasse son délai (essai V4-8).

## Options

- **A — Ne rien changer**, et attendre une machine ou un modèle plus forts. Le solo local reste injouable sur le poste de l'auteur.
- **B — « Conteuse » seulement, partout.** Le plus simple à maintenir, mais on perd ce qu'un grand modèle apporte déjà (inventions validées, notes pour le wiki).
- **C — Deux rôles, au choix de la partie.** Retenue.

## Décision (proposée)

1. **Le rôle de l'IA est un réglage de la partie**, dans `campaigns.table_settings.recit` (aucune migration), modifiable en cours de partie : `conteuse` ou `conteuse et force de proposition` (le fonctionnement d'aujourd'hui).
2. **En rôle « conteuse », le moteur a tout décidé avant l'appel.** Ce que l'IA proposait (déplacement, durée, ce que font, montrent, savent et disent les présents, gestes du personnage, quêtes) devient un tirage ou une lecture du moteur, à graine fixe, **donné à raconter** comme un fait établi.
3. **Un seul appel par tour, en texte simple** : ni outil, ni schéma. La parole des PNJ est dans le récit.
4. **Le texte du récit n'est jamais relu pour en tirer une donnée.** Ce que le récit ajoute de son cru n'existe pas pour le moteur : le wiki et l'état du jeu ne changent que par le moteur.
5. **Un budget, vérifié par un test** : consigne stable de 600 jetons au plus, contexte du tour de 900 au plus, rangé du plus stable au plus changeant ; récit de 80 à 200 mots. Seules les consignes utiles au tour sont envoyées.
6. **Le secret du MJ n'entre dans le contexte que s'il agit ce tour** (le moteur l'a décidé). L'exception de la règle 11 (ADR 0117) reste, en plus étroit.
7. **Le récit s'écrit sous les yeux**, avec un délai de silence au lieu d'un délai total, et un seul essai en local.
8. **Chaque famille reprise par le moteur sert les deux rôles** : dans le rôle complet, le champ correspondant disparaît du schéma dès que le moteur le couvre. Il n'y a pas deux moteurs.
9. Inchangé : règles 8, 9, 10, 12 et 13 ; le jeu reste jouable sans aucune IA.

## Conséquences

- En rôle « conteuse », l'IA n'invente plus de page ni de note pour le wiki. Ce que le monde gagne en cours de partie vient des tirages du moteur (agrégats, tables, histoire du monde).
- Le moteur grossit : cinq familles à reprendre (V4-20 à V4-24), chacune testable sans modèle, dans `src/core`.
- Tant qu'une famille n'est pas reprise, elle manque au rôle « conteuse » (par exemple : aucune quête offerte en cours de récit avant V4-24). L'écran du réglage le dit.
- Deux chemins de récit à entretenir tant que le rôle complet existe ; le point 8 les fait converger.
