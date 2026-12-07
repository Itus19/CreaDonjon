# ☐ V3.2-190 — L'économie : production, commerce par les routes, trésors, âges d'or et crises · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** La richesse d'une ville est figée et ne dépend de rien. Le commerce, l'impôt et les crises n'existent pas, alors qu'ils décident de la montée et de la chute des États.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Import Azgaar : les biens et leurs rendements par biome quand la carte les donne ; sinon une table par biome dans le noyau.
- `sim/economie.ts` : production, volume d'échange par lien (modèle gravitaire), coupé par la guerre et l'embargo ; richesse des villes ; trésor des États (impôt, armée).
- Événements « âge d'or » et « crise » quand la richesse d'un État s'écarte nettement de sa moyenne du siècle.
- La richesse du présent est rendue dans la chronique (bloc `settlement`, `wealth`).

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une guerre coupe le commerce entre les deux camps et fait baisser leur richesse (test).
- [ ] Un trésor vide fait baisser la stabilité (test).
- [ ] La richesse du présent d'une ville sort de la simulation, pas d'une constante (test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
