# ☐ V3.2-224 — Le chemin et la durée d'un voyage, calculés par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Sur la petite carte de test, le chemin entre deux villes reliées par deux tronçons passe par la ville du milieu et additionne les distances.
- [ ] Une route de montagne donne un rythme lent, une route de prairie un rythme rapide permis.
- [ ] Une ville sans lien rend « incalculable ».
- [ ] Les JS du voyage prolongé ont le bon DD et viennent du serveur.

**Dépend de.** V3.2-223.

**Ce qui a été fait** (à remplir à la clôture).
