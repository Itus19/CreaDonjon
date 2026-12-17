# ☑ V4-186 — Se déplacer autrement, fin : le Mur d'épines et le Mur de vent (PR 379) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-182 (13 décembre 2026). Le personnage grimpe, nage, vole et saute au bon coût, en solo comme à la table ; restent les cas qui demandent une donnée que le plan n'a pas encore (la hauteur) ou une autre PR.

**À faire.** (revu le 13 décembre 2026 : tout le reste est fait en V4-182 ; ne restent que les deux murs de la PR 379)
- **Le Mur d'épines** (V4-181, PR 379) : le coût du pas en solo lit le terrain difficile des zones (`sceneEn`), pas encore le `movement_cost` d'un mur.
- **Le Mur de vent** (PR 379) : `murQuiBloqueLePas` et `arretAvantLeMur` prennent un `Passant { vole?, taille?, etats? }` ; à la table, `passantDe` (combatPositions) ne passe que les états. Une fois la 379 fusionnée, y passer `vole: true` quand le pas vole (allure « vol » ou marque `en_vol`, `hauteurEnVol`), et en solo `scene.enVol`.

**Critères d'acceptation**
- [x] Traverser un Mur d'épines en solo coûte quatre mètres par mètre (test).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-182, V4-92, V4-181.

**Ce qui a été fait** (17 décembre 2026, sans migration, sans écran).
- Noyau (`zones.ts`) : `facteurDesZonesEn` (2 en terrain difficile, le `movement_cost` du mur qu'on traverse, le plus fort) et `zonesDuPas` (les zones qui touchent la créature, plus tout mur lent : la haie d'épines ralentit tout le monde, son lanceur compris).
- Solo : `facteurDesZonesPour` (`deplacementSolo.ts`) lit le coût du mur, pour le pas du PJ comme pour celui des PNJ ; à la table, `coutDuPasPour` prend aussi le mur pour son lanceur.
- Mur de vent à la table : `passantDe` reçoit le vol (allure « vol » ou marque `en_vol`) et la taille (fiche du PJ, sinon `profilDeLaLigne`, lue seulement quand un mur n'arrête que les petits volants). Le pas d'une joueuse est refusé (`wall`) ; le MJ le voit au journal. Le solo passait déjà `scene.enVol`.
- Tests : `mursEtSilence.test.ts` (traverser la haie sur le plan, quatre mètres par mètre), `combatPositionsMurDeVent.test.ts`.
