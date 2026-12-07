# ☐ V3.2-233 — Chercher de quoi manger en route : la cueillette et la chasse · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Sorti de V3.2-228 : quand la faim et la soif comptent, un personnage sans ration doit pouvoir se nourrir en route, avec le DD de cueillette du SRD par terrain.

**À faire.**
- Lire « je cherche de quoi manger », « je chasse », « je cueille » à la halte ; le moteur lance Survie contre le DD de cueillette du terrain (`TERRAIN_RULES.foragingDc`), au serveur.
- Réussi : un apport de nourriture et d'eau compté par la survie du jour (`repasDuTour`, `ecrireSurvie`) ; raté : rien.
- Une heure de recherche, prise sur la halte.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] En forêt (DD 10), une réussite nourrit pour la journée ; en montagne (DD 20), c'est rare.
- [ ] Le jet vient du serveur et part dans les faits du tour.

**Dépend de.** V3.2-228.

**Ce qui a été fait** (à remplir à la clôture).
