# ☑ V4-179 — Les murs, suite : le mur en solo, à l'apparition, qu'on brise, et les autres murs du SRD · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] En solo, « je lance Mur de feu entre moi et les gobelins » pose le mur, et le gobelin qui finit son tour du côté brûlant est brûlé.
- [x] Un monstre dans un Silence ne lance pas de sort à composante verbale.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-143.

**Ce qui a été fait (13 décembre 2026).**
- **Le mur en solo** (esquisse C) : `zonesDeSortEnSolo.ts` (`poserLaZoneEnSolo`) lance le sort par `activateFeature` (concentration déjà tenue par le tour solo : `concentrationTenue`), puis `murEntreLanceurEtCibles` (`zones.ts`) pose une ligne perpendiculaire à 1,5 m devant les cibles nommées (ou l'adversaire le plus proche), le côté actif vers elles ; un anneau se centre sur elles ; la forme se lit dans la phrase (`varianteNommee` : « anneau », « globe »). Une autre zone de sort (Silence, Toile d'araignée) se pose au centre des cibles. Le tour des PNJ lit les zones : fin de tour du PJ et des PNJ (`zonesAuMomentEnSolo`, `finDuRoundSolo`), pas arrêté avant un mur qui bloque (`arretAvantLeMur`), sorts verbaux refusés sous Silence.
- **À l'apparition** (moment `appear`, la première pose du mur) : `apparitionDuMur` (`zonesALaTable.ts`) repousse hors du mur qui s'y trouve (`wall.pushes_out` : Mur de force, de pierre, de glace, du côté où se tient la créature), puis joue les coups `appear` de qui était dans le mur (Mur de feu, d'épines, de glace : sauvegarde de Dextérité, moitié sur une réussite).
- **Le pas refusé** : une joueuse ne traverse plus un mur qui bloque (`combatPositions.ts`, 409 « Un mur bloque le passage ») ; le MJ déplace librement, noté au journal ; le personnage solo s'arrête (`pasDuPjEnCombat`).
- **L'abri d'un mur** : `wall.cover` (Barrière de lames : Abri supérieur, +5) ; `abriDesMurs` rend l'abri total d'un mur qui bloque, sinon le plus fort.
- **Les autres murs** : Barrière de lames (6d10 force, terrain difficile), Mur d'épines (7d8 perforants à l'apparition, tranchants ensuite, vue bloquée), Mur de glace (repousse, 10d6 froid, +2d6 par niveau).
- **Silence** : immunité au tonnerre dans la sphère (`modificateursDesZones`, lue pour les créatures par `defensesAvecLesZones`) ; un monstre à la table ne lance pas de sort verbal depuis un Silence (`sous_silence`).
- **Briser un mur** (esquisse A de l'auteur, 13 décembre : des pans qu'on vise) : `wall.panels` (longueur, CA, PV, immunités, résistances, vulnérabilités, `broken_by`) et `wall.destroyed_by`. Les dégâts d'un pan sont une marque `pan:<rang>:<dégâts>` sur l'objet du sort du mur (aucune migration) ; un pan à 0 PV est une brèche où le pas et la vue passent (`brechesDuMur`, `dansLeMur`, `traverseLeMur`). À la table, le pan se vise comme une créature (`targeted-roll` avec `pan`, `pansDeMur.ts`) : toucher le pan sur le plan ouvre sa ligne (« CA 12 · PV 6/30 ») et « Attaquer ce pan », qui le met en tête des cibles de l'outil de dés ; la Désintégration ouvre un pan, ou fait tomber un Mur de force entier. En solo, « je frappe le mur » vise le pan debout le plus proche du personnage.
- **Reste** (ticket V4-181, fait dans la même PR 379) : Mur de vent et Mur prismatique, le quadruple du Mur d'épines (joué en terrain difficile), le côté choisi par le lanceur pour la poussée, la nappe d'air glacial, l'effondrement des pans voisins, les zones lues par les demandes de sauvegarde.

