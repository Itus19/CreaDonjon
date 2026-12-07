# Backlog V3.2 — 21. Les voyages

Demande de l'auteur (7 décembre, fil « Voyager entre deux lieux en solo ») : « je pars pour le village XXX » doit enclencher un vrai voyage (sortir de la pièce et de la ville, prendre le chemin, durer selon la distance et le terrain, des nuits dehors, des imprévus tirés en route), et un sommeil, en ville comme dehors, doit pouvoir être interrompu (un bruit, une attaque). Décision : ADR 0139.

## Ce qui existe

- **Les liens de la carte** de chaque partie (`AbstractWorld.links` : route, sentier, route maritime, km le long du tracé), et le plus court chemin de `sitesWithinKm` (`src/core/worldgen/reveal.ts`).
- **Les déplacements de scène** : `move_to` vers les lieux voisins (`lieuxVoisins`) et, depuis V3.2-155, vers un lieu de la carte nommé à moins de 100 km, atteint en une heure au plus (une téléportation, que ce thème retire).
- **Le sommeil** : repos long (`sleepRest.ts`), survie, vols découverts au réveil. Rien ne l'interrompt.
- **Météo** par climat de ville (ADR 0116), **événements de ville** heure par heure (V3.2-34), **combat solo** avec but et moral (ADR 0121), **budget de rencontre** (`encounter.ts`).
- **Règles du SRD 5.2.1** : rythme de voyage, rythme maximal par terrain, bonne route, voyage prolongé, DD de navigation, de recherche et de cueillette par terrain, distance de rencontre, interruption du repos long.

## Les règles qui tiennent

- L'ellipse et le départ sont le choix du joueur (ADR 0112) ; la narration ne décide ni d'un départ, ni d'une durée, ni d'une arrivée.
- L'IA narre, le moteur arbitre (règle 8) : distances, durées, imprévus, jets viennent du moteur, à graine fixe.
- Rien ne suppose une carte Azgaar fixe : chaque partie a son monde (ADR 0126).

## Décisions de l'auteur (7 décembre)

- **Rythme** : la route avance en un tour jusqu'au premier imprévu, à la tombée du jour ou à l'arrivée ; on joue ce moment, puis « je reprends la route ».
- **Fréquence des imprévus** : le monde donne le taux (terrain, route ou sentier, éloignement des villes, ordre du régime), un réglage de partie (Paisible, Normal, Périlleux) le multiplie, changeable en jeu.
- **Moyens de voyage** : tout dès le départ, marche, monture, charrette et passage en bateau. V3.2-232 fait partie du premier lot.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-223](223-concevoir-le-voyage.md) | ☑ | Opus | sans | Concevoir le voyage entre deux lieux : ADR et tickets |
| [V3.2-224](224-l-itineraire-et-la-duree.md) | ☑ | Opus | sans | Le chemin et la durée d'un voyage, calculés par le moteur |
| [V3.2-225](225-partir-pour-un-lieu.md) | ☑ | Opus | sans | « Je pars pour le village » met le personnage en route |
| [V3.2-226](226-les-imprevus-de-la-route.md) | ☑ | Opus | sans | Des imprévus sur la route, tirés par le moteur |
| [V3.2-227](227-betes-et-monstres-de-la-route.md) | ☑ | Opus | sans | Bêtes et monstres de la route, à la mesure du personnage |
| [V3.2-228](228-la-nuit-sur-la-route.md) | ☑ | Opus | sans | La nuit sur la route : relais ou campement, météo du pays traversé |
| [V3.2-229](229-un-sommeil-interrompu.md) | ☑ | Opus | sans | Un bruit, une attaque : le sommeil peut être interrompu |
| [V3.2-230](230-le-voyage-a-l-ecran.md) | ☑ | Sonnet | sans | Le voyage à l'écran : où l'on en est sur la route |
| [V3.2-231](231-raconter-le-voyage.md) | ☐ | Opus | **avec** | La narration raconte le chemin sans rien en décider |
| [V3.2-232](232-traverser-par-la-mer.md) | ☑ | Opus | sans | Traverser par la mer : un passage payé, des jours en mer |
| [V3.2-233](233-chercher-de-quoi-manger-en-route.md) | ☐ | Opus | sans | Chercher de quoi manger en route : la cueillette et la chasse |
| [V3.2-234](234-des-brigands-cruels-ou-rançonneurs.md) | ☑ | Opus | sans | Des brigands cruels ou rançonneurs : attaquer ou exiger la bourse |
| [V3.2-235](235-changer-de-plan-en-route.md) | ☑ | Opus | sans | Changer de plan en route : demi-tour, nouveau cap, autre moyen, autre allure |
