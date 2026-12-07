# ☐ V3.2-192 — Tenir le présent de la carte : convergence et règlement final · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option A (si l'auteur la choisit) : le passé est libre, mais la simulation doit aboutir exactement aux États, aux villes et aux populations de la carte, chaque écart ayant une cause écrite.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/convergence.ts` : dans les derniers 15 % de la durée (30 ans au moins), issues de guerre orientées, États du présent nés par sécession ou colonie, États absents du présent poussés vers la chute, populations tirées vers celles de la carte, guerres de la carte imposées (spec §6).
- Règlement final : traités, ralliements, indépendances datés dans les dernières années, pour ce qui reste.
- Si l'auteur choisit B : à la place, l'import réécrit les États des cellules d'Azgaar d'après la simulation.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Pour dix graines, l'état final a exactement les États, les maîtres de villes et les capitales de la carte (test).
- [ ] La population finale de chaque ville est celle de la carte (test).
- [ ] Chaque changement de maître du règlement final est un événement daté dans le journal (test).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).
