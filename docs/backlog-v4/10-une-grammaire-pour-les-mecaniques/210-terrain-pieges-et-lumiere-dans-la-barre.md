# ☐ V4-210 — Terrain, pièges et lumière entrent dans la barre du plan · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, les obstacles et abris, l'eau et la hauteur, les pièges et les halos passent par la barre du plan et son mode de pose.

**À faire.**
- Forme : le geste sur le plan (§2.3).
- Les pinceaux d'obstacles et de pièges deviennent les outils « Terrain » et « Pièges » ; leurs barres propres disparaissent.
- En solo, `PlanDeLaPiece` reprend la barre en lecture (rien à poser).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Plus aucun bouton de mode hors de la barre du plan.
- [ ] Une joueuse ne voit que les outils qui la concernent (règle 5 : rien d'un piège non repéré).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-209.

**Ce qui a été fait** (à remplir à la clôture).
