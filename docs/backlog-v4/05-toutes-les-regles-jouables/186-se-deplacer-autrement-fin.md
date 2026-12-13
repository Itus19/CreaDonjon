# ☐ V4-186 — Se déplacer autrement, fin : les murs de la PR 379, la hauteur à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-182 (13 décembre 2026). Le personnage grimpe, nage, vole et saute au bon coût, en solo comme à la table ; restent les cas qui demandent une donnée que le plan n'a pas encore (la hauteur) ou une autre PR.

**À faire.** (revu le 13 décembre 2026, après le complément de V4-182 : vol avec hauteur, chute, hauteur des meubles, élan, eau, paroi, vide, jet d'atterrissage et allure des monstres sont faits)
- **Le Mur d'épines** (V4-181, PR 379) : le coût du pas en solo lit le terrain difficile des zones (`sceneEn`), pas encore le `movement_cost` d'un mur.
- **Le Mur de vent** (PR 379) : `murQuiBloqueLePas` et `arretAvantLeMur` prennent un `Passant { vole?, taille?, etats? }` ; à la table, `passantDe` (combatPositions) ne passe que les états. Une fois la 379 fusionnée, y passer `vole: true` quand le pas vole (allure « vol » ou marque `en_vol`, `hauteurEnVol`), et en solo `scene.enVol`.
- **La hauteur à la table** : les cases peintes n'ont pas de hauteur ; un saut à la table passe au-dessus de tout (le solo lit `hauteurDuMeuble`).
- **La chute vue de la joueuse** : seul le MJ a la fenêtre de chute ; la joueuse voit le badge tomber et ses PV baisser. Une créature en vol stationnaire : le MJ choisit « se pose sans dommage ».
- **L'élan** : vérifié (3 m libres derrière), payé, mais le jeton ne recule pas sur le plan pour le prendre.

**Critères d'acceptation**
- [ ] Traverser un Mur d'épines en solo coûte quatre mètres par mètre (test).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-182, V4-92, V4-181.

**Ce qui a été fait** (à remplir à la clôture).
