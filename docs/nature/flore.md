# La flore, biome par biome

**Statut :** liste rédigée par Fable le 9 décembre 2026 (V4-72), relue et validée par l'auteur le même jour. Retouche V4-74 : six plantes ont des périodes de plus (églantier, cochléaire, harmal, grande ciguë, lédon, ciguë aquatique) pour que chaque biome ait de quoi manger, se soigner et s'empoisonner à chaque saison. Format : `specs/faune-et-flore.md` §3.3. Ce document est la source de `data/nature/flore.json` (V4-74).

- **209 plantes sauvages** (200 à l'origine, trois champignons ajoutés le 27 décembre 2026 par V4-76, là où une réserve n'avait aucune espèce, puis six plantes le 28 décembre par V4-217 : `docs/economie/substances.md` §1.2) et **45 plantes cultivées** (huit de plus par V4-217), toutes des espèces réelles. Chaque identifiant Wikidata a été vérifié le 9 décembre 2026 par le nom latin (propriété « nom scientifique du taxon »).
- Les noms sont les noms réels : en jeu, chaque monde tire son propre nom, et la page garde le rappel « Dans notre monde : … » (spec §3.7).
- Les signes et les usages sont écrits pour le jeu, dans nos mots. Un usage ne porte aucun chiffre : les effets viennent des règles (V4-77).
- Une plante est rangée sous son premier biome ; la colonne « Aussi dans » dit les autres. « Climat » restreint une plante aux contrées chaudes, tempérées ou froides quand le biome ne suffit pas (un marais peut être tropical ou glacé).
- La magie n'ajoute pas d'espèces : chaque plante peut avoir une variante altérée (dernière section).
- **À vérifier par l'auteur en priorité** : les sosies toxiques, les raretés, et ce qui lui semble manquer pour un biome.

## Vue d'ensemble

| Biome | Clé | Plantes sauvages (partagées comprises) |
|---|---|---|
| Côtes et mer | `marine` | 15 |
| Désert chaud | `hot_desert` | 20 |
| Désert froid | `cold_desert` | 16 |
| Savane | `savanna` | 24 |
| Prairie | `grassland` | 31 |
| Forêt tropicale à saison sèche | `tropical_seasonal_forest` | 26 |
| Forêt tempérée de feuillus | `temperate_deciduous_forest` | 42 |
| Forêt tropicale humide | `tropical_rainforest` | 30 |
| Forêt humide tempérée | `temperate_rainforest` | 21 |
| Taïga | `taiga` | 36 |
| Toundra | `tundra` | 23 |
| Glacier | `glacier` | 4 |
| Marais et zones humides | `wetland` | 30 |

`glacier` est presque nu, c'est voulu : on n'y trouve rien à manger. `marine` ne compte que les côtes ; le poisson et les coquillages sont dans la faune (V4-73).

Sosies : mancenillier ↔ goyavier ; coloquinte ↔ pastèque sauvage ; grande ciguë ↔ carotte sauvage ; rosé des prés ↔ agaric jaunissant ; colchique ↔ ail des ours ; cèpe ↔ bolet de satan ; ail des ours ↔ muguet ; belladone ↔ myrtille ; digitale ↔ consoude ; morille ↔ gyromitre ; camas ↔ zigadène vénéneux ; amanite vireuse ↔ rosé des prés ; angélique ↔ ciguë aquatique ; acore ↔ iris des marais.

## Côtes et mer (`marine`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Laminaire | *Laminaria digitata* | Q1093337 | racines et pousses |  | tempéré, froid | côte | toute l'année | commune | fronde | comestible | longues lanières brunes et lisses, accrochées aux rochers à marée basse |  |
| Dulse | *Palmaria palmata* | Q864648 | racines et pousses |  | tempéré, froid | côte | toute l'année | commune | fronde | comestible | lames rouge sombre, translucides, souples comme du cuir fin |  |
| Laitue de mer | *Ulva lactuca* | Q852879 | racines et pousses |  |  | côte | printemps, été, automne | commune | fronde | comestible | feuilles vert vif, fines comme du papier mouillé |  |
| Goémon noir | *Ascophyllum nodosum* | Q1415896 | herbes |  | tempéré, froid | côte | toute l'année | commune | fronde | fourrage | cordons brun olive garnis de flotteurs gros comme des pois |  |
| Salicorne | *Salicornia europaea* | Q27943 | racines et pousses | marais et zones humides | tempéré | côte | été | commune | tige | comestible | petites tiges charnues et articulées, sans feuilles, au goût salé |  |
| Criste marine | *Crithmum maritimum* | Q1136311 | herbes |  | tempéré | côte | printemps, été | peu commune | feuille | comestible, aromatique | feuilles charnues en lanières, ombelles jaune-vert, sur les falaises |  |
| Chou marin | *Crambe maritima* | Q165299 | racines et pousses |  | tempéré | côte | printemps | peu commune | pousse | comestible | grandes feuilles bleutées et ondulées, à même les galets |  |
| Obione | *Halimione portulacoides* | Q888227 | racines et pousses |  | tempéré | côte | toute l'année | commune | feuille | comestible | petit buisson gris argenté des vases salées |  |
| Oyat | *Ammophila arenaria* | Q161568 | bois et fibres |  | tempéré | côte | toute l'année | commune | tige | fibre | touffes de longues herbes raides qui tiennent les dunes |  |
| Euphorbe des dunes | *Euphorbia paralias* | Q1250055 | herbes |  | tempéré | côte | printemps, été | peu commune | sève | toxique | tiges dressées serrées de petites feuilles, sève blanche qui brûle la peau |  |
| Cocotier | *Cocos nucifera* | Q13187 | fruits | forêt tropicale humide, forêt tropicale à saison sèche | chaud | côte | toute l'année | commune | noix | comestible, fibre, bois | grand palmier penché vers la mer, grosses noix vertes ou brunes |  |
| Palétuvier rouge | *Rhizophora mangle* | Q853914 | bois et fibres | marais et zones humides | chaud | côte | toute l'année | commune | bois, écorce | bois, teinture | racines en échasses plantées dans la vase, feuilles épaisses |  |
| Mancenillier | *Hippomane mancinella* | Q636480 | fruits | forêt tropicale humide | chaud | côte | toute l'année | rare | fruit | toxique | petites pommes vertes à l'odeur douce, sève laiteuse ; même la pluie sous l'arbre brûle | goyavier |
| Cochléaire | *Cochlearia officinalis* | Q160191 | racines et pousses | toundra | froid | côte | printemps, été | peu commune | feuille | comestible, médicinale | rosette de feuilles en cuillère, petites fleurs blanches, goût piquant |  |

On y trouve aussi : argousier.

## Désert chaud (`hot_desert`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dattier | *Phoenix dactylifera* | Q25292 | fruits |  |  | eau douce | automne | peu commune | fruit | comestible, fibre, bois | haut palmier des oasis, lourdes grappes de fruits bruns et sucrés |  |
| Figuier de Barbarie | *Opuntia ficus-indica* | Q144412 | fruits | savane |  |  | été | commune | fruit, raquette | comestible, fourrage | raquettes plates hérissées d'épines, fruits ovales rouges ou jaunes |  |
| Acacia parasol | *Vachellia tortilis* | Q14933877 | bois et fibres | savane |  |  | toute l'année | commune | bois, gousse | bois, fourrage | arbre à cime plate, longues épines blanches, gousses en spirale |  |
| Aloès | *Aloe vera* | Q80079 | herbes |  |  |  | toute l'année | peu commune | feuille | médicinale | rosette de feuilles charnues bordées de dents, gel clair à l'intérieur |  |
| Coloquinte | *Citrullus colocynthis* | Q913609 | fruits |  |  |  | été, automne | commune | fruit | toxique, médicinale | petites courges rayées sur des tiges rampantes, chair d'une amertume violente | pastèque sauvage |
| Pastèque sauvage | *Citrullus lanatus* | Q17507129 | fruits | savane |  |  | été | peu commune | fruit | comestible | courge ronde et rayée sur des tiges rampantes, chair pâle gorgée d'eau |  |
| Jujubier du désert | *Ziziphus lotus* | Q405596 | fruits |  |  |  | automne | peu commune | fruit | comestible | buisson épineux aux rameaux en zigzag, petits fruits bruns farineux |  |
| Tamaris | *Tamarix aphylla* | Q2889746 | bois et fibres | désert froid |  | eau douce | toute l'année | commune | bois, écorce | bois, teinture | arbre aux rameaux grêles gris-vert, comme sans feuilles, croûte de sel sur l'écorce |  |
| Arbre à myrrhe | *Commiphora myrrha* | Q164609 | herbes |  |  |  | saison sèche | rare | résine | médicinale, aromatique | petit arbre épineux à l'écorce qui pèle, larmes de résine rousse et amère |  |
| Arbre à encens | *Boswellia sacra* | Q133964 | herbes |  |  | collines | saison sèche | rare | résine | aromatique, médicinale | arbre trapu à l'écorce de papier, gouttes de résine pâle et parfumée |  |
| Séné | *Senna alexandrina* | Q132675 | herbes | savane |  |  | toute l'année | peu commune | feuille, gousse | médicinale | arbrisseau à fleurs jaunes et gousses plates ; purge violemment |  |
| Pomme de Sodome | *Calotropis procera* | Q948690 | herbes | savane |  |  | toute l'année | commune | sève, fibre | toxique, fibre | grandes feuilles grises et cireuses, fruits gonflés et creux, sève laiteuse |  |
| Jusquiame du désert | *Hyoscyamus muticus* | Q254080 | herbes |  |  |  | printemps | peu commune | feuille | toxique, médicinale, drogue | plante velue et poisseuse, fleurs pâles veinées de violet, odeur lourde |  |
| Rose de Jéricho | *Anastatica hierochuntica* | Q1281021 | herbes |  |  |  | toute l'année | rare | plante entière | médicinale | boule sèche et grise roulée par le vent, qui se rouvre et verdit dans l'eau |  |
| Alfa | *Macrochloa tenacissima* | Q831011 | bois et fibres | désert froid |  |  | toute l'année | commune | tige | fibre | grosses touffes d'herbe dure aux feuilles enroulées comme des joncs |  |
| Truffe du désert | *Terfezia arenaria* | Q10693324 | champignons |  |  |  | printemps | rare | chair | comestible | boule beige à fleur de sable, qui fend le sol après les pluies |  |
| Peyotl | *Lophophora williamsii* | Q271937 | herbes |  |  |  | toute l'année | rare | bouton | drogue | petit cactus rond et sans épines, vert bleuté, au ras du sol, une fleur rose au milieu |  |

On y trouve aussi : harmal, peuplier du désert, jujubier.

## Désert froid (`cold_desert`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Saxaoul | *Haloxylon ammodendron* | Q3851831 | bois et fibres |  |  |  | toute l'année | commune | bois | bois | arbre tordu sans vraies feuilles, bois lourd et cassant qui brûle longtemps |  |
| Armoise des steppes | *Artemisia frigida* | Q606606 | herbes | prairie |  |  | été | commune | feuille | aromatique, médicinale | coussins gris argenté au parfum amer et camphré |  |
| Éphédra | *Ephedra sinica* | Q2602813 | herbes |  |  |  | toute l'année | peu commune | tige | médicinale, drogue | buisson de tiges vertes sans feuilles, en balai ; chasse la fatigue |  |
| Rhubarbe sauvage | *Rheum palmatum* | Q1109580 | racines et pousses |  |  | collines | printemps | peu commune | pétiole, racine | comestible, médicinale | énormes feuilles découpées sur des tiges rouges ; la tige se mange, la feuille rend malade |  |
| Argousier | *Hippophae rhamnoides* | Q165378 | fruits | côtes et mer | tempéré, froid | eau douce | automne | commune | baie | comestible, médicinale | buisson épineux argenté, baies orange serrées contre les rameaux, très acides |  |
| Lyciet | *Lycium barbarum* | Q196332 | fruits |  |  |  | été, automne | peu commune | baie | comestible, médicinale | arbuste aux rameaux retombants, petites baies rouges allongées |  |
| Réglisse | *Glycyrrhiza glabra* | Q257106 | racines et pousses | prairie |  | eau douce | automne | peu commune | racine | médicinale, aromatique | plante à feuilles poisseuses, longues racines jaunes et sucrées |  |
| Ail des steppes | *Allium mongolicum* | Q15224974 | racines et pousses |  |  |  | été | commune | bulbe, feuille | comestible | touffes de fines feuilles rondes, boules de fleurs roses, forte odeur d'ail |  |
| Caragana | *Caragana arborescens* | Q162124 | bois et fibres | taïga |  |  | été | commune | gousse, bois | comestible, fourrage | arbuste à fleurs jaunes de pois, petites gousses qui claquent en séchant |  |
| Harmal | *Peganum harmala* | Q94857 | herbes | désert chaud |  |  | printemps, été, automne | commune | graine | toxique, teinture, médicinale | touffe de feuilles en lanières, fleurs blanches, capsules de graines noires ; teint en rouge |  |
| Peuplier du désert | *Populus euphratica* | Q1374188 | bois et fibres | désert chaud |  | eau douce | toute l'année | peu commune | bois | bois | peuplier des lits de rivière à feuilles toutes différentes sur le même arbre |  |
| Stipe plumeuse | *Stipa pennata* | Q160008 | bois et fibres | prairie |  |  | été | commune | tige | fourrage | herbe aux longues plumes argentées qui ondulent au vent |  |
| Jusquiame noire | *Hyoscyamus niger* | Q161058 | herbes | prairie |  |  | été | peu commune | feuille, graine | toxique, médicinale, drogue | plante velue et malodorante, fleurs jaune sale veinées de violet |  |
| Cistanche | *Cistanche deserticola* | Q5122273 | racines et pousses |  |  |  | printemps | rare | tige | médicinale | épi charnu jaunâtre sans feuilles, sorti du sable au pied des saxaouls |  |

On y trouve aussi : tamaris, alfa.

## Savane (`savanna`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Baobab | *Adansonia digitata* | Q158742 | fruits |  |  |  | saison sèche | peu commune | fruit, feuille, écorce | comestible, fibre, médicinale | tronc énorme et lisse, branches comme des racines, gros fruits veloutés à pulpe farineuse |  |
| Karité | *Vitellaria paradoxa* | Q1348567 | fruits |  |  |  | saison des pluies | commune | noix | comestible, médicinale | arbre à l'écorce en écailles de crocodile, fruits verts dont l'amande donne un beurre |  |
| Tamarinier | *Tamarindus indica* | Q80235 | fruits | forêt tropicale à saison sèche |  |  | saison sèche | commune | gousse | comestible, médicinale | grand arbre au feuillage fin, gousses brunes à pulpe collante et acide |  |
| Acacia gommier | *Senegalia senegal* | Q23055621 | bois et fibres |  |  |  | saison sèche | commune | gomme | comestible, médicinale | petit arbre épineux, boules de gomme ambrée sur l'écorce blessée |  |
| Marula | *Sclerocarya birrea* | Q675778 | fruits |  |  |  | saison des pluies | peu commune | fruit | comestible | arbre à l'écorce marbrée, fruits jaunes de la taille d'une prune qui fermentent au sol |  |
| Néré | *Parkia biglobosa* | Q1975323 | fruits |  |  |  | saison sèche | commune | gousse | comestible | pompons rouges pendus au bout de longues tiges, gousses à poudre jaune sucrée |  |
| Rônier | *Borassus aethiopum* | Q257531 | bois et fibres |  |  |  | toute l'année | peu commune | fruit, bois, sève | comestible, bois | palmier au tronc renflé, feuilles en éventail, gros fruits orange |  |
| Herbe à éléphant | *Cenchrus purpureus* | Q41531378 | bois et fibres |  |  |  | saison des pluies | commune | tige | fourrage, fibre | herbe en cannes plus hautes qu'une personne, aux bords coupants |  |
| Kinkéliba | *Combretum micranthum* | Q1245859 | herbes |  |  |  | saison des pluies | commune | feuille | médicinale | arbuste aux feuilles qui rougissent en séchant ; tisane contre les fièvres |  |
| Oseille de Guinée | *Hibiscus sabdariffa* | Q319390 | herbes |  |  |  | saison sèche | commune | calice | comestible, teinture | tiges rouges, calices charnus rouge sombre au goût acide |  |
| Margousier | *Azadirachta indica* | Q170461 | herbes | forêt tropicale à saison sèche |  |  | toute l'année | commune | feuille, graine | médicinale | arbre aux feuilles dentées très amères ; chasse la vermine |  |
| Strophanthus | *Strophanthus hispidus* | Q1021168 | herbes | forêt tropicale à saison sèche |  |  | toute l'année | rare | graine | toxique | liane à fleurs dont les pétales finissent en longs fils ; ses graines empoisonnent les flèches |  |
| Euphorbe candélabre | *Euphorbia candelabrum* | Q2427966 | bois et fibres |  |  | collines | toute l'année | peu commune | sève | toxique | arbre en chandelier aux branches épaisses et cannelées, sève blanche qui aveugle |  |
| Indigotier | *Indigofera tinctoria* | Q165213 | herbes | forêt tropicale à saison sèche |  |  | saison des pluies | peu commune | feuille | teinture | arbrisseau à petites feuilles et fleurs roses ; ses feuilles fermentées teignent en bleu |  |
| Jujubier | *Ziziphus mauritiana* | Q327859 | fruits | désert chaud |  |  | saison sèche | commune | fruit | comestible | arbre épineux, petits fruits ronds jaunes puis bruns, à goût de pomme |  |
| Fromager | *Ceiba pentandra* | Q138617 | bois et fibres | forêt tropicale humide |  |  | saison sèche | peu commune | fibre, bois | fibre, bois | arbre géant aux contreforts en lames, capsules pleines d'un duvet soyeux |  |
| Champignon des termitières | *Termitomyces titanicus* | Q7702895 | champignons | forêt tropicale à saison sèche |  |  | saison des pluies | peu commune | chapeau | comestible | chapeau immense, large comme un bouclier, sorti d'une termitière |  |

On y trouve aussi : figuier de barbarie, acacia parasol, pastèque sauvage, séné, pomme de sodome, datura, moringa.

## Prairie (`grassland`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Ortie | *Urtica dioica* | Q155909 | racines et pousses | forêt tempérée de feuillus, marais et zones humides, forêt humide tempérée |  |  | printemps, été | commune | feuille, tige | comestible, fibre, médicinale | feuilles dentées couvertes de poils qui brûlent la peau |  |
| Pissenlit | *Taraxacum officinale* | Q131219 | racines et pousses | forêt tempérée de feuillus |  |  | printemps, été, automne | commune | feuille, racine | comestible, médicinale | rosette de feuilles dentées, fleur jaune puis boule de graines plumeuses |  |
| Oseille | *Rumex acetosa* | Q26297 | racines et pousses |  |  |  | printemps, été | commune | feuille | comestible | feuilles en fer de flèche au goût acide, épis rougeâtres |  |
| Achillée millefeuille | *Achillea millefolium* | Q25408 | herbes | forêt tempérée de feuillus, taïga |  |  | été | commune | feuille, fleur | médicinale | feuilles découpées comme des plumes, plateaux de petites fleurs blanches ; arrête le sang |  |
| Grande ciguë | *Conium maculatum* | Q218041 | herbes | marais et zones humides |  |  | été, automne, hiver | peu commune | plante entière | toxique | haute tige tachée de pourpre, ombelles blanches, odeur d'urine de souris | carotte sauvage |
| Carotte sauvage | *Daucus carota* | Q30056 | racines et pousses |  |  |  | été, automne | commune | racine | comestible | ombelle blanche avec une fleur sombre au centre, racine pâle qui sent la carotte |  |
| Plantain | *Plantago major* | Q157154 | herbes | forêt tempérée de feuillus |  |  | printemps, été, automne | commune | feuille | médicinale, comestible | rosette de feuilles ovales à nervures en cordes, épi vert dressé ; calme les piqûres |  |
| Millepertuis | *Hypericum perforatum* | Q158289 | herbes | forêt tempérée de feuillus |  |  | été | commune | fleur | médicinale, teinture | fleurs jaunes qui tachent les doigts de rouge, feuilles comme percées de trous |  |
| Camomille | *Matricaria chamomilla* | Q28437 | herbes |  |  |  | été | commune | fleur | médicinale, aromatique | petites marguerites au cœur jaune bombé, odeur de pomme |  |
| Rosé des prés | *Agaricus campestris* | Q234529 | champignons |  |  |  | été, automne | commune | chapeau | comestible | chapeau blanc, lames roses puis brunes, dans l'herbe rase | agaric jaunissant |
| Agaric jaunissant | *Agaricus xanthodermus* | Q1349044 | champignons | forêt tempérée de feuillus |  |  | été, automne | peu commune | chapeau | toxique | chapeau blanc qui jaunit vif au frottement, odeur d'encre |  |
| Mousseron | *Marasmius oreades* | Q752492 | champignons |  |  |  | printemps, été, automne | commune | chapeau | comestible | petits chapeaux fauves en cercles dans l'herbe, pied coriace |  |
| Églantier | *Rosa canina* | Q146066 | fruits | forêt tempérée de feuillus |  |  | automne, hiver | commune | fruit | comestible, médicinale | rosier sauvage épineux, fruits rouges allongés pleins de poils qui grattent |  |
| Prunellier | *Prunus spinosa* | Q129018 | fruits | forêt tempérée de feuillus |  |  | automne | commune | fruit | comestible | buisson noir très épineux, petites prunes bleues âpres avant les gelées |  |
| Colchique | *Colchicum autumnale* | Q152553 | herbes |  |  |  | printemps, automne | peu commune | bulbe, feuille | toxique | fleurs mauves sans feuilles à l'automne ; au printemps, des feuilles larges et luisantes | ail des ours |
| Bouillon-blanc | *Verbascum thapsus* | Q160095 | herbes |  |  |  | été | commune | fleur, feuille | médicinale | grandes feuilles laineuses, haute chandelle de fleurs jaunes ; calme la toux |  |
| Pastel des teinturiers | *Isatis tinctoria* | Q212547 | herbes |  |  |  | été | peu commune | feuille | teinture | feuilles bleutées, nuages de petites fleurs jaunes ; donne un bleu |  |
| Garance | *Rubia tinctorum* | Q163641 | racines et pousses |  |  |  | automne | peu commune | racine | teinture | tiges accrocheuses à feuilles en étoile, racines rouges ; donne un rouge |  |
| Psilocybe | *Psilocybe semilanceata* | Q503359 | champignons | forêt humide tempérée |  |  | automne | peu commune | chapeau | drogue | petit chapeau pointu couleur de miel, luisant, sur un pied fin dans l'herbe humide |  |
| Absinthe | *Artemisia absinthium* | Q25686 | herbes | forêt tempérée de feuillus |  |  | été | commune | feuille, fleur | médicinale, aromatique | touffe gris argent, feuilles soyeuses très découpées, odeur forte et goût très amer |  |

On y trouve aussi : armoise des steppes, réglisse, stipe plumeuse, jusquiame noire, ronce, sureau noir, aubépine, camas, zigadène vénéneux, genévrier, reine-des-prés.

## Forêt tropicale à saison sèche (`tropical_seasonal_forest`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Datura | *Datura metel* | Q715019 | herbes | savane |  |  | saison des pluies | peu commune | graine, feuille | toxique, médicinale, drogue | grandes fleurs en trompette blanches ou violettes, fruit rond hérissé de piquants |  |
| Moringa | *Moringa oleifera* | Q234193 | racines et pousses | savane |  |  | toute l'année | commune | feuille, gousse | comestible, médicinale | arbre grêle au feuillage léger, longues gousses à trois côtés |  |
| Teck | *Tectona grandis* | Q156938 | bois et fibres |  |  |  | toute l'année | commune | bois | bois | grand arbre à feuilles immenses et rêches, bois huileux que l'eau n'abîme pas |  |
| Manguier | *Mangifera indica* | Q3919027 | fruits |  |  |  | saison sèche | commune | fruit | comestible | arbre au feuillage dense et sombre, gros fruits ovales à chair orange |  |
| Bambou | *Bambusa vulgaris* | Q3219428 | bois et fibres | forêt tropicale humide |  |  | saison des pluies | commune | pousse, chaume | comestible, bois, fibre | touffes de cannes creuses et lisses, hautes comme une maison |  |
| Curcuma | *Curcuma longa* | Q42562 | racines et pousses |  |  |  | saison sèche | peu commune | rhizome | aromatique, teinture, médicinale | larges feuilles en fourreau, rhizome à chair orange qui tache les doigts |  |
| Vomiquier | *Strychnos nux-vomica* | Q272945 | fruits |  |  |  | saison sèche | rare | graine | toxique | fruit rond et orange comme une petite orange, graines plates en boutons gris ; mortelles |  |
| Santal | *Santalum album* | Q210858 | bois et fibres |  |  |  | toute l'année | rare | bois | aromatique, bois | petit arbre discret dont le cœur du bois garde un parfum doux pendant des années |  |
| Jacquier | *Artocarpus heterophyllus* | Q45757 | fruits | forêt tropicale humide |  |  | saison des pluies | commune | fruit | comestible | fruits énormes et bosselés pendus à même le tronc |  |
| Gingembre | *Zingiber officinale* | Q35625 | racines et pousses | forêt tropicale humide |  |  | saison sèche | peu commune | rhizome | aromatique, médicinale | tiges en roseau, rhizome noueux et pâle à la saveur brûlante |  |
| Poivrier | *Piper nigrum* | Q43084 | fruits | forêt tropicale humide |  |  | saison sèche | peu commune | baie | aromatique | liane à feuilles en cœur, grappes pendantes de petits grains verts puis rouges |  |
| Cannelier | *Cinnamomum verum* | Q370239 | bois et fibres | forêt tropicale humide |  |  | saison des pluies | rare | écorce | aromatique | arbre aux feuilles luisantes à trois nervures, écorce intérieure parfumée |  |
| Aréquier | *Areca catechu* | Q156969 | fruits |  |  |  | toute l'année | peu commune | noix | médicinale, teinture, drogue | palmier très droit et mince, noix orange ; mâchée, elle rougit la bouche et tient éveillé |  |
| Sal | *Shorea robusta* | Q909828 | bois et fibres |  |  |  | toute l'année | commune | bois, résine | bois, aromatique | grand arbre en futaies serrées, bois très dur, résine qui brûle en fumée parfumée |  |

On y trouve aussi : cocotier, tamarinier, margousier, strophanthus, indigotier, champignon des termitières, igname sauvage, ébène, rotin, papayer, goyavier.

## Forêt tempérée de feuillus (`temperate_deciduous_forest`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chêne | *Quercus robur* | Q165145 | bois et fibres |  |  |  | automne | commune | gland, bois, écorce | bois, fourrage, teinture | grand arbre aux feuilles lobées, glands dans leur cupule |  |
| Hêtre | *Fagus sylvatica* | Q146149 | bois et fibres |  |  | collines | automne | commune | faîne, bois | comestible, bois | tronc gris et lisse, petites graines à trois angles dans une coque hérissée |  |
| Noisetier | *Corylus avellana* | Q124969 | fruits |  |  |  | automne | commune | noix | comestible, bois | arbuste à tiges droites et souples, noisettes dans une collerette verte |  |
| Ronce | *Rubus fruticosus* | Q13541716 | fruits | prairie |  |  | été, automne | commune | baie | comestible | fourré de tiges arquées et épineuses, mûres noires |  |
| Châtaignier | *Castanea sativa* | Q22699 | fruits |  |  | collines | automne | commune | noix | comestible, bois | longues feuilles dentées, bogues hérissées pleines de châtaignes |  |
| Cèpe | *Boletus edulis* | Q19740 | champignons | taïga, forêt humide tempérée |  |  | été, automne | peu commune | chapeau | comestible | gros chapeau brun de pain cuit, pied ventru, dessous en mousse claire | bolet de satan |
| Bolet de Satan | *Rubroboletus satanas* | Q26203731 | champignons |  |  |  | été, automne | rare | chapeau | toxique | chapeau blanchâtre, dessous rouge, pied rouge et renflé, chair qui bleuit |  |
| Girolle | *Cantharellus cibarius* | Q188749 | champignons | taïga, forêt humide tempérée |  |  | été, automne | commune | chapeau | comestible | trompette jaune d'œuf à plis épais, odeur d'abricot |  |
| Amanite phalloïde | *Amanita phalloides* | Q188643 | champignons |  |  |  | été, automne | peu commune | chapeau | toxique | chapeau verdâtre ou jaunâtre, lames blanches, anneau, pied sorti d'un sac ; mortelle |  |
| Amanite tue-mouches | *Amanita muscaria* | Q131227 | champignons | taïga |  |  | automne | commune | chapeau | toxique, drogue | chapeau rouge vif semé de flocons blancs |  |
| Ail des ours | *Allium ursinum* | Q130882 | racines et pousses |  |  |  | printemps | commune | feuille | comestible, médicinale | tapis de feuilles larges et tendres à forte odeur d'ail, étoiles blanches | muguet |
| Muguet | *Convallaria majalis* | Q101711 | herbes |  |  |  | printemps | commune | plante entière | toxique | deux feuilles larges, clochettes blanches parfumées, sans aucune odeur d'ail |  |
| Belladone | *Atropa bella-donna* | Q156091 | fruits |  |  |  | été, automne | peu commune | baie | toxique, médicinale, drogue | baies noires et luisantes, grosses comme une cerise, posées sur une étoile verte | myrtille |
| Sureau noir | *Sambucus nigra* | Q22701 | fruits | prairie |  |  | été, automne | commune | fleur, baie | comestible, médicinale, teinture | plateaux de fleurs crème en été, grappes de baies noires à l'automne |  |
| Tilleul | *Tilia cordata* | Q158746 | bois et fibres |  |  |  | été | commune | fleur, écorce | médicinale, fibre | feuilles en cœur, fleurs pâles très parfumées ; l'écorce donne des cordes |  |
| Aubépine | *Crataegus monogyna* | Q161511 | fruits | prairie |  |  | automne | commune | fruit, fleur | comestible, médicinale | buisson épineux, petits fruits rouges farineux à un noyau |  |
| Fraise des bois | *Fragaria vesca* | Q146684 | fruits | taïga |  |  | été | commune | fruit | comestible | petites fraises rouges sous des feuilles à trois folioles |  |
| Digitale | *Digitalis purpurea* | Q157555 | herbes | forêt humide tempérée |  |  | été | peu commune | feuille | toxique, médicinale | haute hampe de cloches pourpres tachetées, feuilles molles et velues | consoude |
| Consoude | *Symphytum officinale* | Q157561 | herbes | marais et zones humides |  |  | printemps, été | commune | feuille, racine | médicinale | feuilles rêches et velues, clochettes mauves en crosse ; aide les os et les plaies |  |
| Valériane | *Valeriana officinalis* | Q157819 | herbes | marais et zones humides |  |  | été | peu commune | racine | médicinale | bouquets de petites fleurs rosées, racine à l'odeur forte ; fait dormir |  |
| Morille | *Morchella esculenta* | Q1129282 | champignons |  |  |  | printemps | rare | chapeau | comestible | chapeau en éponge couleur de miel, creux d'un bout à l'autre | gyromitre |
| Gyromitre | *Gyromitra esculenta* | Q900804 | champignons | taïga |  |  | printemps | peu commune | chapeau | toxique | chapeau brun plissé comme une cervelle, cloisonné à l'intérieur |  |
| If | *Taxus baccata* | Q179729 | bois et fibres | forêt humide tempérée |  |  | automne | peu commune | bois | toxique, bois | aiguilles plates vert sombre, petites coupes rouges autour d'une graine ; tout est poison sauf la coupe |  |
| Frêne | *Fraxinus excelsior* | Q156907 | bois et fibres |  |  |  | toute l'année | commune | bois | bois | bourgeons noirs, feuilles en plumes, bois souple et solide pour les manches |  |
| Aconit napel | *Aconitum napellus* | Q159218 | herbes | taïga |  | montagne | été | rare | racine | toxique | épi de fleurs bleu sombre en forme de casque, racine en navet |  |
| Gui | *Viscum album* | Q144940 | herbes |  |  |  | hiver | peu commune | baie, feuille | toxique, médicinale | boule toujours verte perchée dans un arbre nu, baies blanches et collantes |  |

On y trouve aussi : ortie, pissenlit, achillée millefeuille, plantain, millepertuis, agaric jaunissant, églantier, prunellier, bouleau, myrtille, framboisier, sorbier des oiseleurs, lactaire délicieux, amanite vireuse, saule blanc.

## Forêt tropicale humide (`tropical_rainforest`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Cacaoyer | *Theobroma cacao* | Q42385 | fruits |  |  |  | toute l'année | peu commune | fruit | comestible | petit arbre d'ombre, grosses cabosses côtelées jaunes ou rouges sur le tronc |  |
| Hévéa | *Hevea brasiliensis* | Q156538 | bois et fibres |  |  |  | toute l'année | peu commune | sève | fibre | tronc droit qui pleure un lait blanc ; séché, ce lait devient souple et étanche |  |
| Vanillier | *Vanilla planifolia* | Q7224923 | fruits |  |  |  | saison sèche | rare | gousse | aromatique | liane charnue accrochée aux troncs, longues gousses vertes sans odeur avant séchage |  |
| Igname sauvage | *Dioscorea bulbifera* | Q311239 | racines et pousses | forêt tropicale à saison sèche |  |  | saison sèche | commune | tubercule | comestible | liane à feuilles en cœur, tubercules aériens gros comme le poing ; crus, ils rendent malade |  |
| Liane à curare | *Chondrodendron tomentosum* | Q147010 | herbes |  |  |  | toute l'année | rare | écorce | toxique | grosse liane à grandes feuilles en cœur veloutées dessous ; son extrait paralyse |  |
| Quinquina | *Cinchona officinalis* | Q3091779 | bois et fibres |  |  | montagne | toute l'année | rare | écorce | médicinale | arbre des pentes brumeuses, écorce rousse très amère ; coupe les fièvres |  |
| Acajou | *Swietenia macrophylla* | Q12955947 | bois et fibres |  |  |  | toute l'année | peu commune | bois | bois | arbre géant à contreforts, bois rouge-brun au grain fin |  |
| Ébène | *Diospyros ebenum* | Q5279626 | bois et fibres | forêt tropicale à saison sèche |  |  | toute l'année | rare | bois | bois | arbre à l'écorce sombre, cœur du bois noir et si lourd qu'il coule |  |
| Rotin | *Calamus rotang* | Q416369 | bois et fibres | forêt tropicale à saison sèche |  |  | toute l'année | commune | tige | fibre | palmier-liane couvert de crochets, tiges souples longues de dizaines de pas |  |
| Papayer | *Carica papaya* | Q34887 | fruits | forêt tropicale à saison sèche |  |  | toute l'année | commune | fruit | comestible, médicinale | tronc sans branches coiffé de feuilles en main, gros fruits verts puis orange |  |
| Bananier sauvage | *Musa acuminata* | Q132970 | fruits |  |  |  | toute l'année | commune | fruit, feuille | comestible, fibre | faux tronc gorgé d'eau, feuilles immenses, régimes de petits fruits à graines dures |  |
| Arbre à pain | *Artocarpus altilis* | Q14677 | fruits |  |  | côte | saison des pluies | commune | fruit | comestible | grandes feuilles découpées, fruits ronds et verts à chair farineuse une fois cuite |  |
| Kolatier | *Cola nitida* | Q1185081 | fruits |  |  |  | saison des pluies | peu commune | noix | médicinale | cabosses en étoile, grosses noix roses ou blanches, amères ; coupent la faim et le sommeil |  |
| Rocouyer | *Bixa orellana* | Q147701 | fruits |  |  |  | saison sèche | peu commune | graine | teinture | capsules rouges hérissées, graines enrobées d'une pâte rouge orangé |  |
| Goyavier | *Psidium guajava* | Q166843 | fruits | forêt tropicale à saison sèche |  |  | saison des pluies | commune | fruit | comestible | petit arbre à l'écorce lisse qui pèle, fruits verts ou jaunes très parfumés |  |
| Palmier à huile | *Elaeis guineensis* | Q165403 | fruits |  |  |  | toute l'année | commune | fruit, sève | comestible | palmier trapu, lourds régimes de fruits rouge-noir, huile rouge |  |
| Noyer d'Amazonie | *Bertholletia excelsa* | Q81671 | fruits |  |  |  | saison des pluies | peu commune | noix | comestible | arbre immense, boules dures comme du bois pleines de noix à trois angles |  |
| Pleurote rose | *Pleurotus djamor* | Q799214 | champignons | forêt tropicale à saison sèche |  |  | saison des pluies | commune | chapeau | comestible | éventails roses superposés sur un tronc couché, lames serrées, qui pâlissent en vieillissant |  |
| Oreille des bois | *Auricularia cornea* | Q10422716 | champignons |  |  |  | toute l'année | commune | chapeau | comestible | oreilles brunes et élastiques collées aux branches mortes, veloutées au dos |  |
| Coca | *Erythroxylum coca* | Q158018 | herbes |  |  | collines, montagne | toute l'année | peu commune | feuille | drogue, médicinale | arbuste aux petites feuilles ovales marquées de deux lignes, baies rouges |  |
| Liane des esprits | *Banisteriopsis caapi* | Q133573 | herbes |  |  |  | toute l'année | rare | écorce | drogue | grosse liane tordue comme une corde, écorce brune qui se fend, fleurs rose pâle |  |

On y trouve aussi : cocotier, mancenillier, fromager, bambou, jacquier, gingembre, poivrier, cannelier, taro sauvage.

## Forêt humide tempérée (`temperate_rainforest`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Thuya géant | *Thuja plicata* | Q147417 | bois et fibres |  |  |  | toute l'année | commune | bois, écorce | bois, fibre | tronc énorme à écorce fibreuse, rameaux plats en écailles, bois qui ne pourrit pas |  |
| Séquoia | *Sequoia sempervirens* | Q150129 | bois et fibres |  |  | côte | toute l'année | peu commune | bois | bois | le plus haut des arbres, écorce rousse épaisse et molle |  |
| Épicéa de Sitka | *Picea sitchensis* | Q147426 | bois et fibres |  |  |  | toute l'année | commune | bois, résine | bois | grand conifère aux aiguilles piquantes, bois léger et résonnant |  |
| Fougère à l'autruche | *Matteuccia struthiopteris* | Q1130386 | racines et pousses | taïga, marais et zones humides |  |  | printemps | commune | crosse | comestible | jeunes frondes enroulées en crosse vert vif, à cueillir avant qu'elles se déroulent |  |
| Salal | *Gaultheria shallon* | Q941600 | fruits |  |  |  | été, automne | commune | baie | comestible | arbuste à feuilles coriaces, baies bleu-noir un peu velues |  |
| Ronce remarquable | *Rubus spectabilis* | Q158361 | fruits |  |  |  | été | commune | baie | comestible | fleurs rose vif, framboises orange à rouges |  |
| Myrtille rouge | *Vaccinium parvifolium* | Q3299248 | fruits |  |  |  | été | commune | baie | comestible | arbuste aux rameaux verts anguleux, petites baies rouge clair acidulées |  |
| Matsutake | *Tricholoma matsutake* | Q509308 | champignons | taïga |  |  | automne | rare | chapeau | comestible | champignon trapu, blanc sali de brun, à demi enfoui, odeur épicée |  |
| Érable à grandes feuilles | *Acer macrophyllum* | Q599523 | bois et fibres |  |  |  | printemps | commune | sève, bois | comestible, bois | feuilles larges comme deux mains, tronc couvert de mousses ; sève sucrée |  |
| Bois piquant | *Oplopanax horridus* | Q1618457 | herbes |  |  |  | toute l'année | peu commune | écorce | médicinale | tiges et feuilles géantes hérissées d'épines, baies rouges |  |
| Camas | *Camassia quamash* | Q4992158 | racines et pousses | prairie |  |  | printemps | peu commune | bulbe | comestible | épis d'étoiles bleues dans les prés humides, bulbe sucré une fois cuit | zigadène vénéneux |
| Zigadène vénéneux | *Toxicoscordion venenosum* | Q3849177 | racines et pousses | prairie |  |  | printemps | peu commune | bulbe | toxique | épis d'étoiles crème, feuilles en herbe, bulbe pareil à celui du camas |  |
| Usnée barbue | *Usnea barbata* | Q3552691 | herbes | taïga |  |  | toute l'année | commune | plante entière | médicinale | longues barbes gris-vert pendues aux branches ; sur une plaie, elle freine l'infection |  |
| Cascara | *Frangula purshiana* | Q15540797 | bois et fibres |  |  |  | toute l'année | peu commune | écorce | médicinale | petit arbre à feuilles nervurées, écorce amère qui purge |  |
| Rhododendron | *Rhododendron ponticum* | Q557928 | bois |  |  | montagne | printemps, été | peu commune | fleur | toxique | grand buisson aux feuilles épaisses et luisantes, bouquets de fleurs mauves |  |

On y trouve aussi : ortie, cèpe, girolle, digitale, if.

## Taïga (`taiga`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Épicéa | *Picea abies* | Q145992 | bois et fibres |  |  |  | toute l'année | commune | bois, résine, pousse | bois, médicinale | conifère en pointe aux branches tombantes, longs cônes pendants |  |
| Bouleau | *Betula pendula* | Q156895 | bois et fibres | forêt tempérée de feuillus |  |  | printemps | commune | sève, écorce, bois | comestible, bois, fibre | tronc blanc qui pèle en feuilles de papier, sève claire au printemps |  |
| Pin sylvestre | *Pinus sylvestris* | Q133128 | bois et fibres |  |  |  | toute l'année | commune | bois, résine | bois | haut tronc orangé vers la cime, aiguilles par deux |  |
| Pin de Sibérie | *Pinus sibirica* | Q774829 | fruits |  |  |  | automne | peu commune | graine | comestible | pin aux aiguilles par cinq, gros cônes pleins de pignons |  |
| Myrtille | *Vaccinium myrtillus* | Q5413585 | fruits | forêt tempérée de feuillus |  |  | été | commune | baie | comestible, teinture | petit arbrisseau, baies bleu-noir à chair violette qui tache, coiffées d'un petit cercle |  |
| Airelle rouge | *Vaccinium vitis-idaea* | Q93235 | fruits | toundra |  |  | automne | commune | baie | comestible | tapis de petites feuilles luisantes, grappes de baies rouges qui se gardent tout l'hiver |  |
| Chaga | *Inonotus obliquus* | Q1956937 | champignons |  |  |  | toute l'année | rare | chair | médicinale | masse noire et craquelée comme du charbon sur un tronc de bouleau |  |
| Lédon des marais | *Rhododendron tomentosum* | Q247714 | herbes | toundra, marais et zones humides |  |  | printemps, été, automne | commune | feuille | toxique, médicinale, aromatique | arbrisseau à feuilles étroites rousses dessous, odeur entêtante ; donne le vertige |  |
| Framboisier | *Rubus idaeus* | Q12252383 | fruits | forêt tempérée de feuillus |  |  | été | commune | baie | comestible | cannes peu épineuses, framboises rouges qui se détachent en dé à coudre |  |
| Sorbier des oiseleurs | *Sorbus aucuparia* | Q146198 | fruits | forêt tempérée de feuillus |  |  | automne | commune | baie | comestible | feuilles en plumes, lourdes grappes de baies rouge orangé, âpres crues |  |
| Genévrier | *Juniperus communis* | Q26325 | fruits | toundra, prairie |  | collines | automne | commune | baie | aromatique, médicinale | buisson d'aiguilles piquantes, baies bleu-noir au parfum de résine |  |
| Lichen d'Islande | *Cetraria islandica* | Q582664 | herbes | toundra |  |  | toute l'année | commune | plante entière | comestible, médicinale | lanières brunes et frisées à même le sol, amères tant qu'on ne les a pas trempées |  |
| Épilobe | *Chamaenerion angustifolium* | Q160104 | racines et pousses | toundra |  |  | été | commune | pousse, feuille | comestible | hautes hampes de fleurs rose vif sur les brûlis et les clairières |  |
| Lactaire délicieux | *Lactarius deliciosus* | Q62138 | champignons | forêt tempérée de feuillus |  |  | automne | commune | chapeau | comestible | chapeau orange à cercles, lait orange carotte à la cassure |  |
| Amanite vireuse | *Amanita virosa* | Q472817 | champignons | forêt tempérée de feuillus |  |  | été, automne | rare | chapeau | toxique | champignon tout blanc, chapeau en cloche, pied pelucheux sorti d'un sac ; mortel | rosé des prés |
| Aconit tue-loup | *Aconitum lycoctonum* | Q158040 | herbes |  |  |  | été | peu commune | racine | toxique | épis de fleurs jaune pâle en casque allongé |  |
| Rhodiole | *Rhodiola rosea* | Q161665 | racines et pousses | toundra |  | montagne | été | rare | racine | médicinale | touffe charnue à fleurs jaunes sur les rochers, racine qui sent la rose ; redonne des forces |  |
| Bolet rude | *Leccinum scabrum* | Q628977 | champignons | toundra, marais et zones humides |  |  | été, automne | commune | chapeau | comestible | chapeau brun-gris, pied élancé piqueté d'écailles noires, toujours près d'un bouleau |  |

On y trouve aussi : caragana, achillée millefeuille, cèpe, girolle, amanite tue-mouches, fraise des bois, gyromitre, aconit napel, fougère à l'autruche, matsutake, usnée barbue, lichen des rennes, plaquebière, camarine noire, busserole, angélique, canneberge, sphaigne.

## Toundra (`tundra`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Lichen des rennes | *Cladonia rangiferina* | Q248744 | herbes | taïga |  |  | toute l'année | commune | plante entière | fourrage, comestible | coussins gris pâle ramifiés comme de petits arbres, craquants quand ils sont secs |  |
| Plaquebière | *Rubus chamaemorus* | Q160092 | fruits | taïga, marais et zones humides |  |  | été | commune | baie | comestible | une seule baie par pied, rouge puis ambrée, sur les tourbières |  |
| Saule nain | *Salix herbacea* | Q163578 | bois et fibres |  |  |  | été | commune | écorce, feuille | médicinale, comestible | arbre couché, pas plus haut qu'un doigt, petites feuilles rondes |  |
| Camarine noire | *Empetrum nigrum* | Q202305 | fruits | taïga |  |  | automne | commune | baie | comestible, teinture | tapis de rameaux à petites aiguilles, baies noires et aqueuses |  |
| Oxyrie | *Oxyria digyna* | Q1444183 | racines et pousses |  |  | montagne | été | commune | feuille | comestible | petites feuilles en rein, charnues et acides, entre les pierres |  |
| Bouleau nain | *Betula nana* | Q157628 | bois et fibres |  |  |  | toute l'année | commune | bois | bois | buisson bas aux petites feuilles rondes et dentées ; le seul bois à brûler |  |
| Busserole | *Arctostaphylos uva-ursi* | Q208032 | fruits | taïga |  |  | automne | commune | baie, feuille | médicinale, comestible | tapis de feuilles coriaces, baies rouges farineuses |  |
| Renouée vivipare | *Bistorta vivipara* | Q768222 | racines et pousses |  |  |  | été | commune | rhizome | comestible | épi mince, fleurs en haut, petits bulbes en bas ; rhizome au goût de noisette |  |
| Linaigrette | *Eriophorum angustifolium* | Q161783 | bois et fibres | marais et zones humides |  |  | été | commune | fibre | fibre | pompons blancs et cotonneux au-dessus des tourbières |  |
| Dryade | *Dryas octopetala* | Q161621 | herbes |  |  | montagne | été | commune | feuille | médicinale | tapis de petites feuilles de chêne, fleurs blanches à huit pétales |  |
| Angélique | *Angelica archangelica* | Q207745 | racines et pousses | taïga, marais et zones humides |  | eau douce | été | peu commune | tige, racine | comestible, médicinale, aromatique | grande plante à tige creuse, boules de fleurs verdâtres, parfum doux | ciguë aquatique |

On y trouve aussi : cochléaire, airelle rouge, lédon des marais, genévrier, lichen d'islande, épilobe, rhodiole, lichen géographique, saxifrage à feuilles opposées, canneberge, sphaigne.

## Glacier (`glacier`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Lichen géographique | *Rhizocarpon geographicum* | Q1365267 | herbes | toundra |  | montagne | toute l'année | commune | plante entière | teinture | taches jaune-vert cernées de noir sur la roche nue, comme une carte |  |
| Algue des neiges | *Chlamydomonas nivalis* | Q2583205 | herbes |  |  |  | été | peu commune |  | aucun | plaques roses sur la vieille neige, qui sentent la pastèque ; un signe du paysage, sans usage |  |
| Saxifrage à feuilles opposées | *Saxifraga oppositifolia* | Q161670 | racines et pousses | toundra |  | montagne | été | peu commune | fleur | comestible | coussin ras de minuscules feuilles, fleurs pourpres douces au goût |  |
| Renoncule des glaciers | *Ranunculus glacialis* | Q161508 | herbes |  |  | montagne | été | rare | plante entière | toxique | fleurs blanches puis roses au bord même de la glace, suc qui brûle |  |

## Marais et zones humides (`wetland`)

| Nom | Nom latin | Wikidata | Famille | Aussi dans | Climat | Relief | Période | Rareté | Parties | Usages | Signes | Sosie |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Roseau | *Phragmites australis* | Q28557 | bois et fibres |  |  |  | toute l'année | commune | tige, rhizome | fibre, comestible | hautes cannes à plumet, en murailles au bord de l'eau |  |
| Massette | *Typha latifolia* | Q147520 | racines et pousses |  |  |  | toute l'année | commune | rhizome, pousse | comestible, fibre | longues feuilles en ruban, épi brun en forme de saucisse |  |
| Cresson de fontaine | *Nasturtium officinale* | Q150452 | racines et pousses |  | tempéré | eau douce | printemps, été, automne | commune | feuille | comestible | tapis de petites feuilles rondes sur l'eau courante, goût poivré |  |
| Canneberge | *Vaccinium oxycoccos* | Q374399 | fruits | taïga, toundra |  |  | automne | commune | baie | comestible | tiges fines comme des fils sur la mousse, baies rouges très acides |  |
| Saule blanc | *Salix alba* | Q156918 | bois et fibres | forêt tempérée de feuillus |  | eau douce | toute l'année | commune | écorce, rameau | médicinale, fibre, bois | feuilles étroites argentées, rameaux souples ; l'écorce calme la fièvre et la douleur |  |
| Ciguë aquatique | *Cicuta virosa* | Q27609 | racines et pousses |  | tempéré, froid |  | été, automne | peu commune | racine | toxique | ombelles blanches les pieds dans l'eau, racine creuse à cloisons, suc jaune ; mortelle |  |
| Aulne | *Alnus glutinosa* | Q156904 | bois et fibres |  | tempéré, froid |  | toute l'année | commune | bois, écorce | bois, teinture | arbre des berges à petits cônes noirs, bois qui rougit à la coupe et durcit dans l'eau |  |
| Menthe aquatique | *Mentha aquatica* | Q161232 | herbes |  | tempéré |  | été | commune | feuille | aromatique, médicinale | tiges carrées, boules de fleurs lilas, forte odeur de menthe |  |
| Reine-des-prés | *Filipendula ulmaria* | Q147176 | herbes | prairie | tempéré, froid |  | été | commune | fleur | médicinale, aromatique | panaches de fleurs crème à odeur d'amande ; calme fièvre et douleurs |  |
| Sphaigne | *Sphagnum palustre* | Q1385612 | herbes | taïga, toundra |  |  | toute l'année | commune | plante entière | médicinale | coussins de mousse gorgés d'eau ; séchée, elle panse une plaie |  |
| Iris des marais | *Iris pseudacorus* | Q21173 | herbes |  | tempéré |  | printemps, été | commune | rhizome | toxique, teinture | feuilles en épée, grandes fleurs jaunes, rhizome âcre |  |
| Acore | *Acorus calamus* | Q158008 | racines et pousses |  | tempéré |  | été | peu commune | rhizome | aromatique, médicinale | feuilles en épée à bord gaufré, rhizome au parfum d'agrume | iris des marais |
| Sagittaire | *Sagittaria sagittifolia* | Q161565 | racines et pousses |  | tempéré |  | automne | peu commune | tubercule | comestible | feuilles en fer de flèche dressées hors de l'eau, tubercules dans la vase |  |
| Lotus sacré | *Nelumbo nucifera* | Q16528 | racines et pousses |  | chaud |  | toute l'année | peu commune | rhizome, graine | comestible | grandes feuilles rondes où l'eau perle, fleurs roses, fruit en pomme d'arrosoir |  |
| Papyrus | *Cyperus papyrus* | Q158808 | bois et fibres |  | chaud | eau douce | toute l'année | peu commune | tige | fibre, comestible | hautes tiges à trois côtés coiffées d'un plumeau de fils verts |  |
| Riz sauvage | *Zizania palustris* | Q11142858 | racines et pousses |  | tempéré, froid |  | automne | peu commune | graine | comestible | grande herbe d'eau, longs grains noirs qu'on fait tomber dans la barque |  |
| Taro sauvage | *Colocasia esculenta* | Q227997 | racines et pousses | forêt tropicale humide | chaud |  | toute l'année | commune | tubercule | comestible | feuilles en oreille d'éléphant, tubercule qui pique la bouche s'il n'est pas cuit |  |
| Châtaigne d'eau | *Trapa natans* | Q161110 | fruits |  |  |  | automne | peu commune | fruit | comestible | rosettes flottantes de feuilles en losange, fruits noirs à cornes |  |

On y trouve aussi : salicorne, palétuvier rouge, ortie, grande ciguë, consoude, valériane, fougère à l'autruche, lédon des marais, plaquebière, linaigrette, angélique.

## Les plantes cultivées

Elles ne se cueillent pas dans la nature : elles disent ce que la campagne d'une ville cultive, ce que servent ses auberges et ce que produisent ses familles de denrées (spec §3.6, `specs/economie-des-denrees.md`).

| Nom | Nom latin | Wikidata | Cultivée en | Relief | Denrées | En bref |
|---|---|---|---|---|---|---|
| Blé | *Triticum aestivum* | Q161098 | prairie, forêt tempérée de feuillus |  | grain | le pain des plaines tempérées |
| Orge | *Hordeum vulgare* | Q11577 | prairie, forêt tempérée de feuillus, désert froid, taïga |  | grain, boissons | pousse où le blé peine ; pain grossier, bière |
| Seigle | *Secale cereale* | Q12099 | taïga, prairie, forêt tempérée de feuillus |  | grain | le pain noir des terres froides et pauvres |
| Avoine | *Avena sativa* | Q12104 | forêt tempérée de feuillus, prairie, forêt humide tempérée |  | grain, bêtes | bouillie des pays humides, grain des chevaux |
| Riz | *Oryza sativa* | Q161426 | forêt tropicale à saison sèche, forêt tropicale humide, marais et zones humides |  | grain | rizières inondées des pays chauds |
| Millet | *Panicum miliaceum* | Q165196 | désert froid, prairie, savane |  | grain | petit grain rond des terres sèches, mûr en peu de semaines |
| Sorgho | *Sorghum bicolor* | Q332062 | savane, désert chaud, forêt tropicale à saison sèche |  | grain, boissons | hautes cannes à panicule ; galettes, bouillie, bière |
| Maïs | *Zea mays* | Q11575 | forêt tropicale à saison sèche, prairie, savane, forêt tempérée de feuillus |  | grain | gros épis en fourreau, sur des tiges plus hautes qu'une personne |
| Sarrasin | *Fagopyrum esculentum* | Q132734 | taïga, désert froid | collines | grain | grain noir à trois angles des terres maigres |
| Quinoa | *Chenopodium quinoa* | Q139925 | désert froid | montagne | grain | petit grain des hauts plateaux froids |
| Pomme de terre | *Solanum tuberosum* | Q10998 | forêt tempérée de feuillus, taïga, forêt humide tempérée | montagne | fruits et légumes | tubercule des pays frais et des montagnes |
| Manioc | *Manihot esculenta* | Q83124 | forêt tropicale humide, forêt tropicale à saison sèche, savane |  | fruits et légumes | racine farineuse ; mal préparée, elle empoisonne |
| Igname | *Dioscorea alata* | Q1932852 | forêt tropicale humide, forêt tropicale à saison sèche, savane |  | fruits et légumes | gros tubercule des pays chauds et humides |
| Patate douce | *Ipomoea batatas* | Q37937 | forêt tropicale à saison sèche, forêt tropicale humide |  | fruits et légumes | tubercule sucré sur des tiges rampantes |
| Navet | *Brassica rapa* | Q3384 | forêt tempérée de feuillus, taïga, prairie |  | fruits et légumes | la racine d'hiver des pays froids |
| Chou | *Brassica oleracea* | Q146212 | forêt tempérée de feuillus, forêt humide tempérée, taïga |  | fruits et légumes | se garde tout l'hiver, frais ou fermenté |
| Pois | *Pisum sativum* | Q25237 | forêt tempérée de feuillus, prairie |  | fruits et légumes | se sèche et se garde ; soupes et purées |
| Fève | *Vicia faba* | Q131342 | prairie, forêt tempérée de feuillus, désert chaud |  | fruits et légumes | grosse graine plate, fraîche ou séchée |
| Lentille | *Lens culinaris* | Q131226 | prairie, désert froid, désert chaud |  | fruits et légumes | petite graine des terres sèches, qui se garde des années |
| Pois chiche | *Cicer arietinum* | Q81375 | désert chaud, désert froid, savane |  | fruits et légumes | graine ronde et dure des pays secs |
| Oignon | *Allium cepa* | Q23485 | prairie, forêt tempérée de feuillus, désert chaud, désert froid |  | fruits et légumes | partout où l'on jardine ; se tresse et se garde |
| Vigne | *Vitis vinifera* | Q30046 | prairie, forêt tempérée de feuillus | collines | boissons, fruits et légumes | coteaux ensoleillés ; vin, raisins secs, vinaigre |
| Olivier | *Olea europaea* | Q37083 | prairie, désert chaud | collines | fruits et légumes | arbre gris des coteaux secs ; huile et olives |
| Pommier | *Malus domestica* | Q18674606 | forêt tempérée de feuillus, forêt humide tempérée |  | fruits et légumes, boissons | vergers des pays tempérés ; pommes, cidre |
| Dattier (aussi sauvage) | *Phoenix dactylifera* | Q25292 | désert chaud | eau douce | fruits et légumes | la richesse des oasis |
| Bananier (aussi sauvage) | *Musa acuminata* | Q132970 | forêt tropicale humide, forêt tropicale à saison sèche |  | fruits et légumes | régimes cueillis verts, cuits ou mûris |
| Cocotier (aussi sauvage) | *Cocos nucifera* | Q13187 | côtes et mer, forêt tropicale humide | côte | fruits et légumes, étoffes | noix, huile, cordes de fibre |
| Canne à sucre | *Saccharum officinarum* | Q3391243 | forêt tropicale à saison sèche, forêt tropicale humide |  | fruits et légumes, luxe | grandes cannes juteuses ; sucre, sirop, eau-de-vie |
| Houblon | *Humulus lupulus* | Q104212 | forêt tempérée de feuillus, forêt humide tempérée |  | boissons | liane à cônes verts amers, pour la bière |
| Théier | *Camellia sinensis* | Q101815 | forêt tropicale à saison sèche, forêt humide tempérée | collines | boissons, luxe | buissons taillés sur les pentes humides |
| Caféier | *Coffea arabica* | Q47685 | forêt tropicale à saison sèche, savane | collines | boissons, luxe | arbuste d'ombre aux cerises rouges |
| Lin | *Linum usitatissimum* | Q45108 | forêt tempérée de feuillus, prairie, taïga |  | étoffes | champs bleus ; toile fine, huile |
| Chanvre | *Cannabis sativa* | Q26726 | prairie, forêt tempérée de feuillus, désert froid |  | étoffes, drogues | cordes, voiles et toile grossière ; ses fleurs se fument |
| Coton | *Gossypium herbaceum* | Q177615 | savane, désert chaud, forêt tropicale à saison sèche |  | étoffes | capsules qui s'ouvrent sur une bourre blanche |
| Mûrier blanc | *Morus alba* | Q157307 | forêt tempérée de feuillus, forêt tropicale à saison sèche |  | étoffes, luxe | ses feuilles nourrissent les vers à soie |
| Sésame | *Sesamum indicum* | Q2763698 | savane, désert chaud, forêt tropicale à saison sèche |  | fruits et légumes | petites graines à huile des pays chauds |
| Pavot | *Papaver somniferum* | Q131584 | prairie, désert froid |  | drogues, remèdes | graines pour le pain ; le suc de la capsule endort la douleur, et rend esclave |
| Coca (aussi sauvage) | *Erythroxylum coca* | Q158018 | forêt tropicale humide | collines, montagne | drogues | terrasses des pentes humides ; la feuille mâchée chasse la faim et la fatigue |
| Absinthe (aussi sauvage) | *Artemisia absinthium* | Q25686 | prairie, forêt tempérée de feuillus |  | boissons | herbe amère des liqueurs et des bières |
| Khat | *Catha edulis* | Q207642 | savane, forêt tropicale à saison sèche | collines | drogues | feuilles mâchées fraîches ; délie la langue et tient éveillé |
| Tabac | *Nicotiana tabacum* | Q181095 | forêt tropicale à saison sèche, prairie |  | luxe | grandes feuilles collantes, séchées puis fumées, prisées ou chiquées |
| Kava | *Piper methysticum* | Q161067 | forêt tropicale humide | côte | boissons | racine pilée en breuvage, qui apaise et engourdit la langue |
| Aréquier (aussi sauvage) | *Areca catechu* | Q156969 | forêt tropicale humide |  | drogues | palmier mince ; sa noix se chique dans une feuille de bétel et rougit la bouche |
| Bétel | *Piper betle* | Q159532 | forêt tropicale humide |  | drogues | liane aux feuilles en cœur, qui enveloppent la noix d'arec |
| Kola (aussi sauvage) | *Cola nitida* | Q1185081 | forêt tropicale humide |  | luxe | noix rose ou blanche, qu'on mâche contre la fatigue et qu'on offre en signe d'hospitalité |

## Les propriétés altérées

Choix de l'auteur (9 décembre 2026) : pas de plantes magiques à part. **Chaque plante de ce document peut avoir une variante altérée**, qui n'apparaît que dans une terre marquée par la magie (`specs/faune-et-flore.md` §3.8). Sa propriété est fixe par monde et par espèce.

### Le cas courant : l'usage de base, en mieux

| Usage de la plante | Sa variante altérée |
|---|---|
| comestible | nourrit bien plus : une poignée vaut un repas |
| médicinale | le remède préparé avec elle est d'un cran plus fort |
| toxique | le poison est d'un cran plus fort |
| bois | plus dur et plus léger ; ne pourrit pas |
| fibre | une corde ou une toile bien plus solide |
| teinture | une couleur vive qui ne passe jamais |
| aromatique | un parfum qui tient des jours ; recherché en cuisine et en parfumerie |
| fourrage | une bête qui en mange marche plus longtemps |

Sous une empreinte `death` ou `shadow`, la plante peut au contraire se **gâter** : une comestible devient toxique.

### Le cas rare : une propriété tirée

Les douze propositions que l'auteur a aimées deviennent la table du tirage. Une ligne d'idée, **sans chiffres** : chaque effet deviendra une règle dans le vocabulaire commun (V4-99, avec esquisses). La teinte de l'empreinte pèse sur le tirage. Le nom est celui que la propriété donne à la variante, en attendant le nom du monde.

| Propriété | Teinte favorable | Signe en plus sur la plante | Idée d'effet |
|---|---|---|---|
| Larme-de-lune | `light`, `life` | elle luit pâlement les nuits de pleine lune | renforce un remède de soins préparé avec elle |
| Sangreline | `life`, `death` | sa sève est rouge et coagule comme du sang | posée sur une blessure mortelle, elle stabilise un mourant |
| Givrelle | `cold` | froide au toucher, même en plein soleil | protège un moment du feu ; garde la viande fraîche |
| Braisier | `fire` | tiède toute la nuit | protège un moment du froid ; tient lieu de braise sans flamme |
| Veilleuse | `light` | elle luit d'un vert doux dans le noir | une lumière faible, sans feu, pendant des heures |
| Songe-creux | `mind`, `shadow` | une odeur sucrée qui alourdit les paupières | un sommeil profond ; à forte dose, un poison qui endort |
| Herbe-aux-menteurs | `mind` | sa fumée fait tourner la tête | qui la respire ment mal : aide à percer un mensonge |
| Racine-écho | `storm` | elle bourdonne dans la main quand l'orage approche | vibre près d'une magie active |
| Sourdine | `shadow` | autour d'elle, les bruits s'étouffent | garnie dans des bottes, elle aide un moment à passer sans bruit |
| Algue-souffle | `storm`, `life` | elle pétille sous la dent | permet de respirer sous l'eau quelques minutes |
| Épine-de-fer | `fire`, `cold` | si dure qu'elle émousse une lame | des pointes de flèche et des aiguilles qui valent le métal |
| Liane-mère | `life` | une blessure faite à la plante se referme à vue d'œil | referme une plaie ouverte en quelques instants, au prix d'une grande fatigue |

La table peut grandir : chaque ligne nouvelle demande sa règle.
