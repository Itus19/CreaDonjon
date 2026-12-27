# La faune et la flore

**Statut :** note de conception, rédigée par Fable le 9 décembre 2026 (V4-71), à la demande de l'auteur (« j'aimerais des plantes de plusieurs biomes, et pas seulement l'Europe tempérée »). Décision : ADR 0149 (proposée). Tickets : `docs/backlog-v4/08-la-faune-et-la-flore/`.

Le cap tient (`docs/CAP.md`) : **le moteur simule, l'IA raconte**. Aucun animal, aucune plante, aucun chiffre ne vient du modèle.

## 1. Ce qui existe, et ce qui manque

| Sujet | Aujourd'hui | Manque |
|---|---|---|
| Biomes | Les 13 biomes d'Azgaar (`src/core/worldgen/biomes.ts`), portés par chaque ville (`settlement.biome`) et chaque cellule de la carte | Rien |
| Terrains de route | 8 terrains du SRD avec leur DD de cueillette (`src/core/voyage/terrain.ts`) | Rien |
| Chercher à manger | Une heure, Survie contre le DD du terrain, d6 + Sagesse livres de nourriture et autant d'eau (`src/core/voyage/cueillette.ts`, V3.2-233) | La même « nourriture » partout, en toute saison, sans fin. Chasser, cueillir et pêcher sont un seul geste |
| Bêtes de la route | Celles de la contrée et de sa réserve depuis V4-78 (avant : une table maison par terrain, 8 listes) | — |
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

*Règles de construction de V4-98 (27 décembre 2026), écrites d'après ces choix ; à relire par Fable. Elles vivent ici plutôt qu'au §12 de l'histoire : l'empreinte lit l'histoire, elle n'y entre pas.* Code : `src/core/nature/empreinte.ts`.

Une **contrée** est le pays d'une ville de la carte, comme pour la réserve (§4). Une marque a une **force** de 0 à 3 : faible dès 0,5, nette dès 1,5, forte dès 2,5. La plus forte donne le niveau et la teinte ; les marques ne s'ajoutent pas.

| Ce qui marque | Force au plus haut | Rythme |
|---|---|---|
| source naturelle | 2, ou 3 pour une sur trois | toujours là |
| guerre de mages | 2,2 | d'un coup |
| catastrophe magique | 3 | d'un coup |
| puissance installée | 3 | un degré par trente ans |
| lieu maudit ou sacré | 2,4 | un degré par cinquante ans |
| artefact resté en place | 1,2 | un degré par siècle |

- **S'effacer** : la cause partie, la marque perd un degré par siècle. Une guerre de mages est nette, faible au bout d'un siècle, nulle avant trois.
- **Déborder** : une voisine par la terre, à cent kilomètres au plus, en reçoit quatre dixièmes.
- **Les sources** : une pour soixante contrées, de une à huit par monde, jamais deux voisines, et une forte pour vingt contrées au plus. Le tirage préfère les volcans, les montagnes, les marais, les glaces et les grandes forêts, loin des villes de plus de 10 000 âmes ; la teinte suit le biome et le relief.
- **Les faits** : les artefacts de l'histoire (V3.2-199) comptent déjà. Les guerres de mages, les catastrophes magiques, les puissances et les lieux marqués attendent V4-42, qui les ajoutera dans `faitsMagiques` ; leurs règles sont écrites et testées.
- **Mesures** sur Anteau (681 villes, 2 000 ans, cinq graines) : une à trois contrées fortes, cinq à sept nettes, une quarantaine faibles, donc plus de neuf sur dix sans magie. Un calcul prend 0,5 ms ; la simulation annuelle n'en fait aucun.

**L'apprendre en jeu** (`src/core/nature/terreMarquee.ts`). Rien ne dit d'office qu'une terre est marquée :

- **un signe vu** : une heure de cueillette montre celui d'une terre forte, ou d'une terre nette avec 15 en Survie ; une traque de quatre heures montre les deux. Un signe par teinte, sans la nommer ;
- **un test d'Arcanes** (« je sonde la magie de ces terres ») : DD 10, 15 ou 20 pour une marque forte, nette ou faible. Il donne le niveau, la teinte et l'origine. Un test par contrée et par jour. Sous 20, une terre sans magie répond comme un échec ;
- **quelqu'un du pays** (« je demande si ces bois sont maudits ») : tout le monde connaît les signes d'une terre nette ou forte ; une personne du métier (prêtre, druide, mage, érudit) nomme l'empreinte, même faible.

La page du lieu le garde en tête de ses « Trouvailles », avec sa date et qui l'a dit : un souvenir, pas l'empreinte du jour. Une simple rumeur n'efface pas une lecture complète.

**Les plantes altérées.** Dans une contrée marquée, une cueillette a une petite chance, selon le niveau, de trouver un pied altéré de l'espèce tirée. Sa propriété se décide en deux temps, à graine fixe (monde, espèce) :

1. **Le cas courant : ce que la plante fait déjà, en mieux.** Comestible : elle nourrit plus. Médicinale : le remède est d'un cran plus fort. Toxique : le poison d'un cran plus fort. Bois : plus dur. Fibre : plus solide. Teinture : une couleur qui ne passe pas.
2. **Le cas rare : une propriété tirée** dans une table fermée (`docs/nature/flore.md`, « Les propriétés altérées »), pondérée par la teinte de l'empreinte.

- **Fixe par monde et par espèce** : dans un monde donné, l'ortie altérée a toujours la même propriété. Le personnage l'apprend une fois, le wiki la garde ; un autre monde en tire une autre.
- **Rare et lente** : au plus une trouvaille sur dix dans une terre à forte empreinte ; un pied altéré met des années à revenir (pression propre), pour qu'un remède puissant ne se cueille pas à volonté.
- **En ville**, un geste net (« je cueille des baies ») répond qu'il faut sortir, sans prendre de temps ; une phrase qui nomme la nature (« dans la campagne ») suffit à sortir. En mer, rien. L'eau garde la règle du terrain (V4-76).
- **Reconnaître** (V4-77) : Intelligence (Nature), DD 10, 15 ou 20 pour une plante commune, peu commune ou rare ; DD 10 avec le matériel d'herboriste (SRD). D'office pour une bête, une espèce déjà connue, et une plante commune du pays d'origine du personnage. Sinon la plante reste « inconnue », avec ses signes ; manquée de cinq ou plus, elle est prise pour son sosie, sans que rien le dise. La goûter, l'étudier (une réponse par jour) ou la montrer à une personne du métier donne son nom.
- **S'en servir** (V4-77) : manger (nourriture ; une plante toxique est le poison d'ingestion « sang d'assassin » du SRD, avec l'Avantage pour une simple bouchée), vendre (prix des herbes en gros, multiplié par la rareté, au cours de la ville), et fabriquer avec les règles existantes : les simples paient les matières du matériel d'herboriste, les toxiques celles du matériel d'empoisonneur. Aucun de ces chiffres ne vit dans le catalogue.
- **À la table et à l'étal** (V4-80) : une auberge sert et un marché vend ce que le pays donne cette semaine. La réserve « rare » monte le prix, « rien » retire l'offre ; l'économie (`specs/economie-des-denrees.md` §4) garde le plus fort des deux facteurs, sans les multiplier.
- **La traque du gros gibier** réutilise le moteur : Survie pour trouver la piste, Discrétion pour approcher, puis une attaque qui ouvre un combat contre la fiche du SRD (ADR 0121). La carcasse donne des kilos de viande et une peau. Détail (V4-78) : quatre heures par tentative ; manquée, une proie détale, un prédateur ou un gibier qui charge fait face ; une heure pour dépecer 50 kg au plus, selon la place du sac ; la viande et le poisson se gâtent après trois jours ; la peau vaut la moitié du prix des fourrures en gros, à son poids.
- **Le wiki de la partie** : la page d'une plante ou d'une bête naît à la découverte, avec ce que le personnage en sait ; la page d'un lieu liste ce qu'il y a déjà trouvé.

## 6. Dans l'histoire du monde

*Règles de construction de V4-79 (27 décembre 2026), écrites d'après les choix de l'auteur du 9 décembre ; à relire par Fable.* Code : `src/core/worldgen/history/sim/nature.ts`, dans les règles communes de `specs/histoire-du-monde.md` §12.

**Le modèle.** Une couche annuelle, après la population. Deux indices par ville, le **gibier** et les **prédateurs** du pays ; 1 veut dire : ce que ce pays porte une année ordinaire, avec les gens que la carte y met. La couche **réagit** aux autres et n'ajoute aucun dé (§12.6). Elle ne leur rend rien : ni les récoltes ni les populations ne lisent le gibier, donc l'histoire et la convergence vers le présent sont les mêmes avec ou sans elle (un test le vérifie).

| Ce qui arrive | Effet |
|---|---|
| le temps passe | le gibier revient de 12 % de l'écart par an vers ce que le pays porte |
| la ville se vide, ou déborde | le pays porte jusqu'à 35 % de plus, ou 30 % de moins |
| guerre de son État, épidémie dans la ville | les campagnes se vident : le pays porte 20 points de plus, pour le gibier et pour les loups |
| mauvaise année (récolte sous 0,85) | les bêtes perdent 40 % de ce qui manque à ce seuil |
| famine | on chasse à proportion du manque, 60 % du gibier au plus |
| les prédateurs | ils suivent le gibier de 10 % de l'écart par an, donc avec des années de retard |

**Les événements**, un par région :

- **Gibier décimé** : une ville passe sous 0,5. Il s'écrit à sa fin (tout le pays est revenu à 0,7), avec sa cause : la famine, ou ce qui a perdu les récoltes (sécheresse, froid, éruption, sauterelles), et l'événement d'où elle vient.
- **Hiver des loups** : gibier décimé, prédateurs encore au-dessus de 0,9, et une année froide. Sa cause garde les deux chiffres et le gibier décimé qu'il suit. La battue ramène les loups à 60 % ; il n'y en a qu'un tant que le gibier n'est pas revenu.

**Dans le jeu.** Le résumé garde les villes qui s'écartent de l'ordinaire (`present.nature`, en dixièmes). La réserve de la contrée (§4) les lit : le gros gibier et les prédateurs en plein, le petit gibier à moitié. Chasse, traque et rencontres de la route suivent donc l'histoire. À l'arrivée dans une ville (V3.2-201), l'année du gibier se joue à l'automne, et le résumé la retient. Un monde plus ancien n'a rien : ses contrées sont à l'ordinaire, jusqu'à ce qu'une année y passe.

**Mesures** (Anteau, 681 villes, 27 décembre) : 145 ms à 2 000 ans pour un budget de 150 ms. Un pays connaît un gibier décimé tous les 120 ans environ, un hiver des loups tous les 600 ans (tous les 400 ans sur les trois premiers siècles). La frise garde une cinquantaine d'hivers des loups à 300 ans, une vingtaine à 2 000 ans.

**Plus tard.** La forêt mise en défens par un État est une réponse à une crise (V4-36) ; le braconnage la suit (V4-47). Le bois coupé et la terre usée relèvent de V4-40.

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
