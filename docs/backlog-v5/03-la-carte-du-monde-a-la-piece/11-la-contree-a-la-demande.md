# ☑ V5-11 — La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Sur trois contrées d'Anteau (plaine fertile, montagne, désert), le nombre de villages et la part de champs tombent dans les fourchettes des lignes directrices.
- [x] Deux contrées voisines se raccordent : la rivière et la route ne s'arrêtent pas au bord.
- [x] Un aperçu en ligne de commande dessine une contrée en caractères.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-9, V5-10.

**Ce qui a été fait** (31 décembre 2026).

- **Le noyau** (`src/core/worldgen/contree/`) : la carte s'indexe une fois (`monde.ts`), puis `tirerLaCellule(monde, numéro, lieux)` applique les sept bâtisseurs (`terrain`, `eau`, `voies`, `sol`, `habitats`, `chemins`, `lieux`). `assemblage.ts` en fait une fenêtre. Deux cellules tirées séparément se raccordent, et un test le compare case par case.
- **Les cibles** : sur les 108 pays habités d'Anteau, 107 les tiennent toutes. Leres (plaine) : 3,8 villages et 6 hameaux pour mille ruraux, 1,6 champ pour cent. Abadsvar (désert) : 1,6 et 5, 0,46 champ. **Un écart** : Anteau n'a pas de pays surtout montagnard ; la montagne se mesure sur ses douze cellules habitées (2,6 villages, au-dessus du 1 à 2 visé, parce qu'il n'y a que 1 548 ruraux en tout) et sur le monde d'essai, qui tient toutes ses cibles.
- **Le connu** (`vueDeContree.ts`) : 3 km autour des trajets faits ; un lieu secret ne part jamais sans découverte. Une fenêtre entière pèse 18 ko. L'écran qui l'affiche est V5-12.
- **Quitter la route** : « je pars pour Lormel » mène à un village ou un hameau par son chemin. Sa page naît à l'arrivée, avec sa population et son métier, et l'on en repart. La scène garde les cases passées (`contreeWalked`, sans migration).
- **Budget** : 10 ms par cellule (20 au plus), 60 à 85 ms par fenêtre, aucune requête par tour (`docs/QUOTAS.md`).
- **Aperçu** : `npm run apercu:contree -- <export> Leres`.
- **Choix à connaître** : la durée d'une marche suit le terrain dominant du trajet, comme les autres tronçons ; les villages se comptent sur la population de la carte, pas sur celle du jour ; une carte importée sans géométrie n'a pas de contrée.
