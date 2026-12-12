# ☑ V4-155 — Poser vite les jetons du combat à la table, sur une grille de 1,50 m · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demandé par l'auteur le 11 décembre 2026. À la table avec une MJ humaine, recopier en quelques secondes la disposition des figurines sur le plan du combat, puis les déplacer à la main ; le moteur (auras, zones, attaques d'opportunité, poussée) lit déjà ces positions. Le plan actuel (`PlanCombat`, ADR 0077) est sans grille.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Grille de cases de 1,50 m dans `PlanCombat` : les jetons s'aimantent au centre d'une case (les positions restent en mètres, `pos_x`/`pos_y`, sans migration).
- Distances affichées « N cases · M m », diagonale = 1 case (règles 2024) : une fonction pure dans `lib/ui/planCombat.ts`, tests d'abord.
- Pose rapide : la réserve « À poser » existante, plus « Tout ranger ». Pas de saisie de distances (esquisse A retenue).
- Pendant qu'on glisse un jeton à son tour : les cases restantes de son mouvement s'affichent (le décompte existe, `combatPositions.ts`, terrain difficile compté double).
- Le zoom et le déplacement du plan existants sont gardés (molette, pincement, glisser le fond) ; glisser un jeton ne déplace jamais le plan.
- Rester compatible avec la pastille « Dans l'aura de… » (V4-146) : sans jetons elle sert, avec jetons l'aura se lit sur le plan.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Quatre PJ et un monstre se posent en moins d'une minute ; chaque jeton occupe une case.
- [x] Les distances s'affichent en cases et en mètres ; une diagonale compte une case.
- [x] Glisser un jeton à son tour montre les cases restantes ; les zones et auras suivent.
- [x] Le solo et la vue filtrée des joueuses ne régressent pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V3.1-170, V4-108.

**Ce qui a été fait** (12 décembre 2026). Grille de 1,50 m dans `PlanCombat` : motif de lignes, jeton aimanté au centre d'une case libre (`centreDeCase`, `caseLibre`), distances « N cases · M m » (`casesEntre`, diagonale = 1 case), compteur de cases restantes ou de trop au-dessus du jeton glissé à son tour (`casesRestantes`), bouton « Tout ranger ». Tests dans `lib/ui/planCombat.test.ts`, planche `plan-combat` à jour. Limite : le mouvement du tour vient de la dernière réponse du serveur ; le compteur n'apparaît donc qu'après un premier déplacement du tour.
