# ☑ V3.2-233 — Chercher de quoi manger en route : la cueillette et la chasse · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Sorti de V3.2-228 : quand la faim et la soif comptent, un personnage sans ration doit pouvoir se nourrir en route, avec le DD de cueillette du SRD par terrain.

**À faire.**
- Lire « je cherche de quoi manger », « je chasse », « je cueille » à la halte ; le moteur lance Survie contre le DD de cueillette du terrain (`TERRAIN_RULES.foragingDc`), au serveur.
- Réussi : un apport de nourriture et d'eau compté par la survie du jour (`repasDuTour`, `ecrireSurvie`) ; raté : rien.
- Une heure de recherche, prise sur la halte.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] En forêt (DD 10), une réussite nourrit pour la journée ; en montagne (DD 20), c'est rare.
- [x] Le jet vient du serveur et part dans les faits du tour.

**Dépend de.** V3.2-228.

**Ce qui a été fait.**
- `src/core/voyage/cueillette.ts` (pur, testé) : lecture du texte (chasser, cueillir, chercher de quoi manger, poser des collets), DD de cueillette du tronçon (rien en mer), rendement d6 + Sagesse livres de nourriture et autant de gallons d'eau, convertis en kg et en litres (au moins 1 chacun), phrase du tour.
- `turnLoop` : pendant un voyage, hors marche, sommeil et combat, la recherche dure une heure ; Survie et les d6 viennent du serveur ; l'apport s'ajoute au repas du tour (compté par la survie quand elle est allumée, noté au journal sinon).
- Écart : le rendement suit la règle de 2014 (d6 + Sagesse livres et gallons), le texte du SRD 5.2.1 n'a pas pu être relu ; pas de bonus de rôdeur.
