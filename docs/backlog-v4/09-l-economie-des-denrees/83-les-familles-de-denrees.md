# ☐ V4-83 — Les familles de denrées : la famille de chaque objet, la production de chaque biome · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Pour qu'un prix suive la rareté, il faut savoir de quelle denrée un objet est fait et où elle se produit. Une fois le ticket fait, deux tables relues par l'auteur le disent.

**À faire.**
- Dans `docs/economie/denrees.md` : la liste fermée des familles (`specs/economie-des-denrees.md` §3), ajustée si besoin.
- **Les denrées nommées** (choix de l'auteur, 9 décembre ; spec §3.1) : une dizaine au plus, proposées à l'auteur, chacune avec sa famille et ses lieux de production.
- Ce que chaque plante cultivée de V4-72 apporte à quelle famille.
- La famille de chaque objet de l'équipement du SRD 2024 et de chaque rubrique de la carte des prix (`PRICE_LIST_GROUPS`) ; un objet composite prend sa matière principale.
- La production par biome, 13 biomes × familles, notée de 0 à 4, et les corrections du relief (montagne, côte, fleuve).
- La correspondance avec les biens d'Azgaar quand une carte en porte (noms relevés sur l'export Anteau, à titre d'exemple seulement).
- Les objets magiques : une famille à part ou hors marché ; à proposer à l'auteur.

**Sous-tâches Haiku** : lister les objets de l'équipement de `data/srd/srd-2024.json` et vérifier que chacun a sa famille.

**Critères d'acceptation**
- [x] Chaque objet d'équipement du SRD a une famille.
- [x] Chaque famille est produite par au moins un biome ou un relief.
- [ ] L'auteur a relu les deux tables.

**Dépend de.** V4-72 pour les plantes cultivées.

**Ce qui a été fait.** 9 décembre 2026, PR 265 : `docs/economie/denrees.md` : seize familles, production 13 biomes × 16 familles, corrections du relief, famille des 206 objets d'équipement du SRD (vérifié par script), rubriques de la carte des prix, dix denrées nommées (gardées par l'auteur), correspondance avec les 71 biens de l'export Anteau, objets magiques sur un marché de connaisseurs (choix de l'auteur, V4-102). **Reste** : la relecture de l'auteur ; le ticket se coche alors.
