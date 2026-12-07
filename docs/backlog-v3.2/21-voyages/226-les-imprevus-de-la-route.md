# ☑ V3.2-226 — Des imprévus sur la route, tirés par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Un voyage sans rien en route est un écran de chargement. Chaque heure de marche peut tirer un imprévu, d'après le monde et un réglage de partie ; le voyage s'arrête et on le joue.

**À faire.**
- `src/core/voyage/imprevus.ts` : catalogue fermé (rencontre de voyageurs, marchands, patrouille, pèlerins, brigands ; intempérie ; obstacle : pont emporté, éboulement, gué en crue ; découverte : ruine, campement abandonné, corps ; égarement sur un sentier), chacun avec son terrain, son heure (jour ou nuit), sa discrétion, sa compétence et son DD (DD de navigation et de recherche du SRD par terrain).
- Taux horaire : terrain, `road` ou `trail`, éloignement des villes, ordre du régime des deux bouts (bloc `regime`), réglage `danger_routes` (`calm`, `normal`, `perilous`) dans `table_settings`, changeable en jeu. Tirage à graine fixe (graine du monde, lien, jour, heure).
- Les PNJ d'une rencontre viennent du générateur, avec but de combat et moral (ADR 0121) ; ils restent des esquisses tant qu'on ne les ancre pas.
- Un obstacle ou un égarement coûte des heures, ou un jet que le moteur choisit (ADR 0113).
- Le réglage dans le panneau des réglages de partie (libellés dans `messages/`).

**Sous-tâches Haiku** : libellés du réglage.

**Critères d'acceptation**
- [x] À graine égale, le même voyage tire les mêmes imprévus aux mêmes heures.
- [x] « Périlleux » tire nettement plus d'imprévus que « Paisible » sur 1 000 voyages simulés ; un sentier de montagne sous un régime faible plus qu'une grand-route de prairie.
- [x] Un égarement raté rallonge le trajet ; réussi, rien ne change.
- [x] Le réglage est relu à chaque tour de route : changé en cours de partie, il vaut dès le tour suivant (son contrôle à l'écran est dans V3.2-230).

**Dépend de.** V3.2-225.

**Ce qui a été fait.** 7 décembre 2026, PR 196. `src/core/voyage/imprevus.ts` : catalogue de 14 imprévus (rencontres, hostiles, découvertes, obstacles, intempérie, égarement) à faire relire par l'auteur, taux horaire (terrain, genre de lien, régime du départ, éloignement des villes, réglage), tirage à graine fixe, DD du SRD par terrain. Réglage `solo_road_danger` (`calm`, `normal`, `perilous`) dans `table_settings`. `avancerLaRoute` accepte un imprévu qui arrête ou qui retarde. Serveur (`voyage.ts`) : rencontres, hostiles et découvertes arrêtent la route et restent dans `scene.voyage.imprevu` ; obstacles et averses retardent ; l'égarement fait lancer Survie au serveur, avec l'avantage ou le désavantage du rythme. Tests : `imprevus.test.ts`, `voyage.test.ts`, `tableSettings.test.ts`. Écarts : le contrôle du réglage à l'écran passe dans V3.2-230 (esquisses d'abord) ; les PNJ d'une rencontre ne sont pas encore tirés (la narration raconte d'après le fait) ; les combattants d'une rencontre hostile viennent avec V3.2-227.
