# 0139 — Le voyage entre deux lieux : une route qui avance jusqu'au soir ou à l'imprévu

**Date :** 2026-12-07
**Statut :** acceptée le 7 décembre 2026 (choix de l'auteur : rythme A, imprévus A, moyens B ; fil « Voyager entre deux lieux en solo »). Suit les ADR 0104 (le cap du solo), 0112 (l'horloge suit l'histoire, l'ellipse est le choix du joueur), 0116 (météo), 0121 (combat en solo), 0126 (un monde par partie), 0135 (le monde vit pendant l'absence).

## Contexte

L'auteur (7 décembre) : « je pars pour le village XXX » doit enclencher un vrai voyage, sortir de la pièce et de la ville, prendre le chemin, durer selon la distance et le terrain, passer des nuits dehors, avec des imprévus tirés en route ; et un sommeil (en ville comme dehors) doit pouvoir être interrompu (un bruit, une attaque).

Aujourd'hui, `move_to` ne mène qu'aux lieux voisins (`lieuxVoisins`, relation `part_of`) et à un lieu de la carte **nommé** à moins de 100 km (V3.2-155) : dans ce second cas, le personnage s'y retrouve en une heure au plus, ce qui est une téléportation. Le sommeil applique le repos long, la survie, les vols découverts au réveil, mais rien ne l'interrompt.

Ce que le monde donne déjà : les liens de la carte de **cette** partie (`AbstractWorld.links` : route, sentier, route maritime, distance en km le long du tracé), le biome et le climat de chaque ville, l'ordre du régime, le générateur de PNJ, le catalogue d'événements de ville (V3.2-34), le combat solo. Le SRD 5.2.1 donne le reste : rythme de voyage (rapide 30 mi, normal 24, lent 18 par jour), rythme maximal par terrain, bonne route (+1 cran), voyage prolongé (JS de Constitution DD 10 + heures au-delà de 8), DD de navigation, de recherche et de cueillette par terrain, distance de rencontre, et l'interruption du repos long (au moins 1 h dormie avant : bénéfices d'un repos court ; reprise possible, +1 h par interruption).

## Options

Rythme : (A) la route avance en un tour jusqu'au premier imprévu, à la tombée du jour ou à l'arrivée ; (B) un tour le matin et un le soir chaque jour ; (C) tout le trajet d'un coup, seul un imprévu arrête.

Imprévus : (A) le monde donne le taux, un réglage de partie le multiplie ; (B) le monde seul ; (C) un taux fixe réglable.

Moyens : (A) à pied et à cheval d'abord, la mer ensuite ; (B) tout d'un coup ; (C) à pied seulement.

## Décision

Rythme (A), imprévus (A), moyens (B) : marche, monture, charrette et mer dès le premier lot.

1. **Un voyage est un état de la scène** (`scene.voyage`, JSON de `scene_states`, aucune migration) : destination, itinéraire (liste de liens), km parcourus, rythme, heures marchées ce jour, halte en cours. Le lieu de la scène est la **page de la route** (un lieu par lien de la carte, né masqué au premier passage, comme les lieux alentour) : ce qui s'y passe s'y raconte, le wiki garde la mémoire du chemin.
2. **Partir** vient toujours du joueur (ADR 0112) : un lexique fermé (« je pars pour », « je prends la route de », « je me mets en route vers ») suivi d'un lieu de la carte connu ou nommé, ou un `move_to` vers un lieu hors de la ville courante. La narration ne décide jamais d'un départ ni d'une arrivée.
3. **Le moteur calcule tout le chemin** (`src/core/voyage/`, fonctions pures) : plus court chemin par les liens (Dijkstra, déjà dans `sitesWithinKm`), terrain dominant d'un lien d'après le biome de ses deux bouts, rythme maximal du SRD, bonne route pour `road`, `trail` sans bonus. Journée de 8 h de marche ; au-delà, le joueur choisit de forcer (JS de Constitution lancés par le serveur). Une monture double la distance une heure par repos (règle du SRD), une charrette suit le rythme normal. Une route maritime (`sea`) se prend au port, passage payé, à la vitesse du navire du SRD, jour et nuit : l'itinéraire mêle terre et mer quand c'est plus court.
4. **Un tour de route** avance l'horloge heure par heure (`advanceSceneTime`, survie, minuit comptés comme aujourd'hui) et tire à chaque heure, à graine fixe (graine du monde, lien, jour, heure), un imprévu du **catalogue fermé** `src/core/voyage/imprevus.ts`. Il s'arrête au premier imprévu, au soir ou à l'arrivée. Le taux horaire dépend du terrain, du genre de lien, de l'éloignement des villes, de l'ordre du régime des deux bouts, et du réglage de partie `danger_routes` (Paisible, Normal, Périlleux ; `table_settings`, changeable en jeu).
5. **Les imprévus sont des faits**, jamais des inventions de l'IA : rencontre (PNJ tirés par le générateur, avec leur but et leur moral, ADR 0121), bête ou monstre du SRD choisi par biome et budget de rencontre (le combat s'ouvre, surprise selon les règles 2024), intempérie (retard, abri), obstacle (détour ou jet), découverte (ruine, campement abandonné), égarement sur un sentier (Survie contre le DD de navigation du terrain). Le moteur choisit la compétence et le DD (ADR 0113).
6. **La nuit** : à la tombée du jour, la halte est le relais d'un lieu de la carte sur le tracé s'il y en a un à portée, sinon un campement (espace abstrait de la page de la route). La météo est celle du climat du bout le plus proche.
7. **Le sommeil interrompu**, en ville comme dehors : chaque heure de sommeil tire un événement de nuit (catalogue de ville la nuit, ou catalogue de route). S'il tombe, le sommeil s'arrête à cette heure ; la Perception passive du personnage contre la discrétion de l'événement dit s'il se réveille à temps (sinon, surpris). Les règles 2024 du repos long s'appliquent : au moins 1 h dormie avant, bénéfices d'un repos court ; « je me rendors » reprend le repos avec 1 h de plus.
8. **L'arrivée** passe par `setScene` sur la destination : découverte, lieux alentour (V3.2-155), réputation qui précède (V3.2-168), rattrapage de la ville (V3.2-201 quand il existera).
9. **Un monde sans carte**, ou une destination hors du réseau de liens : le voyage ne se calcule pas ; le moteur le dit et demande la durée au joueur, qui l'écrit (« trois jours de marche »).
10. **L'IA raconte** le tronçon d'après les faits du tour (paysage du biome, météo, halte, imprévu), et peut proposer des détails de décor qui deviennent des esquisses ; jamais une durée, une distance, un imprévu ou une arrivée.
11. **Les brigands** (choix de l'auteur, 7 décembre : « cela dépend de leur cruauté et de leur détermination ») : chaque bande tire à graine fixe une cruauté et une détermination, infléchies par le régime. Une bande cruelle attaque d'emblée ; les autres exigent une part de la bourse. Payer la fait partir ; refuser ou passer mène au combat devant une bande déterminée, et à une Intimidation contre un DD devant une bande hésitante (V3.2-234).

## Conséquences

- Aucune migration : `scene.voyage` vit dans `scene_states`, le réglage dans `table_settings`. Les pages de route passent par la création de lieux du MJ déjà utilisée pour les lieux alentour.
- Coût (`docs/QUOTAS.md`) : un tour de route lit la carte de la frise une fois (deux lectures) et écrit la scène une fois ; la première traversée d'un lien crée sa page. Aucun sondage.
- Le téléport de V3.2-155 disparaît : un lieu de la carte hors de la ville courante ne s'atteint plus que par un voyage.
- Le sommeil interrompu dépend du repos court en solo (V3.2-218).
- La mer fait partie du premier lot (V3.2-232, choix de l'auteur). Le voyage hors des routes reste à part.
