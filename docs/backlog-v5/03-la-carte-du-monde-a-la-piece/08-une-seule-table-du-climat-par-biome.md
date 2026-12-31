# ☑ V5-8 — Une seule table du climat par biome · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** La météo lit `BIOME_NORMALS` (`src/core/weather/climate.ts`), l'histoire et la fertilité lisent `CLIMAT_DU_BIOME` (`src/core/worldgen/milieu.ts`), et les deux ne disent pas la même chose (taïga −2 °C contre 1 °C, toundra −10 contre −5, glacier −20 contre −10, marin 14 contre 10 ; `docs/audit/2026-12-30-generation-de-carte.md` §4.3). Une fois le ticket fait, une ville sans climat importé a le même hiver dans son ciel et dans ses récoltes.

**À faire.**
- Tests d'abord : pour chacun des treize biomes, la météo et le milieu lisent la même température et la même humidité.
- Une seule table, dans un fichier que les deux lisent sans cycle d'import ; l'amplitude des saisons y reste.
- Choisir les valeurs une fois, d'après des ordres de grandeur terrestres, et dire dans le ticket lesquelles ont bougé.
- Relancer le banc de cohérence (`npm run apercu:budget`) : dire quelles fourchettes bougent. Les villes d'une carte d'Azgaar ont un climat importé et ne changent pas.

**Critères d'acceptation**
- [x] Une seule table dans le noyau ; l'autre a disparu.
- [x] Le banc de cohérence ne s'écarte pas plus qu'avant, ou l'écart est expliqué.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. Peut partir tout de suite, sans attendre le reste du thème.

**Ce qui a été fait** (31 décembre 2026). La table vit dans `src/core/worldgen/climatDuBiome.ts` (`CLIMAT_DU_BIOME` : température, pluie et humidité, amplitude des saisons). La météo, la fertilité, l'histoire et la réserve sauvage la lisent ; elle n'importe que le type du biome, donc aucun cycle. `BIOME_NORMALS` a disparu.

| Biome | Température avant (ciel / terre) | Maintenant | Pluie avant (ciel / terre) | Maintenant |
|---|---|---|---|---|
| Marin | 14 / 10 | 14 | 70 / 60 | 70 |
| Désert chaud | 26 / 25 | 26 | 5 / 8 | 5 |
| Désert froid | 6 / 5 | 6 | 10 / 15 | 12 |
| Savane | 25 / 22 | 25 | 40 / 35 | 40 |
| Prairie | 10 / 12 | 10 | 40 / 40 | 40 |
| Forêt tropicale à saisons | 25 / 25 | 25 | 60 / 65 | 60 |
| Forêt tempérée de feuillus | 11 / 9 | 10 | 55 / 60 | 60 |
| Forêt tropicale humide | 26 / 25 | 26 | 90 / 85 | 90 |
| Forêt tempérée humide | 10 / 9 | 10 | 85 / 80 | 85 |
| Taïga | −2 / 1 | −1 | 45 / 45 | 45 |
| Toundra | −10 / −5 | −8 | 30 / 25 | 30 |
| Glacier | −20 / −10 | −20 | 20 / 20 | 20 |
| Zone humide | 12 / 10 | 11 | 80 / 80 | 80 |

L'amplitude des saisons n'a pas bougé. Banc de cohérence (Anteau sur 3 graines, monde d'essai sur 20, 2 000 ans) : aucun chiffre ne change en dehors des temps de calcul, parce que toutes leurs villes ont un climat importé. Les 32 écarts affichés à 3 graines étaient déjà là avant. Seuls changent les lieux sans climat importé : villes écrites à la main, mondes sans carte.
