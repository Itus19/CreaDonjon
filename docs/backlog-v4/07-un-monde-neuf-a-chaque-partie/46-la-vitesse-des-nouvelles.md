# ☑ V4-46 — Les nouvelles voyagent à la vitesse des routes · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** En partie, les grands événements d'une ville arrivent ailleurs comme rumeur (V3.2-35), sans délai lié à la distance. Une fois le ticket fait, une nouvelle met le temps d'un cheval ou d'un navire, et une ville lointaine peut l'ignorer encore.

**À faire.**
- Dans `src/core`, tests d'abord : le délai d'une nouvelle d'après le réseau de routes et de mers (celui des voyages, ADR 0139), la saison et l'état des routes (guerre, épidémie).
- Une nouvelle se déforme en chemin (comme les rumeurs sur le personnage, V3.2-169) et peut être contredite par une suivante.
- Ce qu'un présent sait du monde dépend du lieu et du jour ; le personnage peut apporter une nouvelle, et cela compte (attitude, réputation).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une nouvelle n'est connue dans une ville qu'après son délai de route (test).
- [x] Le personnage qui arrive avant elle peut l'annoncer (test).

**Dépend de.** Rien.

**Ce qui a été fait** (27 décembre 2026, spec `specs/vie-du-monde.md` §8.1).
- Le délai d'une nouvelle suit les routes et les mers de la carte ; l'hiver, la guerre et l'épidémie le rallongent. Les rumeurs des villes et la réputation du personnage s'en servent.
- Une nouvelle se déforme avec la distance, puis une suivante la corrige.
- Le récit sait ce que les gens d'ici ignorent encore ; le personnage peut l'annoncer, ce qui compte pour l'attitude des présents et sa réputation.
- Aucune migration : tout vit dans la scène.