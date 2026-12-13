# ☑ V4-181 — Les derniers murs : Mur de vent, Mur prismatique et ce que V4-179 laisse à la main · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Un projectile tiré à travers un Mur de vent rate d'office.
- [x] Traverser un Mur d'épines coûte quatre mètres par mètre.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-179.

**Ce qui a été fait (13 décembre, PR 379, avec V4-179, sur le « Compléter d'abord » de l'auteur).**
- **Mur d'épines** : `wall.movement_cost` (4) ; `coutDuPas` compte chaque tronçon au plus grand des facteurs (terrain difficile 2, mur 4).
- **Mur de glace** : un coup `where: "breach"` frappe qui entre dans la brèche d'un pan brisé (Constitution, (niveau − 1)d6 froid, moitié sur une réussite).
- **Mur de vent** (`wind-wall`) : Force 4d8 contondants à l'apparition ; `wall.blocks_projectiles` : une flèche, un carreau ou une arme à munitions tiré à travers rate (`estUnProjectile`, `murQuiDevie`), à la table (`targetedRoll`) comme pour les PNJ en solo (`soloNpcTurns`).
- **Mur prismatique** (`prismatic-wall`, ligne ou globe, 10 minutes sans concentration) : le traverser, ce sont sept sauvegardes de Dextérité (12d6 feu, acide, foudre, poison, froid ; Entravé ; Aveuglé) ; le lanceur et les créatures désignées passent ; opaque ; il arrête les projectiles ordinaires.
- **Côté de la poussée** (esquisse A de l'auteur : une flèche par créature) : `poussesHorsDuMur` prend `retourne` ; à la table, le mur tracé reste en aperçu (`apercuDeLaPoussee`) tant que le lanceur n'a pas validé, une touche sur une créature retourne sa flèche ; la route `wall` prend `retournes`. En solo, `retournesParLeLanceur` : ses adversaires loin de lui, ses alliés de son côté.
- **Effondrement** (esquisse A : voisins proposés à la chute) : toucher une brèche ouvre « pan N · tombé » ; le MJ seul y voit « Faire tomber le pan N » pour chaque voisin debout (`faireTomberUnPan`, route `wall` avec `faireTomber`).
- **Silence et zones dans les demandes de sauvegarde** : `saveRequests` passe par `defensesAvecLesZones` (le personnage par une lecture signée, le MJ par `targetDamageDefenses` avec les zones).
- Aucune migration.

**Reste à la main** (écarts de couverture, mot pour mot dans `playable-2024.json`) : Mur de vent (gaz et brouillards repoussés, petites créatures volantes et forme gazeuse arrêtées, forme libre) ; Mur prismatique (lumière, aveuglement à 6 m, destruction couche par couche, compte des sauvegardes de la couche indigo, exil de la couche violette, attaques magiques et sorts arrêtés par les couches orange et indigo, pose sur une créature).
