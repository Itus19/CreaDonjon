# ☐ V5-17 — Une terre qui dit ce qu'elle nourrit : la capacité d'accueil par cellule · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, la fertilité d'un endroit est un croisement de champs (à la manière de Dwarf Fortress), avec un drainage déduit de la pente et de l'eau, et c'est elle qui dit où l'on vit nombreux.

**À faire.**
- Tests d'abord, dans `src/core/worldgen/milieu.ts` : la capacité d'une cellule d'après V5-9 et les lignes directrices de V5-16.
- L'histoire, les réserves de nature, la production des denrées et la contrée lisent cette seule mesure.
- Dans un monde généré, les fondations et la croissance des villes la suivent. Une carte dessinée par l'auteur garde ses villes.
- Banc de cohérence relancé ; écarts dits.

**Critères d'acceptation**
- [ ] Un marais, une plaine à blé et un versant sec de même biome n'ont pas la même capacité.
- [ ] Les fourchettes du banc tiennent, ou l'écart est expliqué et accepté par l'auteur.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-9, V5-16, et le banc de partie entière (V4-262).

**Ce qui a été fait** (à remplir à la clôture).
