# ☑ V3.2-224 — Le chemin et la durée d'un voyage, calculés par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Savoir, avant de partir, par où passe la route, combien de kilomètres, combien d'heures et de journées de marche, d'après la carte de **cette** partie et les règles de voyage du SRD 5.2.1.

**À faire.**
- `src/core/voyage/itineraire.ts` (pur, tests d'abord) : plus court chemin par `AbstractWorld.links` (terre et mer : un lien `sea` ne se prend qu'entre deux ports, à la vitesse du navire du SRD, 24 h sur 24 ; le prix et les imprévus de mer sont V3.2-232), en réutilisant le Dijkstra de `sitesWithinKm`.
- Terrain dominant d'un lien d'après les biomes de ses deux bouts (table biome → terrain du SRD : arctique, côte, désert, forêt, prairie, colline, montagne, marais) ; rythme maximal du tableau « Travel Terrain » ; une route (`road`) monte d'un cran, un sentier non.
- Rythmes du SRD : rapide 30 mi (≈ 48 km), normal 24 mi (≈ 39 km), lent 18 mi (≈ 29 km) pour 8 h ; effets (désavantage ou avantage en Perception, Survie, Discrétion) rendus comme faits.
- Monture : double la distance une heure, puis repos (règle du SRD). Charrette : rythme normal.
- Voyage prolongé : chaque heure au-delà de 8, JS de Constitution DD 10 + heures en trop, lancé par le serveur (règle 8), échec = un niveau d'épuisement.
- Une destination hors du réseau ou un monde sans carte rend « incalculable », avec la raison.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur la petite carte de test, le chemin entre deux villes reliées par deux tronçons passe par la ville du milieu et additionne les distances.
- [x] Une route de montagne donne un rythme lent, une route de prairie un rythme rapide permis.
- [x] Une ville sans lien rend « incalculable ».
- [x] Le DD des JS du voyage prolongé suit le SRD (le jet du serveur est un critère de V3.2-225).

**Dépend de.** V3.2-223.

**Ce qui a été fait.** 7 décembre 2026. `src/core/voyage/terrain.ts` (terrains du SRD, biome et altitude vers terrain, terrain dominant d'un tronçon), `vitesse.ts` (rythmes, bonne route, monture, navires, voyage prolongé), `itineraire.ts` (Dijkstra en temps écoulé, terre et mer). L'import d'Azgaar écrit `travelLinks` : un lien par genre, avec le terrain des cellules traversées ; `links` reste tel quel pour l'histoire. Une carte importée avant suit `links` et déduit le terrain des biomes des deux bouts. Tests : `src/core/voyage/itineraire.test.ts`. Écarts : l'arctique reste au rythme normal faute d'équipement suivi ; les seuils d'altitude (50 colline, 67 montagne) sont à ajuster au jeu. Le JS du voyage prolongé est lancé par le serveur dans V3.2-225.
