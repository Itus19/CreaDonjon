# ☐ V4-206 — Les autres rangées passent sur le composant commun · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, il ne reste aucune rangée d'action écrite à part.

**À faire.**
- Forme : la rangée d'action (§2.2).
- Y passer `RangeesObjetsJetes`, `SeLibererDeZone` (se libérer, éteindre, retendre, ramasser, libérer un allié), `SeTenirPret`, `ChoixDeLActionRestante`, `LigneDeSelle`, `LumiereDeLaCreature`, et les actions de base du volet de combat.
- Le bouton d'une rangée qui a un choix s'écrit « Verbe ▸ » (§4).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Plus aucun composant de `components/shell/combat/` ni de `components/shell/initiative/` ne dessine sa propre rangée.
- [ ] Les tests de ces gestes passent sans changement de comportement.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-205.

**Ce qui a été fait** (à remplir à la clôture).
