# ☑ V5-9 — Garder le climat et le vent de chaque cellule ; lire le climat d'un endroit quelconque · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'import ne garde la température et la pluie d'Azgaar que sous les villes ; le vent n'est pas gardé du tout (`docs/audit/2026-12-30-generation-de-carte.md` §4.2). Hors des villes, le moteur prend le climat de la ville la plus proche, même derrière un col. Une fois le ticket fait, tout point de la carte a son climat.

**À faire.**
- Tests d'abord, sur une petite carte d'essai : `climatDe(géométrie, point)` rend température, pluie, altitude, côte et vent dominant de la cellule.
- À l'import (`azgaar/geometry.ts`), garder par cellule la température et la pluie, quantifiées sur un octet chacune, et la bande de vent de sa latitude. Champs facultatifs du bloc `map_geometry` : une carte importée avant reste lisible et retombe sur le climat des villes.
- Le voyage et la contrée d'un tronçon (`nature/pays.ts`) lisent le climat de l'endroit, plus celui de la ville proche.
- Dire le poids ajouté au bloc (cible : moins de 30 ko sur Anteau) et vérifier qu'aucune requête ne s'ajoute par tour.
- Relire dans le code d'Azgaar (dépôt public, non minifié) comment il calcule vents et pluie, et l'écrire en dix lignes dans `specs/generation-du-monde.md` §8.

**Critères d'acceptation**
- [x] Le climat d'un point quelconque est lisible dans le noyau, testé.
- [x] Une carte importée avant ce ticket se joue sans changement.
- [x] Le poids ajouté est mesuré et écrit ici.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien.

**Ce qui a été fait** (31 décembre 2026).

- **À l'import**, le bloc `map_geometry` garde la température et la pluie de chaque cellule (`cells.temp`, `cells.prec`) et, une fois pour la carte, de quoi lire la latitude, l'altitude et le vent (`climate`). Le vent n'est pas répété par cellule : il se déduit de la latitude. Les deux formats de vents d'Azgaar (avant et depuis 1.163) se lisent.
- **`climatDe(géométrie, point)`** (`src/core/worldgen/climatDeLaCarte.ts`) rend température, pluie, altitude, côte, latitude et vent dominant. Sur Anteau, il redonne la température, la pluie et la côte des 681 villes, telles que l'import les pose.
- **En route**, un départ ou un nouveau cap fige dans chaque tronçon les pays traversés, le long du tracé de la carte. La météo, l'altitude (la marche en haute altitude ne coûte plus double que là où l'on est vraiment haut), la saison et la réserve des bêtes les lisent. Le demi-tour les retourne.
- **Poids** : +26 ko sur Anteau (441 → 467 ko). **Requêtes** : une lecture au départ et à chaque nouveau cap, aucune en chemin.
- **Une carte ou un voyage d'avant** se joue comme avant. Pour en profiter, il faut réimporter la carte : le fichier d'Azgaar n'est pas gardé.
- **Ce qui reste à la ville la plus proche** : la réserve sauvage et ses espèces (le biome de la contrée), jusqu'à la contrée à la demande (V5-11) ; les fronts (la graine du ciel) et l'usage du vent, jusqu'à V5-15. Un sentier vers un lieu d'aventure garde le climat de sa ville, parce que la carte ne place pas ces lieux.
