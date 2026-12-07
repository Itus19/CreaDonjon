# ☑ V3.2-189 — La population et les migrations : croissance, réfugiés, peuples mêlés, ruines · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Chaque ville a, de sa fondation au présent, la population que la carte lui donne aujourd'hui. Personne ne part, personne n'arrive, aucune ville ne meurt.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/population.ts` : croissance plafonnée par la nourriture et le commerce, morts des fléaux.
- `sim/migrations.ts` : départs poussés par la famine, la guerre, l'épidémie, l'oppression ; arrivées vers les villes reliées, proches, prospères et en paix ; les parts de peuples suivent.
- Fondations par des colons : les villes de la carte, et des villes hors carte sur des cellules habitables libres.
- Ruines : ville sous cent âmes désertée, avec nom, dates, cause, État.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12. Deux fichiers, une seule couche `population` (croissance et morts, puis migrations, puis fondations et ruines).

*État ajouté.* Par ville : `pop`, `capacite`, `parts[peuple]` (un tableau par ville, somme 1), `fondee`, `ruinee` (année ou −1), `causeDeRuine`, `dernierFleau`, `popMax` et son année. Les villes hors carte s'ajoutent aux mêmes tableaux.

*La capacité.* Ville de la carte : `1,15 × population de la carte`. Ville hors carte : petite et fragile, 300 à 2 000 selon le biome.

*Ce qui existe au départ.* Le plan de V3.2-186 (les villes naissent une à une jusqu'à l'an dernier, par rang de taille) ne tient plus avec de vraies populations : une ville de 3 000 âmes ne peut pas avoir un an. Règle : une ville met au moins `ln(pop_carte / 150) / 0,03` ans à atteindre sa taille (100 ans pour 3 000 âmes, 240 pour 200 000).
- Si ce délai dépasse l'âge du monde, la ville **existe au départ**, avec 30 à 80 % de sa capacité (tirage par ville).
- Sinon elle a une **date limite** de fondation (`présent − délai`) et une **date d'ouverture** tirée avant.
- Un monde de 300 ans commence donc déjà peuplé de ses grandes villes ; un monde de 2 000 ans commence presque vide. C'est voulu (principe 7).

*La croissance.* `Δpop = pop × (0,005 + 0,025 × max(0, 1 − pop / plafond)²) × dt`, avec `plafond = capacité × indice de récolte lissé × ouverture au commerce` (1 tant que V3.2-190 n'existe pas). Une jeune colonie croît de 3 % par an (l'arrivée de colons), une ville mûre de 0,5 %. Au-dessus du plafond, la ville ne croît plus : elle vit sur ses greniers, puis c'est la disette.

*Les morts.* Cette couche est la seule à retirer des gens : elle applique `mortsDeLAnnee` (V3.2-188), les morts de famine (2 % la première année, jusqu'à 15 % la quatrième, d'après `famine[i]` de V3.2-187) et, plus tard, celles de la guerre (V3.2-191).

*Les départs.* Part de la population qui part dans l'année, plafonnée à 20 % : `0,10 × force de la famine + 0,03 si la guerre touche la ville + 0,02 si elle est malade + 0,01 × (1 − stabilité de l'État) + 0,05 × max(0, pop / capacité − 1)`. Le terme le plus lourd est la cause du départ et devient `dernierFleau`.

*Les arrivées.* Les partants se répartissent entre les villes reliées et fondées, au prorata de `borne(1 − pop_j / capacité_j, 0,05, 1) × (0,3 si la ville est en guerre, malade ou en famine, sinon 1) / (1 + distance / 50 km)`. Sans voisine : la moitié reste, l'autre disparaît. Les parts de peuples suivent : `parts_j ← (parts_j × pop_j + parts_i × flux) / (pop_j + flux)`. Le calcul se fait en deux passes (tous les départs, puis toutes les arrivées) pour que l'ordre des villes ne compte pas.

*Les peuples.* Une ville fondée prend les parts de sa ville mère. Une lente assimilation (0,2 % par an de chaque minorité vers la majorité) empêche que tout se mêle à l'infini sans effacer les minorités des frontières. La convergence (V3.2-192) garantit seulement que le peuple de la carte reste le premier au présent.

*Les fondations.* Une ville de la carte est fondée dès que sa date d'ouverture est passée **et** qu'une ville reliée et fondée dépasse 60 % de sa capacité (c'est la ville mère : elle donne 150 colons et ses peuples) ; à sa date limite, elle est fondée de toute façon, par la ville reliée fondée la plus proche. Cause : `pression` ou `limite`.

*Les villes hors carte.* Elles demandent des emplacements que le monde abstrait ne connaît pas encore : `freeSites` (facultatif), que l'import Azgaar remplit en prenant des cellules habitables sans ville, loin les unes des autres, environ une pour trois villes de la carte, chacune reliée à la ville la plus proche (distance réelle) et nommée d'après la base de noms du peuple de sa cellule (`nameBases` de l'export, par un tirage à graine fixe ; à défaut, `composeFragmentName`). Un monde écrit à la main sans `freeSites` n'a pas de villes hors carte. Une ville hors carte ne se fonde jamais dans la fenêtre de convergence, et la convergence la fait décliner (V3.2-192) : au présent, toutes sont des ruines.

*Les ruines.* Sous cent âmes, la ville est désertée : année, cause (`dernierFleau`), État du moment ; ses derniers habitants rejoignent la ville reliée la plus proche. Une ville de la carte en ruine peut être refondée après 20 ans, par la même règle de pression (événement « refondée »).

*Événements.* Fondation, refondation, ville désertée ; « exode » seulement quand un flux dépasse 1 000 personnes ou 10 % de la ville d'arrivée, agrégé par région de départ, par année et par cause (§12.5).

*Tests.* Ceux du ticket, plus : la population du monde est conservée par les migrations (ce qui part arrive, aux disparus près) ; les parts d'une ville somment à 1 ; aucune ville ne naît sans ville mère fondée, sauf au départ ; à 300 ans, les villes de plus de 10 000 âmes existent au départ ; pire chute séculaire de la population du monde sous 35 % (§12.8).

*Aperçu.* Population du monde, villes vivantes, fondations, ruines, exodes, par siècle.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Une guerre ou une famine fait partir des gens vers les voisins (test).
- [x] Une ville frontalière a plusieurs peuples après des siècles de migrations (test sur le monde d'essai).
- [x] Un monde de 2 000 ans a plus de ruines qu'un monde de 300 ans, à graine égale (test).

**Dépend de.** V3.2-187, V3.2-188.

**Ce qui a été fait** (7 décembre).
- `world.ts` : `freeSites` (facultatif, 2 000 au plus), validé (identifiants uniques avec les villes, ville reliée connue). `azgaar/import.ts` : les cellules habitées sans ville, à 40 km au moins de toute ville, une pour trois villes, reliées à la plus proche, nommées par `nameBases` (sinon un nom assemblé). Anteau : 227 emplacements libres.
- `sim/population.ts` : le plan (`planPopulation` : graines, dates limites telles que chaque ville ait une voisine fondée avant elle, ouvertures), croissance, morts des catastrophes et de la famine, fondations et refondations, ruines, déclin des villes hors carte dans la fenêtre de convergence (ébauche de V3.2-192). `sim/migrations.ts` : départs, arrivées en deux passes, parts de peuples, assimilation, exodes agrégés par région, année et cause.
- La couche `fondations` disparaît : la population fonde. Une capitale fondée fait naître son État. Événements `refounding`, `ruin`, `exodus` ; frise et plafond (famille « population »).
- Aperçu : population, villes vivantes, fondations, refondations, ruines et exodes par siècle ; ruines au présent, villes à plusieurs peuples, pire chute ; le temps de chaque couche mesuré dans le pas (option `chrono`), moteur chaud.
- Mesures sur Anteau : à 2 000 ans, le monde se peuple en 1 500 ans environ (20 villes au départ, 450 à mi-chemin), 32 % de ruines au présent, 27 à 35 % de villes mêlées, pire chute séculaire 9 % ; à 300 ans, 6 % de ruines, 17 % de villes mêlées. Grandes épidémies : 1,15 par siècle (elles étaient tombées à 0,2 avec des villes plus petites, avant le réglage de la colonisation).
- **Écarts aux lignes directrices** :
  - Une ville existe au départ quand son délai de croissance dépasse **45 %** de l'âge du monde (et non 100 %) : avec la formule du délai, un monde de 300 ans commençait vide, alors que les lignes directrices y veulent les villes de plus de 10 000 âmes (140 ans de délai).
  - Le plafond est `capacité / 1,15 × récolte lissée` : au plafond `capacité × récolte`, une ville n'a plus de surplus (3 famines par ville et par siècle) ; elle tend ainsi vers sa population de la carte.
  - Une ville mère dépasse 60 % de sa capacité **comptée au plus à 600 âmes**, et les colons viennent de **200 km** par la route (toujours d'une voisine directe) ; une mère de leur peuple compte triple ; les ouvertures sont tirées tôt (`u⁶`). Sans cela, le front de colonisation n'avançait pas : 570 villes fondées à leur date limite le dernier siècle.
  - Une colonie prend 90 % des parts de sa mère et **10 % du peuple de sa cellule**, pour qu'une ville de la carte fondée par un autre peuple garde trace du sien.
  - **Échanges ordinaires** : 0,2 % de chaque ville s'installe chaque année dans une ville reliée (calculés tous les cinq ans, comme l'assimilation) ; sans eux, 1 % de villes mêlées.
  - Un emplacement libre ne sert qu'avec une chance de `âge / 2 000 ans` (sinon 33 % de ruines dès 300 ans).
- **Reste à régler** : la couche population prend 210 à 240 ms sur Anteau à 2 000 ans, moteur chaud (budget §12.9 : 150 ms ; le tout fait 550 ms, sous les 1,5 s) : le mélange des parts de peuples pendant les fléaux en est le gros. Les villes mêlées à 300 ans (17 %) dépassent un peu la cible (5 à 15 %). Les ruines de villes de la carte restent rares tant que les guerres (V3.2-191) ne tuent pas.
