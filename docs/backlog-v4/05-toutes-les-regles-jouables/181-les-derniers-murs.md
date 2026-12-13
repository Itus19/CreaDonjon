# ☐ V4-181 — Les derniers murs : Mur de vent, Mur prismatique et ce que V4-179 laisse à la main · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-179 (13 décembre, ADR 0172) a laissé : deux murs du SRD qu'aucune brique ne joue encore, et des détails des murs joués qui restent à la main.

**À faire.**
- **Lire d'abord** : `docs/adr/0172-le-mur-est-une-zone-qui-dure.md` (et sa suite V4-179), `src/core/rules/zones.ts` (murs et pans), `src/server/services/pansDeMur.ts`.
- **Mur de vent** : les projectiles et les gaz qui le traversent, la sauvegarde de Force à l'apparition.
- **Mur prismatique** : ses sept couches, chacune avec sa sauvegarde et son effet, et les sorts qui en défont une.
- **Mur d'épines** : le quadruple du déplacement à travers la haie (aujourd'hui le double, en terrain difficile).
- **La poussée d'un mur** du côté que choisit le lanceur (aujourd'hui, du côté où se tient la créature).
- **Mur de glace** : la nappe d'air glacial d'une section détruite (sauvegarde de Constitution, 5d6 froid).
- **Mur de pierre** : l'effondrement des pans voisins, au choix du MJ.
- **Les demandes de sauvegarde** (`saveRequests`) et les défenses d'un PNJ du wiki lisent les modificateurs des zones (immunité au tonnerre du Silence).

**Critères d'acceptation**
- [ ] Un projectile tiré à travers un Mur de vent rate d'office.
- [ ] Traverser un Mur d'épines coûte quatre mètres par mètre.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-179.
