# ☑ V3.2-235 — Changer de plan en route : demi-tour, nouveau cap, autre moyen, autre allure · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Demande de l'auteur (7 décembre) : le voyage doit prendre en compte une annulation, un changement de cap, un changement de moyen de transport et la vitesse de chaque moyen.

**À faire.**
- « Je fais demi-tour », « je rebrousse chemin », « j'annule le voyage » : retour vers le dernier lieu passé ; à une étape, le voyage s'arrête sur place.
- « Je pars pour X » en route : nouveau cap depuis l'endroit exact, en comparant repartir en arrière ou finir le tronçon.
- « À cheval », « en charrette », « je descends de cheval » : les tronçons restants prennent la vitesse du moyen ; une seule formule (`vitesseDuMoyen`) pour l'itinéraire, le départ et le changement.
- « D'un bon pas », « prudemment » : l'allure change, bornée par le terrain.
- En mer, rien ne change avant le port.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un demi-tour à 40 km sur 60 laisse 40 km à refaire vers le lieu quitté.
- [x] Un nouveau cap prend le plus court, en avant ou en arrière.
- [x] Monter à cheval sans reprendre la route change la vitesse sans faire avancer le voyage.

**Dépend de.** V3.2-225.

**Ce qui a été fait.**
- `src/core/voyage/detour.ts` (pur, testé) : `demiTour`, `nouveauCap`, `changerDeMoyen`, `changerDeRythme` ; `demiTourEcrit` et « à pied » dans `depart.ts` ; `phraseDeChangement` et deux raisons de refus dans `phrases.ts`.
- `preparerLaRoute` applique les changements ; sans reprise écrite, le changement se retient dans la scène et l'horloge suit son cours.
- Écart : le moteur ne vérifie pas que le personnage possède une monture ou une charrette (comme au départ).
