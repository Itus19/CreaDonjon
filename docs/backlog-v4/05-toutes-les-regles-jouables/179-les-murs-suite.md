# ☐ V4-179 — Les murs, suite : le mur en solo, à l'apparition, qu'on brise, et les autres murs du SRD · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-143 (13 décembre, ADR 0172) a laissé : le mur est joué à la table, posé par deux touches ; restent le solo, ce que fait un mur quand il apparaît, les murs qu'on brise, et les autres murs du SRD.

**À faire.**
- **Lire d'abord** : `docs/adr/0172-le-mur-est-une-zone-qui-dure.md`, `src/core/rules/zones.ts` (section des murs), `src/server/services/poserUnMur.ts`.
- **Le mur en solo** (esquisse C, déjà montrée) : sans plan sous les doigts, le moteur place le mur entre le lanceur et la cible nommée, perpendiculaire, le côté brûlant vers elle ; le tour des PNJ lit le mur (passage, vue, abri, côté brûlant).
- **À l'apparition** : la sauvegarde de Dextérité du Mur de feu (et du Mur d'épines) pour les créatures prises dans la zone ; la créature repoussée d'un côté (Mur de force, de pierre, de glace).
- **Refuser le pas** d'une joueuse qui traverse un mur qui bloque (lire les zones avant d'écrire la place), au lieu de le signaler.
- **Briser un mur** : Mur de glace et Mur de pierre ont une CA et des PV par pan ; Désintégration détruit un Mur de force.
- **Les autres murs** : Mur de glace, Mur d'épines (terrain à 4 m par mètre), Mur de vent, Mur prismatique, Barrière de lames.
- **Silence** : l'immunité au tonnerre dans la sphère ; les sorts de monstre (`monstresALaTable.ts`) et de PNJ en solo lancés depuis un Silence.

**Critères d'acceptation**
- [ ] En solo, « je lance Mur de feu entre moi et les gobelins » pose le mur, et le gobelin qui finit son tour du côté brûlant est brûlé.
- [ ] Un monstre dans un Silence ne lance pas de sort à composante verbale.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-143.
