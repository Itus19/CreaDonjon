# ☐ V5-11 — La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Entre une cellule de 40 km et un plan de ville de 400 m, il n'y a rien : ni village, ni champ, ni bois situé, ni gué (`docs/audit/2026-12-30-generation-de-carte.md` §4.5). Une fois le ticket fait, le noyau rend la carte d'une contrée à la maille du kilomètre, et la vie qu'on y voit suit le biome, la fertilité et la population.

**À faire.**
- Dans `src/core/worldgen/contree/`, tests d'abord. Une suite de petits bâtisseurs, chacun testable seul, appliqués dans l'ordre (la méthode de Caves of Qud) :
- le terrain, raffiné depuis la cellule et ses voisines : relief, rivière et côte se raccordent aux bords ;
- l'occupation du sol, d'après le climat (V5-9), la fertilité et la population rurale : champs sur la bonne terre près de l'eau, pâtures sur les pentes, bois, rien dans le désert hors de l'oasis ; les cultures sont celles de `culturesDuPays` ;
- les villages et les hameaux : leur nombre sort de la population, leur métier des ressources (pêche, mine, bois) ;
- les chemins qui les relient à la route ;
- les lieux que la simulation connaît déjà sans endroit : relais (V4-214), lieux d'aventure (V4-43), camps de bandes (V4-216), sources magiques, terres perdues.
- Même graine, même contrée ; rien n'est stocké (règle 16). Un lieu qui a sa page au wiki garde sa place.
- Le filtre de ce qui est connu, comme `vueDeVille.ts`.
- Le voyage peut quitter la route vers un point de la contrée (durée d'après le terrain).
- Budget : dire le temps d'un tirage sur le conteneur, et vérifier qu'aucune requête ne s'ajoute par tour.

**Critères d'acceptation**
- [ ] Sur trois contrées d'Anteau (plaine fertile, montagne, désert), le nombre de villages et la part de champs tombent dans les fourchettes des lignes directrices.
- [ ] Deux contrées voisines se raccordent : la rivière et la route ne s'arrêtent pas au bord.
- [ ] Un aperçu en ligne de commande dessine une contrée en caractères.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-9, V5-10.

**Ce qui a été fait** (à remplir à la clôture).
