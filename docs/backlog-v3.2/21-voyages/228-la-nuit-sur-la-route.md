# ☑ V3.2-228 — La nuit sur la route : relais ou campement, météo du pays traversé · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Quand le jour tombe, le personnage s'arrête quelque part de vrai, sous le temps qu'il fait là où il est, et la faim et la soif comptent.

**À faire.**
- Halte : le relais d'un lieu de la carte sur le tracé s'il est à portée de la fin de journée, sinon un campement (espace abstrait de la page de la route).
- Météo : celle du climat du bout le plus proche (`weatherAt`, ADR 0116), marquée « dehors ».
- Survie : rations sorties de l'inventaire ; sans ration, cueillette avec le DD du SRD par terrain (jet du serveur).
- Le joueur peut forcer la marche (voyage prolongé, V3.2-224) au lieu de s'arrêter.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une journée qui finit à moins d'une heure d'une ville propose d'y dormir en forçant la marche ; en pleine forêt, un campement.
- [x] La météo change en passant d'une région à l'autre.
- [ ] Sans ration et avec la survie active, la cueillette est tentée et son issue est un fait du tour (passé à V3.2-233).

**Dépend de.** V3.2-225.

**Ce qui a été fait.** 7 décembre 2026, PR 196. Halte au soir ou à la nuit : la scène passe dans la pièce « Campement » de la page de la route (quittée en repartant) ; une ville à moins d'une heure de marche est proposée (`villeAPortee`), à rejoindre en forçant la marche. Météo : chaque tronçon garde le ciel de ses deux bouts (biome, climat importé, graine de la ville) ; `loadWeatherContext` prend celui de la ville la plus proche (`cielDeLaRoute`), sans lecture de plus. Tests : `route.test.ts`, `voyage.test.ts`, `sceneWeather.test.ts`. Écart : la cueillette passe à V3.2-233 ; la marche forcée remplace le « relais » automatique (le joueur choisit).
