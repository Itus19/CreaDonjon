# ☐ V4-208 — Le plan découpé en calques, sans rien changer à l'écran · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** `PlanCombat` porte treize cents lignes et un mode par ticket. Une fois le ticket fait, il est découpé en calques (jetons, zones, murs, terrain, pièges, lumière) et un seul état dit quel outil est en cours ; l'écran ne change pas.

**À faire.**
- Forme : le geste sur le plan (§2.3), préparation.
- À faire quand les fils qui touchent encore au plan (murs, lumières) ont fusionné.
- Un état unique de l'outil en cours, à la place des props par mode ; un calque par fichier.
- Aucune différence visible ; aucune requête de plus.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Aucun fichier du plan ne dépasse 400 lignes.
- [ ] Les tests du plan passent sans changement ; une capture avant et après est identique sur trois scènes.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (à remplir à la clôture).
