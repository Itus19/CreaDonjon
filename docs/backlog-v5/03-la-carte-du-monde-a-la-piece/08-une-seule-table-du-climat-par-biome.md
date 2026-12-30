# ☐ V5-8 — Une seule table du climat par biome · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** La météo lit `BIOME_NORMALS` (`src/core/weather/climate.ts`), l'histoire et la fertilité lisent `CLIMAT_DU_BIOME` (`src/core/worldgen/milieu.ts`), et les deux ne disent pas la même chose (taïga −2 °C contre 1 °C, toundra −10 contre −5, glacier −20 contre −10, marin 14 contre 10 ; `docs/audit/2026-12-30-generation-de-carte.md` §4.3). Une fois le ticket fait, une ville sans climat importé a le même hiver dans son ciel et dans ses récoltes.

**À faire.**
- Tests d'abord : pour chacun des treize biomes, la météo et le milieu lisent la même température et la même humidité.
- Une seule table, dans un fichier que les deux lisent sans cycle d'import ; l'amplitude des saisons y reste.
- Choisir les valeurs une fois, d'après des ordres de grandeur terrestres, et dire dans le ticket lesquelles ont bougé.
- Relancer le banc de cohérence (`npm run apercu:budget`) : dire quelles fourchettes bougent. Les villes d'une carte d'Azgaar ont un climat importé et ne changent pas.

**Critères d'acceptation**
- [ ] Une seule table dans le noyau ; l'autre a disparu.
- [ ] Le banc de cohérence ne s'écarte pas plus qu'avant, ou l'écart est expliqué.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. Peut partir tout de suite, sans attendre le reste du thème.

**Ce qui a été fait** (à remplir à la clôture).
