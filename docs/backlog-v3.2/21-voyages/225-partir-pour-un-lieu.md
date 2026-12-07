# ☑ V3.2-225 — « Je pars pour le village » met le personnage en route · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aujourd'hui, nommer un village de la carte à moins de 100 km y téléporte le personnage en une heure (V3.2-155) ; plus loin, rien ne se passe. Un départ doit sortir de la pièce et de la ville, poser le personnage sur la route, et faire avancer le voyage jusqu'au soir, à l'imprévu ou à l'arrivée.

**À faire.**
- Lexique fermé du départ dans `src/core/voyage/depart.ts` (« je pars pour », « je prends la route de », « je me mets en route vers », hors paroles), suivi d'un lieu de la carte proche ou connu ; le départ vient toujours du joueur (ADR 0112).
- `scene.voyage` (zod, dans `scene.ts`) : destination, itinéraire, km faits, rythme, heures marchées ce jour, halte.
- La page de la route : un lieu par lien, né masqué au premier passage (même chemin que `creerLesPagesDesVilles`), relié aux deux villes ; la scène s'y installe.
- Un tour de route dans `turnLoop` : l'horloge avance heure par heure (survie et minuits comme aujourd'hui), arrêt au soir (8 h de marche ou la nuit), à l'arrivée (`setScene` sur la destination), ou à l'imprévu (V3.2-226). « Je reprends la route » continue.
- `move_to` vers un lieu de la carte hors de la ville courante ne téléporte plus : il ouvre le voyage.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] « Je pars pour Hornver » depuis une auberge pose la scène sur la page de la route, horloge avancée des heures marchées.
- [x] Sans imprévu, deux tours (le jour puis le lendemain) suffisent pour un trajet d'un jour et demi ; l'arrivée découvre la ville et fait naître ses alentours.
- [x] Une réplique (« je pars demain » entre guillemets) ne fait partir personne.
- [x] Un lieu de la carte à 60 km ne s'atteint plus en une heure.
- [x] Marcher au-delà de 8 heures fait lancer au serveur les JS de Constitution du voyage prolongé.

**Dépend de.** V3.2-224.

**Ce qui a été fait.** 7 décembre 2026, PR 196. `src/core/voyage/depart.ts` (départ, reprise, marche forcée, rythme, moyen, mer, hors paroles), `etat.ts` (`scene.voyage`), `route.ts` (`ouvrirVoyage`, `avancerLaRoute` : 8 h de marche, arrêt à la nuit, marche forcée plafonnée à 24 h avec un JS par heure en trop, mer jour et nuit, villes traversées, crochet d'imprévu pour V3.2-226), `phrases.ts` (faits du tour). Serveur : `src/server/services/voyage.ts` (`preparerLaRoute` : carte de la frise, destination nommée dans tout le monde de la carte, origine d'après le bloc Ville du lieu, page de la route née masquée et retenue dans `generated_world.roads`, ville d'arrivée née au besoin) ; `turnLoop` prend le temps de route à la place de la durée habituelle (pas de vol, pas de sommeil, pas de flânerie ce tour), applique l'épuisement, puis `setScene` sur la route ou la ville d'arrivée ; `turnContext` ne propose plus de lieu de la carte à `move_to`, et aucun lieu pendant un voyage. Tests : `src/core/voyage/route.test.ts`, `src/server/services/voyage.test.ts`. Écarts : le personnage part seul (les compagnons suivront avec V3.2-231) ; la mer ne se prend que si le texte la demande, en attendant le passage payé de V3.2-232.
