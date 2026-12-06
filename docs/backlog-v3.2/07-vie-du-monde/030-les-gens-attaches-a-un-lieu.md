# ☑ V3.2-30 — Les gens attachés à un lieu · `M` · sans modèle IA — **fait le 26 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Gabarits de peuplement par type de lieu et taille de ville (§3, décision 6) : de l'ermite seul à douze personnes attachées au plus.
- Quatre attaches : personnel, habitués, logés, de passage (arrivée et durée de séjour tirées par semaine).
- Étend `materializeOccupants` (PR #17) : les clients « par moment » deviennent des gens attachés à l'heure, plus les clients d'un soir.
- Une entité du wiki reliée au lieu par `works_at` remplace l'occupant de même rôle (décision 4) : migration qui ajoute `works_at` à la contrainte de `relations` et à `RELATION_TYPES`.

**Critères d'acceptation**
- [x] Revenir dans la même auberge redonne le même personnel et les mêmes habitués ; une personne de passage repart à la fin de son séjour.
- [x] Un PNJ relié par `works_at` apparaît à la place de l'occupant tiré (dans le noyau : le service qui lit la relation vient avec V3.2-31).
- [x] Migration appliquée sur une copie locale, `docs/SCHEMA.md` §8 à jour.

**Réalisé** : `src/core/worldgen/occupants.ts`. `attachedPeople(ville, lieu, jour, workers)` rend les gens attachés (responsable, personnel, habitués, logés, gens de passage) ; `materializeOccupants(ville, lieu, moment, workers)` garde ceux que `position()` place ici à cette heure, plus les clients d'un soir (arrivée et durée de une à trois heures tirées avec le jour). Sept gabarits : auberge, taverne, temple, marché, caserne, atelier, ermitage. Un séjour de logé ou de passage est tiré par semaine et ne déborde pas sur la suivante, pour qu'une chambre n'ait jamais deux occupants. Le plafond de douze s'applique aux gens tirés ; les PNJ du wiki passent au-dessus. `dayPeriod` disparaît. Migration `20261126160000_relation_works_at.sql`.
