# Audit : la génération de carte, du monde à la pièce

**Date :** 30 décembre 2026 · **Fil :** « Auditer la génération de carte » · **Rédigé par :** Fable · **Ticket :** V5-7 · **Code lu :** `master` à `0b98dfb`

## 1. La question de l'auteur

> Pour le moment nous utilisons Azgaar mais je me demande s'il n'est pas mieux de créer, ou de voir s'il y a des projets ouverts qui correspondraient à notre projet. Le but est que la carte puisse être zoomée depuis le monde jusqu'à l'intérieur d'une pièce en passant par l'aménagement urbain d'une ville (pour autant qu'on soit dedans ou qu'on l'ait découverte). Il faudrait aussi que cette carte gère les reliefs et donc la météo avec. […] une simulation la plus proche de la réalité possible. […] que les conditions matérielles d'une zone de la carte donnent lieu à une organisation de la vie liée. […] Regarder comment font Dwarf Fortress, Caves of Qud ou d'autres jeux pertinents. […] La carte devra être modifiable par le MJ humain. […] Il faut aussi que ça simule les routes, leur création et leur fréquentation.

L'audit porte sur tout ce qui fabrique ou lit de l'espace : l'import et le générateur d'Azgaar (`src/core/worldgen/azgaar/`, `public/azgaar/`), le monde abstrait (`world.ts`), la géométrie dessinée (ADR 0133), le plan de ville (`worldgen/ville/`), le plan des espaces (ADR 0132), la météo (`src/core/weather/`), le milieu de vie (`milieu.ts`, `src/core/nature/`), les routes (`history/sim/routes.ts`, `src/core/voyage/`). Rien n'a été modifié dans le code.

## 2. Verdict en sept phrases

1. **Azgaar n'est pas le problème à l'échelle du monde, et aucun projet ouvert ne le remplace.** Aucun ne descend sous l'échelle du monde, aucun ne se branche mieux sur notre moteur (§5).
2. **Le vrai défaut est la façon dont on s'en sert** : comme une boîte noire qui décide à notre place des villes, des États, des peuples, des fois et des routes, alors que notre simulation sait le faire ; et dont on jette la moitié de la géographie physique (pluie et température par cellule, vents).
3. **La chaîne du zoom existe déjà en quatre maillons** (monde, ville, lieu, pièce), mais il manque un maillon entier : **la contrée**. Entre une cellule de carte de 40 km de large et un plan de ville de 400 m, il n'y a rien : ni village, ni champ, ni forêt située, ni gué.
4. **La météo ne voit pas la carte.** Chaque ville a son ciel tiré à part : un orage ne passe pas d'une ville à sa voisine, et le relief ne compte que par la moyenne qu'Azgaar a calculée une fois.
5. **Les conditions matérielles pèsent déjà sur la vie, mais seulement là où Azgaar a posé une ville.** La campagne n'a ni capacité ni organisation à elle, et deux tables différentes disent le climat d'un biome.
6. **Les routes vivent à moitié** : leur fréquentation se calcule et fait d'un sentier une route, mais aucune route ne naît entre deux villes que la carte n'a pas reliées, et aucun tracé ne suit le relief.
7. **Le MJ ne peut pas retoucher la carte dans l'app.** Il le peut avant l'import (dans Azgaar) et dans une pièce (ADR 0132), nulle part entre les deux.

La suite la plus rentable n'est pas de changer de générateur. C'est de **reprendre à Azgaar ce que notre histoire doit décider**, de **garder de lui toute la géographie physique**, et d'**écrire nous-mêmes le maillon qui manque**, à la demande et à graine fixe, comme le reste.

## 3. Ce qui existe, échelle par échelle

Mesures prises sur la carte Anteau (`/mnt/project-files/azgaar/`) : 5 552 km sur 3 176, de 14° à 50° de latitude ; 10 032 cellules de grille, 4 741 cellules gardées. **Une cellule couvre environ 1 750 km², soit 42 km de côté** : une journée et demie de marche.

| Échelle | Taille d'un élément | D'où ça vient | Ce qui est gardé | Le MJ retouche |
|---|---|---|---|---|
| **Monde** | cellule de 40 km | Azgaar (import d'un fichier, ou copie 1.164.0 dans un cadre isolé, ADR 0191) | monde abstrait (villes, liens, États, peuples, religions, fleuves, volcans) et géométrie dessinée (hauteur, biome, État, eau par cellule ; rivières, routes, côtes) | avant l'import seulement, dans Azgaar |
| **Contrée** | rien | une « contrée » est le pays d'une ville : neuf réserves de nature, des cultures possibles (`nature/reserve.ts`, `carteDuPays.ts`), sans aucune position | la pression seule | non |
| **Ville** | bâtiment de 60 m² | plan tiré de la fiche (`planDeVille`), portage de TownGeneratorOS (GPL-3.0) ; 6 à 40 quartiers selon la population | rien (retiré à chaque lecture) | la fiche de la ville (murailles, citadelle, place, temple, faubourg, port) ; pas le plan |
| **Lieu** | bâtiment, graphe de pièces | bloc `rooms` de la page ; un bâtiment du plan lui est attribué (`lieuxDuPlan`) | le bloc | oui, par le wiki |
| **Pièce** | meuble, au demi-mètre | gabarits d'espace (`spaceTemplates.ts`), tirage à graine fixe | les retouches (`space_plan`) | oui |
| **Sous terre** | rien | seuls les lieux d'aventure (V4-43) ont un plan, à plat | | |

Autour : la météo d'un lieu (`weatherAt`, ADR 0116), le voyage de ville en ville le long des liens (ADR 0139), le brouillard de guerre (la carte et le plan de ville ne montrent que ce que le personnage connaît, filtré par le serveur).

**Ce qui est solide et qu'il faut garder.** Le monde abstrait est **notre** format, pas celui d'Azgaar : n'importe quelle source peut le remplir. Le principe « un tirage à graine fixe, jamais stocké, plus la liste des retouches » (ADR 0132) est le bon à toutes les échelles. Le filtrage par le serveur de ce qui est connu existe déjà pour le monde et la ville.

## 4. Critique

### 4.1 Azgaar décide de ce que notre histoire devrait décider

L'export d'Azgaar donne en bloc la géographie **et** la société : 682 villes avec leur population, 10 États avec leurs frontières, les peuples, les religions, les routes. Notre simulation d'histoire rejoue ensuite des siècles, puis une couche de convergence la plie pour retomber sur ces chiffres (audit du même jour, §5.3 ; V4-265).

Conséquences :
- **La population d'une ville ne sort pas de sa terre.** Elle vient du calcul d'Azgaar (son propre indice par cellule), puis notre `milieu.ts` recalcule une fertilité à part. Deux modèles de la même chose, qui ne se connaissent pas.
- **Les routes sont posées par Azgaar d'un coup**, d'après son présent. Notre histoire ne peut que les fouler.
- **L'export 1.164 contient un commerce entier que nous ne lisons pas** : 22 marchés, 8 171 échanges, un indice de prospérité et de développement par cellule (aucune occurrence dans `import.ts`). Ce n'est pas un manque : notre économie des denrées fait ce travail. Mais c'est le signe qu'Azgaar grossit dans une direction qui double la nôtre.

### 4.2 On jette la moitié de la géographie physique

Azgaar calcule, par cellule de grille, une température et des précipitations, avec des vents dominants par bande de latitude et des courants (calques « Winds » et « Currents » de sa version 1.164). Nous n'en gardons que la valeur **sous chaque ville** (`import.ts`, lignes 335 à 350). La géométrie dessinée garde la hauteur et le biome de chaque cellule, pas son climat.

Donc, hors des villes, le moteur ne sait ni s'il pleut, ni s'il gèle, ni d'où vient le vent. Sur la route, la contrée prend le climat de la ville la plus proche (`nature/pays.ts`), même si un col à 2 000 m les sépare.

### 4.3 Deux tables pour le climat d'un biome

`weather/climate.ts` (`BIOME_NORMALS`) et `worldgen/milieu.ts` (`CLIMAT_DU_BIOME`) donnent chacun la température moyenne des treize biomes, avec des valeurs différentes : taïga −2 °C contre 1 °C, toundra −10 contre −5, glacier −20 contre −10, marin 14 contre 10. La météo lit la première, l'histoire et la fertilité la seconde. Une ville sans climat importé a donc un hiver dans le ciel et un autre dans ses récoltes. C'est un petit correctif, à faire avant toute chose.

### 4.4 La météo ne voit pas la carte

`weatherAt` est bon pour un lieu : normale de saison, fronts de plusieurs jours, courbe du jour. Mais sa graine vient de la ville (`sceneWeather.ts`, ligne 84 ; `reserve.ts`, ligne 119). Deux villes à 15 km ont des fronts indépendants. Rien ne se déplace, le vent n'a pas de direction, et le relief n'agit que par l'altitude de la ville.

« La simulation la plus proche de la réalité possible » : un vrai modèle de climat (circulation de l'air, océans) est hors de portée d'un portable et ne se verrait pas en jeu. Ce qui se voit, ce sont **les causes** : il fait sec derrière la montagne, le vent vient de la mer, l'orage d'hier chez les voisins arrive aujourd'hui, le col est fermé en hiver. Tout cela s'obtient avec ce qu'Azgaar calcule déjà, si on le garde.

### 4.5 Le maillon manquant : la contrée

C'est le trou le plus large, et c'est lui qui empêche le zoom continu demandé. Dans une cellule de 1 750 km², le monde réel médiéval met des dizaines de villages, des champs autour, des bois, un moulin sur la rivière, un gué, une carrière. Chez nous : un point (la ville) et un tronçon de route abstrait.

Ce que cela coûte en jeu :
- on ne peut pas **quitter la route** ; un voyage est une suite de liens ;
- un lieu d'aventure (V4-43), un relais (V4-214), un camp de bande (V4-216) n'ont **pas d'endroit**, seulement une ville de rattachement ;
- « l'organisation de la vie liée aux conditions matérielles » n'a **nulle part où se montrer** : les cultures d'une contrée existent (`culturesDuPays`), mais aucun champ n'est quelque part.

### 4.6 Les raccords entre les maillons qui existent

- **Monde vers ville** : le plan de ville ne connaît pas son site. Le côté de la mer d'un port est tiré au hasard (`planDeVille.ts`, « Azgaar ne dit pas de quel côté est la mer ») alors que la géométrie le sait. Le fleuve d'une ville au bord d'un fleuve n'est pas donné au plan. Les routes qui sortent de la ville ne sont pas alignées sur les liens de la carte.
- **Ville vers société** : le plan ne lit ni les classes et institutions de la ville (V4-39), ni ses peuples, ni son histoire (un quartier brûlé, V4-220). Un village de 80 âmes et un bourg de 900 ont le même nombre de quartiers.
- **Ville vers lieu** : un lieu reçoit un bâtiment du plan, mais les dimensions de ses pièces viennent du gabarit, pas de l'empreinte du bâtiment (lu rapidement dans `spacePlan.ts` et `lieuxDuPlan.ts` : à confirmer à la conception).
- **L'écran** : la carte du monde et le plan de ville sont deux vues qu'un bouton alterne (« Ville | Monde »), le plan de la pièce est dans un autre onglet. Ce n'est pas un zoom.

### 4.7 Les routes

Ce qui existe est sérieux (V4-214) : le trafic d'un lien se recalcule chaque année (commerce plus passages), sa moyenne lente fait d'un sentier une route et d'une route abandonnée un sentier, puis l'efface ; cinq crans de fréquentation règlent les rencontres, les brigands et les relais.

Ce qui manque :
- **La création.** L'ensemble des liens est fixé par la carte. Deux villes que la carte n'a pas reliées ne le seront jamais, quelle que soit leur histoire ; une ville fondée hors carte n'a qu'un lien, vers sa voisine la plus proche.
- **Le tracé.** Un lien est une distance et un terrain dominant. Il ne passe par aucun col, aucun gué, aucun pont. Ces points de passage sont pourtant ce qui fait l'histoire d'une route (péage, fort, bourg-pont).
- **Les saisons.** Rien ne ferme un col enneigé ni un gué en crue, alors que la météo et les crues existent.
- **Le dessin.** La carte dessinée montre les routes d'Azgaar ; le genre simulé (sentier, route, effacé) n'y est pas reporté (`mapView.ts` ne le lit pas).
- **La convergence** force un lien à devenir route dans les cinquante dernières années si la carte le dit (`RATTRAPAGE_DE_LA_CARTE`) : la route n'a alors pas d'autre cause que « la carte le voulait ».

### 4.8 Le MJ ne retouche pas la carte

Aujourd'hui : tout dans Azgaar avant l'import ; la fiche d'une ville ; les meubles d'une pièce. Après l'import, ajouter un village, effacer une route, déplacer une frontière ou poser une forêt n'est pas possible dans l'app, et réimporter crée un monde neuf. Aucun plan de ville ne se retouche non plus.

### 4.9 Ce que la demande a de risqué

- **Le cap dit que le graphisme n'est pas une priorité** (`docs/CAP.md` §1 et §5 : « un plan schématique suffit »). Un zoom continu à la manière d'une carte en ligne est un chantier de rendu. Je recommande des **paliers** (§7.3), qui donnent le même parcours sans moteur de rendu.
- **Le gel de la largeur** (V4-261) interdit une couche nouvelle dans le pas annuel avant le banc de partie entière. La contrée à la demande n'est pas une couche annuelle ; les routes qui naissent modifient une couche existante mais changent les histoires. Les conceptions peuvent partir, le code qui change l'histoire attend le banc et le oui de l'auteur.
- **Le poids.** Garder le climat par cellule ajoute une vingtaine de kilo-octets au bloc de géométrie (441 ko sur Anteau). Une contrée tirée à la demande ne pèse rien en base. Aucun de ces chantiers n'ajoute de requête par tour s'il est tiré dans le noyau.

## 5. Les projets ouverts

Licences et états vérifiés le 30 décembre sur les pages des dépôts.

| Projet | Licence | Langage | Ce qu'il sait | Pourquoi il ne remplace pas Azgaar chez nous |
|---|---|---|---|---|
| **Azgaar's Fantasy Map Generator** | MIT | JavaScript, en cours de passage à TypeScript | relief, vents, pluie, rivières, biomes, peuples, États, villes, routes, biens, marchés ; un éditeur complet | c'est celui que nous avons. Son dépôt annonce une séparation à venir entre données, générateurs, éditeurs et rendus : s'il y arrive, on pourra appeler ses générateurs physiques sans cadre caché |
| **WorldEngine** (Mindwerks) | MIT | Python | plaques tectoniques, érosion, pluie avec ombre de montagne, perméabilité, zones de vie de Holdridge ; toujours entretenu (0.22) | Python : ne tourne ni dans le navigateur ni dans l'app installée sans un second moteur ; grille de pixels, aucune ville, aucune route. **Sa méthode est la meilleure référence** pour un relief qui a une cause |
| **Undiscovered Worlds** | GPL-3.0 | C++ | planètes entières, le climat le plus poussé du lot | application de bureau ; son auteur écrit que la version actuelle n'a pas encore de cartes régionales ; pas de sociétés |
| **mapgen4** (Red Blob Games) | Apache-2.0 | TypeScript | maillage, vent, pluie, rivières, très rapide ; ses petites bibliothèques (`dual-mesh`) sont faites pour être reprises | son auteur dit qu'il est fait pour être joli, pas réaliste ; pas de sociétés. **La meilleure base si l'on écrit un jour le nôtre** |
| **TownGeneratorOS** (watabou) | GPL-3.0 | Haxe | plan de ville médiévale | déjà porté chez nous ; la version publique n'a pas les plans d'eau de la version en ligne |
| **MapGenerator** (ProbableTrain) | LGPL-3.0 | TypeScript | villes en damier à l'américaine | pas le bon siècle |
| **Cataclysm: Dark Days Ahead** | CC BY-SA 3.0 | C++, données JSON | une carte du monde en tuiles, chaque tuile bâtie par des gabarits imbriqués écrits en données | pas un générateur à reprendre, mais **la meilleure bibliothèque de méthode pour les intérieurs** |

Les autres outils de watabou couvrent justement nos trous : Realm (la région, à l'échelle de la contrée), Village, Cave/Glade, Dungeon, Dwelling (l'intérieur d'une maison). Vérifié le 30 décembre sur sa foire aux questions : ils sont gratuits à l'usage et leurs cartes sont libres d'emploi, mais leur code n'est pas publié, sauf l'ancienne version de City que nous avons portée. On ne peut donc pas les embarquer ; ils servent de référence de méthode et de rendu (V5-10). Un projet tiers, `maphub` (MPL-2.0), en réécrit plusieurs : à évaluer dans V5-10.

**Conclusion.** Aucun projet ne couvre du monde à la pièce, et aucun ne simule une société sur son relief. Les jeux qui le font (ci-dessous) l'ont tous écrit eux-mêmes. Le choix n'est donc pas « Azgaar ou un autre », mais « que demande-t-on à Azgaar, et qu'écrit-on ».

## 6. Comment font les jeux de référence

**Dwarf Fortress.** Le monde naît de champs superposés : altitude, pluie, **drainage**, température, volcanisme, sauvagerie. Le biome est leur croisement (beaucoup de pluie et peu de drainage : un marais), et la pluie est corrigée après coup par l'ombre des montagnes. Un monde qui ne remplit pas ses conditions (assez de terres habitables, de montagnes) est rejeté et retiré. Surtout, **l'échelle fine n'est jamais stockée** : chaque case du monde se raffine en cases de région, puis en cases de terrain, par un tirage qui dépend de la case et de ses voisines, donc toujours le même. Les villes ont un plan avec marché, donjon, égouts et catacombes, et le sous-sol a ses étages.
À prendre : le croisement de champs plutôt qu'une table par biome ; le drainage (un seul champ de plus, et les marais, les sols lourds et les terres à blé ont une cause) ; le rejet d'un monde raté ; le raffinement à la demande ; l'étage sous terre.

**Caves of Qud.** La carte du monde est dessinée à la main et ne change pas. Chaque case vaut trois écrans sur trois, et chaque écran est bâti par **une suite de petits bâtisseurs** appliqués dans l'ordre (le terrain, puis la rivière et la route qui doivent se raccorder aux écrans voisins, puis les ruines, puis les habitants selon le niveau du lieu). Les ruines s'assemblent par un tirage sous contraintes à partir de motifs d'exemple. Les villages sont tirés avec leur histoire.
À prendre : la suite de bâtisseurs, chacun petit et testable seul ; la continuité aux bords (une rivière ne s'arrête pas à la limite) ; un monde fait à la main reste un monde de plein droit, ce qui vaut pour une carte dessinée par l'auteur.

**Cataclysm: Dark Days Ahead.** Les bâtiments sont des gabarits en données, qui en contiennent d'autres (une cuisine tirée parmi cinq dans une maison tirée parmi vingt), avec des palettes de meubles par genre de lieu. C'est exactement ce que nos gabarits d'espace commencent à faire, et ce que l'éditeur de fiche (V4-63) saurait un jour éditer.

**Ultima Ratio Regum.** Le plan d'une ville reflète la société qui l'a bâtie : sa religion, son régime et ses lois décident des quartiers, des bâtiments et de leur style. C'est la demande « les conditions donnent une organisation de la vie » appliquée à la ville, et nous avons déjà les données pour le faire (V4-39, V4-35).

**Daggerfall.** Villes et donjons assemblés à partir de blocs faits à la main : très peu de calcul, beaucoup de variété perçue, mais une répétition qui finit par se voir. Une mise en garde pour nos gabarits.

## 7. Recommandations

### 7.1 Azgaar : le garder pour la terre, lui reprendre la société

Trois voies, de la moins chère à la plus chère.

| | A. Tel quel | B. Azgaar pour la terre seule (recommandée) | C. Un générateur de relief maison |
|---|---|---|---|
| Azgaar donne | tout | terres, eaux, relief, climat par cellule, vents, biomes, fleuves, volcans, emplacements habitables | rien |
| Notre moteur décide | l'histoire, pliée vers la carte | villes fondées, populations, États, frontières, peuples, fois, routes | tout |
| Prix | rien | celui de V4-265 et 266, déjà au backlog, plus la lecture du climat par cellule | une dizaine de tickets `M` et `L`, puis un long réglage à l'œil |
| Ce qu'on y gagne | | une seule cause pour chaque chose ; plus de convergence pour un monde généré | la maîtrise complète, le calcul sur le serveur, le drainage et les plaques |
| Ce qu'on y perd | la cohérence | rien : une carte dessinée par l'auteur garde la voie A | des semaines, pour un relief longtemps moins beau |

La voie B ne ferme pas la voie C : les deux remplissent le même monde abstrait. Je recommande de **ne décider de C qu'après B**, si le relief d'Azgaar se révèle alors la limite. Si oui, partir de `dual-mesh` de mapgen4 (Apache-2.0) et de la méthode de WorldEngine, pas d'une page blanche.

### 7.2 La géographie physique : tout garder, une seule source

1. **Une seule table du climat par biome** (correctif, §4.3).
2. **Garder par cellule** la température, la pluie et la bande de vent, à côté de la hauteur et du biome. Le climat d'un endroit quelconque devient lisible, pas seulement celui des villes.
3. **Un champ de drainage**, déduit de la pente et de la rivière, pour que la fertilité soit un croisement de champs (à la manière de Dwarf Fortress) et non une table par biome.
4. **Une météo qui se déplace** : les fronts se tirent par région du monde et glissent dans le sens du vent dominant ; chaque lieu lit le front qui passe au-dessus de lui, corrigé par son altitude et son versant. `weatherAt` garde sa forme ; seule l'origine de ses fronts change. Le ciel d'une partie en cours changerait : à faire à une frontière de version, avec le choix de l'auteur.
5. **Les saisons ferment des passages** : col enneigé, gué en crue, fleuve gelé qu'on traverse à pied. Ce sont des lectures de la météo et du relief par le voyage, pas une couche.

### 7.3 Le zoom : une échelle de cinq paliers, une seule règle

**La règle, la même partout** (celle de l'ADR 0132, étendue) : chaque palier est **tiré à la demande, à graine fixe, à partir du palier du dessus et du wiki**, jamais stocké ; seules **les retouches** sont gardées ; **le wiki l'emporte** (un lieu qui a sa page a sa place) ; le serveur n'envoie que ce que le personnage connaît.

| Palier | Maille | Ce qu'on y voit | État |
|---|---|---|---|
| Monde | 40 km | terres, reliefs, États, villes, routes | existe |
| **Contrée** | environ 1 km | villages, hameaux, champs, pâtures, bois, moulins, gués, ponts, carrières, relais, lieux d'aventure, camps | **à écrire** |
| Ville | 10 m | quartiers, rues, murailles, bâtiments connus | existe, à raccorder |
| Lieu | 1 m | les pièces d'un bâtiment, emboîtées dans son empreinte | existe à moitié |
| Pièce | 0,5 m | meubles, gens, lumière | existe |

**La contrée**, par une suite de petits bâtisseurs (la méthode de Caves of Qud) : le terrain raffiné depuis la cellule et ses voisines (relief, rivière, côte qui se raccordent aux bords) ; puis l'occupation du sol d'après la fertilité, le climat et la population rurale de la ville (champs sur la bonne terre près de l'eau, pâtures sur les pentes, rien dans le désert hors de l'oasis) ; puis les villages et hameaux, dont le nombre sort de la population et le métier des ressources (hameau de pêche, de mineurs, de bûcherons) ; puis les chemins qui les relient à la route ; puis les lieux que la simulation connaît déjà sans endroit (relais, ruines, camps, sources magiques, terres perdues). C'est là que la demande « très peu ou beaucoup de vie, des cultures adaptées » devient visible.

**À l'écran** : l'onglet Carte reçoit un sélecteur de palier (Monde, Contrée, Ville, Lieu, Pièce) et une molette qui passe au palier suivant sous le curseur. Pas de moteur de zoom continu. Cet écran demande des esquisses.

**Sous terre** : un étage par lieu qui en a (cave, égout, mine, grotte), pas un monde souterrain. À ne faire que quand un lieu d'aventure le demande.

### 7.4 Les routes naissent, vivent et meurent

Dans un monde généré, **aucune route à l'an zéro**. Chaque année, le commerce et les passages entre deux villes voisines (déjà calculés) cherchent le chemin le moins coûteux sur les cellules : la pente, la forêt, le marais et la traversée d'une rivière coûtent. Ce chemin foulé devient sentier, puis route (la règle de V4-214, inchangée), et ses points de passage obligés deviennent des lieux : le col, le gué, puis le pont quand un État assez riche le bâtit, avec son péage ou son fort. Un État entretient ses routes selon son trésor ; une route sans entretien se dégrade. La carte dessine le genre simulé.

C'est une extension de la couche des routes, pas une couche nouvelle, mais elle change les histoires : sa conception se fait avec V4-265 (le présent qui sort de l'histoire), son code après le banc.

### 7.5 Les conditions matérielles décident de la vie

- **Une capacité d'accueil par cellule**, calculée par notre `milieu.ts` à partir des champs gardés (§7.2), remplace l'indice d'Azgaar : dans un monde généré, c'est elle qui dit où une ville peut naître et jusqu'où elle grossit. Une seule fertilité, lue par l'histoire, la nature, l'économie et la contrée.
- **Le plan d'une ville lit sa société** (la méthode d'Ultima Ratio Regum) : quartier des métiers d'après ses ressources, quartier riche et bas quartiers d'après ses classes (V4-39), temple d'après sa foi, ghetto ou quartier d'un peuple d'après ses mœurs (V4-35), friche d'un quartier brûlé.
- **Le plan d'une ville lit son site** : la mer du bon côté, le fleuve à travers, les portes face aux routes.

### 7.6 Le MJ retouche à toutes les échelles

Une seule mécanique : **une liste de retouches par palier**, rangée dans un bloc réservé au MJ, appliquée par-dessus le tirage (comme `space_plan`). Monde : ajouter, retirer, déplacer ou renommer une ville, une route, un lieu ; repeindre le biome ou la hauteur d'un groupe de cellules. Contrée : poser ou retirer un village, un bois, un pont. Ville : épingler un lieu sur un bâtiment, ajouter ou raser un bâtiment, un mur. La base tirée n'est jamais modifiée, donc une retouche s'annule.

Deux points à trancher à la conception : ce que la simulation fait d'une retouche (une ville retirée devient-elle une ruine avec une date, ou n'a-t-elle jamais existé ?), et le sort d'une carte réimportée après des retouches. Pour une table menée par une personne, je recommande « la retouche vaut à partir d'aujourd'hui » : l'histoire passée n'est pas rejouée.

### 7.7 Idées pour enrichir, sans ticket pour l'instant

- **Voir loin depuis une hauteur** : monter au col ou à la tour lève le brouillard sur la vallée. Le relief devient un outil de jeu.
- **Les cartes comme objets** : une carte achetée révèle une contrée, plus ou moins juste selon son auteur ; une carte fausse est un mensonge de plus (V4-45).
- **Des noms nés du lieu et de l'histoire** (V4-37) : « le Gué du Roi », « le Bois Brûlé ».
- **Des frontières qui suivent la terre** : une crête ou un fleuve tient mieux qu'une plaine, et pèse sur l'issue d'une guerre.
- **Le sol s'use** : déboisement autour d'une ville qui grossit, terres épuisées, puis friches quand elle se vide. Lisible sur la carte de la contrée d'une année à l'autre.
- **La mer** : vents et courants gardés donnent des durées de traversée selon la saison et des routes maritimes qui ont un sens.
- **Rejeter un monde raté** à la génération (trop peu de terres habitables, un seul peuple) : le garde-fou de Dwarf Fortress, à joindre au banc.

## 8. Ordre proposé

| Rang | Chantier | Qui | Taille | Change les histoires | Attend |
|---|---|---|---|---|---|
| 1 | Une seule table du climat par biome | Opus | `S` | un peu (récoltes des villes sans climat importé) | rien |
| 2 | Garder climat et vent par cellule à l'import ; le climat d'un endroit quelconque | Opus | `M` | non | rien |
| 3 | Concevoir l'échelle des paliers et les retouches du MJ : ADR, spec, esquisses de l'écran | Fable | `M` | non | rien |
| 4 | La contrée à la demande (noyau), puis son écran | Opus, puis Sonnet | `L`, `M` | non | 2 et 3 |
| 5 | Le plan de ville lit son site et sa société | Opus | `M` | non (les plans changent) | 3 |
| 6 | Les retouches du MJ sur le monde, la contrée et la ville | Opus, écran Sonnet | `L` | selon le choix du §7.6 | 3 |
| 7 | La météo qui se déplace, les passages fermés par la saison | Opus | `M` | non (le ciel change) | 2 |
| 8 | Concevoir les routes qui naissent et la capacité d'accueil, avec V4-265 | Fable | `M` | oui | le banc (V4-262) pour le code |
| 9 | Décider de la voie C (relief maison) | l'auteur | | | 8 |

Les rangs 1 et 2 sont sûrs et utiles quelle que soit la suite. Le rang 4 est le plus gros gain visible. L'ordre est celui du thème, à l'intérieur du backlog V5 ; il ne dépend pas de la base embarquée (V5-1 à 5) et peut avancer à côté.

## 9. Ce qu'il faut à l'auteur

Trois choix, chacun avec ma recommandation :

1. **Azgaar** : le garder pour la terre et lui reprendre la société (voie B), ou écrire dès maintenant notre relief (voie C). Je recommande B.
2. **Le zoom** : cinq paliers avec un sélecteur, ou un zoom continu. Je recommande les paliers, conformes au cap.
3. **La place dans le backlog** : tranché par l'auteur le 30 décembre, pendant l'audit : **la carte va au backlog V5** (`docs/BACKLOG_V5.md`, thème 3). Reste une question : le rang 1 (une seule table du climat par biome) est un défaut d'aujourd'hui, petit et sans lien avec la carte à venir ; je recommande de le corriger en V4.

**Choix de l'auteur, le 30 décembre** : la voie B, Azgaar pour la terre seule. Les paliers sont pris par défaut. Les tickets V5-8 à V5-18 sont ouverts d'après le §8 (`docs/backlog-v5/03-la-carte-du-monde-a-la-piece/`).

## 10. Limites de cet audit

- Lecture du code et un relevé sur l'export d'Anteau ; aucun essai à l'écran, aucune mesure sur la Surface.
- Le calcul des vents et de la pluie d'Azgaar est décrit d'après ses calques et sa documentation, sans relecture de son code (la copie embarquée est minifiée).
- Les emprunts possibles aux outils de watabou et le lien entre empreinte de bâtiment et pièces sont à confirmer (§5, §4.6).
- Dwarf Fortress et Caves of Qud sont décrits d'après leurs wikis et ce que leurs auteurs ont publié, pas d'après leur code.

## Sources

- [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator)
- [WorldEngine](https://github.com/Mindwerks/worldengine)
- [Undiscovered Worlds](https://github.com/JonathanCRH/Undiscovered_Worlds)
- [mapgen4](https://github.com/redblobgames/mapgen4)
- [TownGeneratorOS](https://github.com/watabou/TownGeneratorOS)
- [MapGenerator](https://github.com/ProbableTrain/MapGenerator)
- [Les générateurs de watabou](https://watabou.github.io/) et [sa foire aux questions](https://watabou.github.io/faq.html)
- [Dwarf Fortress, génération avancée du monde](https://dwarffortresswiki.org/index.php/40d:Advanced_World_Generation)
- [Caves of Qud, zones et mondes](https://wiki.cavesofqud.com/wiki/Modding:Intro_-_Zones_and_Worlds)
