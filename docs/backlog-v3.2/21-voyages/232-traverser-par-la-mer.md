# ☑ V3.2-232 — Traverser par la mer : un passage payé, des jours en mer · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Les routes maritimes de la carte (`sea`) doivent pouvoir se prendre : trouver un navire au port, payer le passage, voguer jour et nuit à la vitesse du navire (SRD), avec des imprévus de mer.

**À faire.**
- Itinéraire mixte terre et mer (V3.2-224) ; prix du passage d'après la distance (carte de prix du port).
- Catalogue d'imprévus de mer (tempête, pirates, calme plat).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un voyage entre deux ports reliés par la mer passe par la mer quand c'est plus court.
- [x] Sans argent pour le passage, le moteur le dit.

**Dépend de.** V3.2-225, V3.2-226.

**Ce qui a été fait.**
- `src/core/voyage/mer.ts` (pur, testé) : prix du passage d'après le SRD 5.2.1 (1 pa par mille, au mille entamé), somme dite en po et pa.
- `src/core/voyage/imprevus.ts` : catalogue `TYPES_IMPREVUS_EN_MER` (voile en vue, pirates, épave, tempête 6 à 24 h de retard, calme plat 4 à 12 h) ; en mer, pas de facteur d'éloignement ; endormi à bord, seuls les pirates surgissent.
- `src/server/services/voyage.ts` : la mer est prise par défaut quand elle est plus courte (sauf si le texte l'écarte) ; le passage se paie au départ, pour toutes les traversées, par l'inventaire (le système de monnaie rend la monnaie). Bourse trop maigre : le moteur le dit et prend la route de terre, ou refuse si le joueur a demandé la mer ou qu'aucune route de terre n'existe. Des pirates arrêtent la traversée en rencontre de brigands (côte).
- Écarts : pas de carte de prix propre au port ni de choix du navire (voilier marchand par défaut) ; pas d'attente d'un départ au port.
