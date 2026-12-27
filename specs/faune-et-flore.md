# La faune et la flore

**Statut :** note de conception, rédigée par Fable le 9 décembre 2026 (V4-71), à la demande de l'auteur (« j'aimerais des plantes de plusieurs biomes, et pas seulement l'Europe tempérée »). Décision : ADR 0149 (proposée). Tickets : `docs/backlog-v4/08-la-faune-et-la-flore/`.

Le cap tient (`docs/CAP.md`) : **le moteur simule, l'IA raconte**. Aucun animal, aucune plante, aucun chiffre ne vient du modèle.

## 1. Ce qui existe, et ce qui manque

| Sujet | Aujourd'hui | Manque |
|---|---|---|
| Biomes | Les 13 biomes d'Azgaar (`src/core/worldgen/biomes.ts`), portés par chaque ville (`settlement.biome`) et chaque cellule de la carte | Rien |
| Terrains de route | 8 terrains du SRD avec leur DD de cueillette (`src/core/voyage/terrain.ts`) | Rien |
| Chercher à manger | Une heure, Survie contre le DD du terrain, d6 + Sagesse livres de nourriture et autant d'eau (`src/core/voyage/cueillette.ts`, V3.2-233) | La même « nourriture » partout, en toute saison, sans fin. Chasser, cueillir et pêcher sont un seul geste |
| Bêtes de la route | Une table maison par terrain, 8 listes (`FAUNE` dans `src/core/voyage/rencontre.ts`) : le SRD ne donne pas d'habitat | Des listes par biome (la jungle, la taïga et la forêt tempérée partagent aujourd'hui la même) ; un lien avec le gibier |
| Faune du SRD | 85 bêtes sur 316 créatures (`data/srd/srd-2024.json`) : loup, cerf, ours, élan, sanglier, lion, tigre, éléphant, chameau, crocodile, ours polaire, mammouth, requins… | Le petit gibier (lièvre, perdrix, canard), absent du SRD, et un habitat pour chacune |
| Flore | Rien. Le SRD n'a que des objets (potion de soins, antitoxine, poisons) | Tout le catalogue |
| Climat et saison | La météo se calcule par lieu et par date (`src/core/weather/`, ADR 0116) ; l'histoire a un climat et des récoltes par année (`sim/climat.ts`, `sim/recoltes.ts`, ADR 0137) | La nature sauvage n'en dépend pas |
| Catalogue du monde | Prévu (`specs/generation-du-monde.md` §6, ticket G-5 « limité au biome tempéré »), jamais commencé | Voir §3 : la limite au tempéré est levée |

**Pourquoi « Europe tempérée » ?** C'était la limite du vieux ticket G-5, écrite pour commencer petit quand le solo ne connaissait qu'une auberge. Elle n'a plus de raison : une carte d'Azgaar a ses treize biomes, et un voyage les traverse. Le catalogue couvre donc **tous les biomes dès le départ**.

## 2. Les principes

1. **Par réserves au loin, par espèces de près.** On ne simule ni un cerf ni un buisson. Chaque contrée a un **niveau** par grande famille ; l'espèce précise naît au moment où le personnage cherche (ADR 0104, « matérialisés par tirage à graine fixe quand on les découvre »).
2. **Rien n'est stocké qui se recalcule** (règle 16). Le niveau d'une réserve se déduit du biome, du climat du lieu à cette date, de la météo récente et de l'année. On ne garde que **la pression** : ce qui a été prélevé, là où quelqu'un a prélevé.
3. **Aucune carte fixe.** Tout part du biome, du climat et du relief que porte la carte de la partie, quelle qu'elle soit. La saison se lit dans le climat du lieu (température et pluie du mois), jamais dans un nom de mois ni dans un hémisphère supposé.
4. **Les chiffres viennent des règles.** Une plante ne porte pas ses propres dégâts : « toxique » renvoie à un gabarit de poison des règles, « comestible » à des kilos de nourriture, « médicinale » à un ingrédient d'une recette existante.
5. **Ce que le personnage ignore reste caché.** Une plante jamais vue s'affiche par ce qu'on en voit (« des baies noires et luisantes ») jusqu'à ce qu'elle soit reconnue, comme les inconnus de la scène (ADR 0144).
6. **Chercher et ne rien trouver se disent pareil.** Un jet raté et une réserve vide répondent tous deux « tu n'as rien trouvé » (décision de l'auteur sur les fouilles).

## 3. Le catalogue

### 3.1 D'où viennent les données

- **La faune** : les bêtes et monstres du SRD gardent leur fiche. On leur ajoute, à part, un **habitat** (biomes, relief, rôle) : contenu maison, puisque le SRD n'en donne pas. Le petit gibier absent du SRD entre au catalogue **sans fiche de combat** : on ne se bat pas contre une perdrix.
- **La flore** : des espèces réelles. Wikidata (source déjà choisie, données CC0) fournit **l'identifiant, le nom français, le nom latin et la famille botanique**. Il ne fournit pas de façon fiable le biome, la saison ni les usages : ces champs sont **rédigés pour le jeu** (contenu maison, écrit dans nos mots, jamais copié de Wikipédia). Les faits botaniques eux-mêmes ne sont la propriété de personne.
- **La magie** : pas d'espèces magiques posées à la main. Chaque plante et chaque bête du catalogue peut avoir une **variante altérée**, qui n'apparaît que dans une terre marquée par la magie (§3.8, choix de l'auteur du 9 décembre).

Des espèces de continents différents peuvent partager un biome (un figuier de Barbarie à côté d'un dattier) : le monde est imaginaire, seul le biome compte.

### 3.2 La taille

De 12 à 20 plantes par biome, soit **150 à 200 espèces** au total (beaucoup vivent dans plusieurs biomes), chacune avec sa variante altérée possible. Assez pour que cent heures ne répètent pas toujours la même baie ; assez peu pour que l'auteur relise la liste.

### 3.3 Le format d'une entrée

Identifiants en anglais (règle 15), libellés en français dans la donnée.

| Champ | Contenu |
|---|---|
| `key`, `name`, `latin`, `wikidata` | Clé stable, nom français, nom latin, identifiant Wikidata (absent pour une plante magique ou maison) |
| `family` | La famille de réserve (§4.1) |
| `biomes` | Un ou plusieurs des 13 biomes |
| `relief` | Facultatif : `hill`, `mountain`, `coast`, `river` |
| `periods` | Quand on la trouve : `spring`, `summer`, `autumn`, `winter` (climats à quatre saisons), `wet`, `dry` (climats tropicaux), ou `all_year` |
| `rarity` | `common`, `uncommon`, `rare` |
| `parts` | Ce qu'on récolte : baie, fruit, noix, feuille, racine, écorce, sève, chapeau… |
| `uses` | Liste fermée : `edible`, `medicinal`, `toxic`, `timber`, `fiber`, `dye`, `aromatic`, `fodder`, `magic` ; chaque usage peut pointer une règle |
| `signs` | Deux ou trois traits visibles, courts, écrits pour le jeu : ce que voit quelqu'un qui ne la connaît pas, et ce que le récit peut dire |
| `climates` | Facultatif : `hot`, `temperate`, `cold`, quand le biome ne suffit pas |
| `cultivated` | Facultatif : présent pour une plante cultivée (§3.6), avec ses biomes, ses familles de denrées et sa description courte |
| `lookalike` | Facultatif : la clé d'une plante avec laquelle on la confond (cèpe et bolet de Satan, ail des ours et colchique) |
| `source` | `wikidata`, `srd` ou `homebrew` |

Une entrée d'animal garde les mêmes champs utiles, avec `role` (`small_game`, `big_game`, `predator`, `fish`, `mount`, `vermin`, `domestic` hors nature, `monster` pour les créatures de la route, qu'on ne chasse pas) et, quand elle existe, la clé de sa fiche du SRD.

Le schéma (V4-74, `src/core/nature/catalogue.ts`) range les champs de cueillette d'une plante sous `wild` : une espèce sauvage et cultivée (le dattier) garde une seule clé. Une bête a en plus `habitats` (grotte, ville, ferme, ruines, terres perdues) et `restrictions`, pour ce qui ne vaut que dans un biome (le marais chaud).

### 3.4 Où vit la donnée

Dans le dépôt, sous `data/nature/` (flore, faune, habitats), comme le SRD : c'est une donnée libre, pas une règle personnelle. Le noyau la lit directement ; **aucune migration**. La page du wiki d'une plante naît dans le wiki de la partie quand le personnage la découvre. Le type de fiche « élément du monde » prévu par G-5 attend qu'on ait besoin d'éditer une plante à l'écran (ADR 0149).

### 3.5 Les treize biomes, en exemples

Ces exemples montrent l'esprit ; la vraie liste est l'objet de V4-72 (plantes) et V4-73 (animaux), relues par l'auteur.

| Biome | Plantes | Gibier | Prédateurs et dangers |
|---|---|---|---|
| `marine` (côtes, mer) | laminaire, dulse, salicorne, criste marine | poissons, crabe, coquillages, phoque | requins, pieuvre géante |
| `hot_desert` | dattier, figuier de Barbarie, acacia, aloès, coloquinte (toxique) | gazelle, lièvre du désert, chameau sauvage | chacal, hyène, scorpion géant, serpents |
| `cold_desert` | saxaoul, armoise, éphédra, rhubarbe sauvage | saïga, gerboise, chameau | loup, panthère des neiges |
| `savanna` | baobab, karité, tamarinier, acacia gommier, sorgho sauvage | antilope, phacochère, éléphant, rhinocéros | lion, hyène, chacal |
| `grassland` | ortie, pissenlit, oseille, achillée, ciguë (toxique) | lièvre, perdrix, cheval sauvage | loup |
| `tropical_seasonal_forest` | teck, manguier, bambou, curcuma, noix vomique (toxique) | cerf, sanglier, singes | tigre, panthère, serpent constricteur |
| `temperate_deciduous_forest` | chêne, noisetier, ronce, cèpe, ail des ours, belladone (toxique) | cerf, sanglier, lièvre | loup, ours brun |
| `tropical_rainforest` | cacaoyer, hévéa, vanillier, igname, liane à curare (toxique) | tapir, pécari, singes | panthère, serpent constricteur géant |
| `temperate_rainforest` | thuya géant, fougère, airelle, chanterelle, if (toxique) | wapiti, saumon | ours noir, puma |
| `taiga` | épicéa, bouleau, myrtille, airelle rouge, chaga, lédon | élan, lièvre variable, tétras | loup, ours brun, lynx |
| `tundra` | lichen des rennes, plaquebière, saule nain, camarine | renne, lagopède, lemming | ours polaire, loup, mammouth |
| `glacier` | presque rien : quelques lichens | phoque et poisson sur les bords | ours polaire |
| `wetland` | roseau, massette, cresson, canneberge, saule, ciguë aquatique (toxique) | canard, grenouille, castor | crocodile, grenouille géante, serpents |

### 3.6 Les plantes cultivées

Une trentaine d'espèces cultivées entrent au même catalogue, avec `cultivated: true` et les biomes où on les cultive : céréales (blé, orge, seigle, avoine, riz, millet, sorgho, maïs), racines (pomme de terre, igname, manioc, navet), fruits et boissons (vigne, olivier, pommier, dattier, bananier, canne à sucre, houblon, thé), fibres (lin, chanvre, coton). Elles ne se cueillent pas dans la nature : elles disent **ce que la campagne d'une ville cultive**, donc ce que servent ses auberges (V4-80) et ce que produisent ses familles de denrées (`specs/economie-des-denrees.md` §4). La « récolte » de l'histoire du monde reste un seul chiffre ; la culture principale d'une ville lui donne un nom (« le riz a manqué »).

### 3.7 Le nom du monde et le rappel de la plante réelle

Choix de l'auteur : chaque monde donne **son propre nom** à chaque espèce, et la page garde **le lien avec la plante réelle**, pour que la personne qui joue se la représente.

- Le catalogue garde l'espèce réelle (`name`, `latin`, `wikidata`). Le nom du monde n'y est pas : il se **tire à graine fixe** (graine du monde, clé de l'espèce) dans la langue de nommage du peuple du lieu (V4-37). Rien n'est stocké (règle 16).
- À l'écran et dans le récit : le nom du monde. Sur la page du wiki et au survol : une ligne hors jeu, « Dans notre monde : l'ortie ».
- Tant que V4-37 n'existe pas, le jeu affiche les vrais noms.
- Un réglage de partie choisit : vrais noms, ou noms du monde avec le rappel (comme tout réglage, modifiable en cours de partie).
- Le récit reçoit le nom du monde et les signes ; il ne reçoit le nom réel que si le réglage est sur « vrais noms ».
- Les animaux suivent la même règle, sauf les créatures du SRD, qui gardent leur nom de règle.

### 3.8 L'empreinte magique et les variantes altérées

Choix de l'auteur (9 décembre 2026) : toute plante et toute bête peut avoir une variante magique, qui dépend d'une **longue exposition à la magie**.

**L'empreinte magique d'une contrée.** Quatre niveaux : nulle, faible, nette, forte. Elle se **recalcule** d'après le monde et son histoire (règle 16) :

- une **source naturelle** de magie, tirée à graine fixe à la création du monde (quelques-unes par carte, d'après le relief) ;
- les **faits de l'histoire** : guerre de mages, catastrophe magique, puissance installée (dragon, archimage), artefact resté longtemps au même endroit, lieu maudit ou sacré (les « terres marquées » de V4-42) ;
- le **temps** : l'empreinte monte en décennies d'exposition et s'efface en siècles ; elle déborde un peu sur les contrées voisines.

Chaque empreinte a une **teinte**, liste fermée, qui dit d'où elle vient : `fire`, `cold`, `storm`, `life`, `death`, `mind`, `shadow`, `light`. Une source naturelle tire la sienne ; un fait d'histoire la donne (une guerre de feu laisse `fire`).

**Les plantes altérées.** Dans une contrée marquée, une cueillette a une petite chance, selon le niveau, de trouver un pied altéré de l'espèce tirée. Sa propriété se décide en deux temps, à graine fixe (monde, espèce) :

1. **Le cas courant : ce que la plante fait déjà, en mieux.** Comestible : elle nourrit plus. Médicinale : le remède est d'un cran plus fort. Toxique : le poison d'un cran plus fort. Bois : plus dur. Fibre : plus solide. Teinture : une couleur qui ne passe pas.
2. **Le cas rare : une propriété tirée** dans une table fermée (`docs/nature/flore.md`, « Les propriétés altérées »), pondérée par la teinte de l'empreinte.

- **Fixe par monde et par espèce** : dans un monde donné, l'ortie altérée a toujours la même propriété. Le personnage l'apprend une fois, le wiki la garde ; un autre monde en tire une autre.
- **Rare et lente** : au plus une trouvaille sur dix dans une terre à forte empreinte ; un pied altéré met des années à revenir (pression propre), pour qu'un remède puissant ne se cueille pas à volonté.
- **En ville**, un geste net (« je cueille des baies ») répond qu'il faut sortir, sans prendre de temps ; une phrase qui nomme la nature (« dans la campagne ») suffit à sortir. En mer, rien. L'eau garde la règle du terrain (V4-76).
- **À la table et à l'étal** (V4-80) : une auberge sert et un marché vend ce que le pays donne cette semaine. La réserve « rare » monte le prix, « rien » retire l'offre ; l'économie (`specs/economie-des-denrees.md` §4) garde le plus fort des deux facteurs, sans les multiplier.
- **Reconnaître** : un test d'Arcanes (Intelligence), pas de Nature ; sans lui, la plante passe pour l'espèce ordinaire, avec un signe en plus (une lueur, une tiédeur, une odeur d'orage).
- **Les chiffres viennent des règles** : « un cran plus fort » et chaque propriété tirée pointent une règle du vocabulaire d'effets commun (V4-61) ; le catalogue ne porte aucun chiffre.
- **L'envers** : une empreinte `death` ou `shadow` peut aussi **gâter** : une comestible altérée devient toxique. Le tirage le dit, et le personnage ne le sait qu'en la reconnaissant.

**Les bêtes altérées.** Même mécanisme, et le SRD a déjà les fiches : les formes géantes et sanguinaires sont les formes altérées des bêtes ordinaires (loup → loup sanguinaire, sanglier → sanglier géant, araignée → araignée géante ; table dans `docs/nature/faune.md`). Elles vivent surtout dans les terres marquées. Aucun chiffre n'est inventé. Les traits tirés (une résistance, un souffle) attendent les fiches de créatures standard (V4-60). Une bête altérée laisse une peau, des os ou un organe qui valent cher et servent d'ingrédient.

**Les denrées altérées** : `specs/economie-des-denrees.md` §3.2.

**Dans l'histoire du monde.** Une terre à forte empreinte attire (mages, cueilleurs, convoitises) ou repousse (terre gâtée) : ce sont des causes pour les autres couches, pas des dés.

### 3.9 Les terres perdues et les fossiles

Choix de l'auteur (9 décembre 2026).

- **Les terres perdues** : les dinosaures du SRD (tricératops, tyrannosaure, plésiosaure, allosaure, ankylosaure, archélon, ptéranodon) ne vivent que dans une région marquée « terres perdues » (une île, une vallée fermée, un plateau), tirée à la création du monde ; un monde peut n'en avoir aucune.
- **Les fossiles** : des os de ces bêtes affleurent dans certains coins (falaises, carrières, déserts, berges ravinées), tirés à graine fixe d'après le relief. On les trouve en fouillant (Investigation ou Nature). Les peuples voisins les ont expliqués à leur façon, dragons ou géants : une source de légendes (`history/legendes.ts`) et de noms de lieux. Un beau fossile se vend aux connaisseurs (`specs/economie-des-denrees.md` §6.1).

## 4. La réserve d'une contrée

### 4.1 Les familles

Liste fermée : `small_game` (petit gibier), `big_game` (gros gibier), `predators` (prédateurs), `fish` (poisson et coquillages), `fruits` (baies, fruits, noix), `roots` (racines, tubercules, pousses), `mushrooms` (champignons), `herbs` (herbes médicinales et aromatiques), `wood` (bois et fibres).

### 4.2 La contrée

Une **contrée** est le pays autour d'un site de la carte (ville, bourg ou hameau du monde abstrait, `WorldSite`). Un tronçon de route appartient à la contrée du site le plus proche ; il garde son propre relief (colline, montagne). Le mot « zone » est déjà pris ailleurs : on dit « contrée ».

### 4.3 Le niveau

Cinq niveaux, dits en mots : **rien, rare, ordinaire, abondant, foisonnant**. Le calcul, pur et à graine fixe :

```
niveau = base(biome, relief, famille)
       × saison(climat du lieu, mois, famille)    le climat vient de src/core/weather
       × météo récente(famille)                   pluie → champignons ; gel, neige → racines, herbes
       × année(climat et récolte de la région)    sim/climat.ts, sim/recoltes.ts
       − pression(contrée, famille)               la seule valeur gardée
```

- `base` est une table maison, 13 biomes × 9 familles.
- La **pression de fond** vient de la population : autour d'une grande ville, le gibier est rare sans que personne n'ait rien stocké (elle se déduit de `settlement.population`).
- La **pression gardée** naît des prélèvements du personnage et des grands événements de l'histoire (une famine vide les bois). Elle **s'efface avec le temps**, à un rythme par famille : des semaines pour les herbes et les champignons, une saison pour le petit gibier, des années pour le gros gibier, des décennies pour le bois. Elle se rattrape à la lecture, comme une ville à l'arrivée (V3.2-201).

Réglages de V4-75 (`src/core/nature/reserve.ts`), à ajuster au jeu :

- Un climat est **tropical** (saisons `wet` et `dry`) quand son mois le plus froid reste au-dessus de 18 °C et qu'il y pleut ; sinon il a quatre saisons. Un désert chaud n'a donc pas de saison des pluies.
- La **météo récente** relit le ciel des vingt derniers jours, à la même graine que la météo affichée : pluie pour les champignons, gel ou neige au sol pour les champignons (rien), les racines, les herbes, les fruits et le poisson.
- L'**année** reprend la perte de récolte de l'histoire (`pertesDe`), d'après l'écart de température et la sécheresse que l'histoire laisse au présent.
- La **pression de fond** raréfie (jusqu'à 60 % du gros gibier autour de 20 000 personnes) sans jamais éteindre à elle seule une réserve.
- La pression s'efface en fraction de l'**année du monde**, quelle que soit sa longueur.

### 4.4 Ce que le niveau change

- **Le DD** : celui du terrain du SRD, moins 2 par cran d'abondance, plus 2 par cran de rareté.
- **Le rendement** : celui d'aujourd'hui, multiplié selon le niveau.
- **Les rencontres** : des prédateurs nombreux et un gibier rare font des bêtes affamées, plus hardies près des routes et des villages.
- **Les étals** : ce que vend une ville suit la saison et le pays ; le prix monte quand la réserve baisse.
- **Le récit** : le moteur donne un ou deux détails de nature vrais (ce qui fleurit, ce qui manque).

## 5. En jeu

- **Chercher** se précise : cueillir (fruits, racines, champignons, herbes), poser des collets ou chasser le petit gibier, pêcher, ramasser du bois. La phrase écrite choisit la famille ; « je cherche de quoi manger » prend la meilleure du lieu.
- **Ce qu'on trouve a un nom.** L'espèce est tirée parmi celles du biome, du relief et de la période, pondérée par la rareté, avec une graine faite de la partie, de la contrée, du jour et de la famille : au même endroit le même jour, on trouve les mêmes plantes.
- **Reconnaître** : un test de Nature (Intelligence), plus facile pour une plante commune ou du pays d'origine du personnage, dit le nom et les usages. Sinon la plante reste « inconnue », avec ses signes. Un sosie toxique se confond sur un échec. Une herboriste peut la nommer.
- **S'en servir** : manger (nourriture, ou poison si on s'est trompé), vendre, et fabriquer avec les règles existantes (matériel d'herboriste : potion de soins, antitoxine ; matériel d'empoisonneur : poison). Les recettes viennent des règles d'objets (V4-59), jamais du catalogue.
- **La traque du gros gibier** réutilise le moteur : Survie pour trouver la piste, Discrétion pour approcher, puis une attaque qui ouvre un combat contre la fiche du SRD (ADR 0121). La carcasse donne des kilos de viande et une peau.
- **Le wiki de la partie** : la page d'une plante ou d'une bête naît à la découverte, avec ce que le personnage en sait ; la page d'un lieu liste ce qu'il y a déjà trouvé.

## 6. Dans l'histoire du monde

Une couche « nature », annuelle, par ville, dans `src/core/worldgen/history/sim/` (règles communes de `specs/histoire-du-monde.md` §12) : deux indices, le gibier et les prédateurs du pays. Elle **réagit** aux autres couches et n'ajoute aucun dé nu (§12.6) :

- une année froide ou sèche fait baisser le gibier ;
- une famine pousse à chasser : le gibier s'effondre, ce qui aggrave l'année suivante ;
- une guerre ou une épidémie vide les campagnes : le gibier revient, les loups aussi ;
- un gibier effondré avec beaucoup de prédateurs donne un « hiver des loups » aux portes des villages ;
- une réponse possible d'un État (V4-36) : mettre une forêt en défens, ce qui crée le braconnage (V4-47).

Au présent de la partie, ces indices deviennent la pression de départ des contrées. Le budget de temps de la spec (§12.9) se mesure avant et après.

## 7. Ce qu'on ne fait pas

- Suivre des animaux ou des plantes un par un, hors de la scène.
- Une chaîne alimentaire complète, des cycles de reproduction, des maladies des plantes.
- Simuler les champs un par un : la « récolte » de l'histoire du monde reste un seul chiffre ; les plantes cultivées lui donnent seulement un nom (§3.6).
- Laisser l'IA nommer une plante, lui donner un effet ou en inventer une.
- Du contenu de règles sous droit dans le dépôt : seuls le SRD, Wikidata (CC0) et le contenu maison y entrent.

## 8. Choix de l'auteur (9 décembre 2026)

1. **La source des plantes** : une liste rédigée et relue par l'auteur, ancrée sur Wikidata. Pas d'import automatique.
2. **Les plantes cultivées entrent dans la liste** (blé, orge, riz, millet, maïs, vigne, olivier, lin, coton…), une trentaine, par biome : elles disent ce qu'une région cultive, ce qu'on y mange, et nourrissent l'économie des denrées (§3.6).
3. **Les noms** : un nom inventé par monde, avec le rappel de la plante réelle (§3.7).
4. **La magie** : pas d'espèces magiques à part ; une variante altérée possible pour chaque plante et chaque bête, d'après l'empreinte magique de la contrée (§3.8). Les 12 propositions de plantes magiques deviennent la table des propriétés tirées.
5. **Les dinosaures** vivent dans des terres perdues ; des fossiles affleurent ailleurs (§3.9).
6. **Le moment** : les listes tout de suite (V4-72, V4-73 : de la rédaction, sans code), le code après le récit et les règles jouables, comme le reste du monde neuf.
