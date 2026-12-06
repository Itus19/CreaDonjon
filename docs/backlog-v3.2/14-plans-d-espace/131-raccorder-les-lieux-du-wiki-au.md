# ☑ V3.2-131 — Raccorder les lieux du wiki au plan de ville · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Chaque lieu qui a déjà une page reçoit un bâtiment du plan, selon son genre et son quartier ; les autres bâtiments restent anonymes jusqu'à ce qu'on y entre.
- Une rue du plan devient un ou plusieurs espaces au sens de V3.2-122.

**Critères d'acceptation**
- [x] Aucun lieu existant ne reste sans bâtiment ; aucun bâtiment n'a deux lieux.

**Dépend de.** V3.2-130.

**Ce qui a été fait** (6 décembre). `src/core/worldgen/ville/lieuxDuPlan.ts`, pur :
- `batimentsDesLieux(plan, lieux, seed)` donne à chaque lieu un bâtiment selon son genre (`placeTypeOf`). Le temple prend le plus grand bâtiment du quartier du temple, le marché le plus proche de la place, la caserne va chez les militaires ou au château, l'atelier chez les artisans, l'ermitage à la campagne ; ailleurs, l'ordre vient de la graine et du lieu. Les lieux se servent dans l'ordre de création des pages : un lieu ajouté plus tard ne prend jamais le bâtiment d'un plus ancien, et rien n'est stocké.
- `espacesDesRues(plan)` découpe chaque rue en tronçons d'au plus 40 m (`rue-<rue>-<tronçon>`, gabarit `rue`) et fait de la place un espace (`place`).
- `rueDevant` donne l'espace de rue sur lequel un bâtiment ouvre, c'est-à-dire sa sortie « dehors ».

Tests dans `lieuxDuPlan.test.ts` : 150 lieux et 150 bâtiments distincts, genres respectés, un ajout ne déplace rien, déterminisme. La lecture des lieux d'une ville (relation `part_of`, infobox) côté serveur arrive avec V3.2-132, qui en est le premier usage.
