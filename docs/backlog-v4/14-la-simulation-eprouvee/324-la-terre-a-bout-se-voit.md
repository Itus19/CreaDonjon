# ☐ V4-324 — La terre à bout se voit : réserve, étal et raison dite · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche `terres` garde les terres qui ont cédé (`history_present.land`), mais en partie seule une phrase du récit le dit. Une fois le ticket fait, la personne qui joue le constate sans modèle : on trouve moins à cueillir et à chasser, la ressource épuisée manque à l'étal, et le moteur dit pourquoi.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- `nature/reserve.ts` lit `land` : la réserve du pays baisse selon la nature de la ruine (sol lessivé, forêt rasée, mine vidée…).
- `economie/abondance.ts` et `prix.ts` : la ressource épuisée de la ville n'est plus abondante ; la raison rendue nomme la terre (« les coupes sont à blanc depuis l'an … »).
- La page de la ville garde sa ligne ; la plume reçoit le fait.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [ ] Dans une ville dont la forêt a cédé, le bois n'est plus abondant et la raison le dit (test du noyau).
- [ ] La réserve de cueillette d'un pays à la terre lessivée est plus basse qu'à côté (test).
- [ ] Un monde sans `land` se comporte comme avant.

**Dépend de.** V4-263. Indépendant du banc.

**Ce qui a été fait** (à remplir à la clôture).
