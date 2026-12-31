# ☐ V5-11 — La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Entre une cellule de 40 km et un plan de ville de 400 m, il n'y a rien : ni village, ni champ, ni bois situé, ni gué (`docs/audit/2026-12-30-generation-de-carte.md` §4.5). Une fois le ticket fait, le noyau rend la carte d'une contrée à la maille du kilomètre, et la vie qu'on y voit suit le biome, la fertilité et la population.

**Lignes directrices (V5-10).** L'ADR 0222 et `specs/generation-du-monde.md` §12.1 à §12.3 font foi ; ce ticket n'invente ni bâtisseur, ni cible.
- **L'unité de tirage est la cellule du monde**, sur le quadrillage d'un kilomètre (§12.3). La fenêtre de 48 km n'est qu'un assemblage de cellules ; aucune fonction du noyau ne prend une fenêtre en entrée.
- **Sept bâtisseurs, dans l'ordre du tableau du §12.3**, un fichier et un test chacun. Aucun ne lit le tirage fin d'une cellule voisine : le raccord vient de l'identité partagée (position, numéro du tracé, paire de cellules). Le test de raccord tire deux cellules voisines **séparément** et compare leur bord.
- **Graines** : `deriveSeed(graineDuMonde, "contree", cellule, bâtisseur)`. Rien ne lit `Math.random` ni l'heure.
- **Réutiliser** `climatDe` et `traceDuLien` (V5-9), `fertiliteDe`, `ressourcesDe`, `metiersDe` (`milieu.ts`), `culturesDuPays`, le genre simulé d'un lien (V4-214), le terrain du voyage. Ne pas écrire une seconde fertilité.
- **La part des ruraux** : la règle provisoire du §12.3 (cinq ruraux pour une personne en ville, plafonnés), dans **une** fonction que V5-17 remplacera.
- **Les cibles** sont le tableau du §12.3 ; les critères d'acceptation les mesurent sur trois contrées d'Anteau. Une cible manquée se règle par une constante nommée, pas par une exception.
- **La place d'un lieu qui a une page** est lue sur la page si elle y est notée (ADR 0222, point 5) ; sinon tirée de l'identité du lieu, et notée à sa matérialisation.
- **Le connu** (§12.3) : à 3 km d'un trajet fait ; la trace d'une marche hors des routes va dans l'état de scène (400 points au plus par pays), sans migration. Le filtre vit à côté de `vueDeVille.ts`.
- **Budget** : 30 ms par cellule, 150 ms par fenêtre, 20 ko envoyés, une lecture à l'ouverture, rien par tour. La géométrie (environ 470 ko) ne se lit jamais par tour (piège de V5-9).
- Rien n'entre dans un pas annuel de l'histoire : ce ticket ne change aucune histoire.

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
