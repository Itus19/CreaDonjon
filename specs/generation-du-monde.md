# Génération du monde

*Spécification de la V4 « Simulation » : la carte, les villes, l'histoire d'un monde généré, et la façon dont ses détails apparaissent quand on les découvre. Les principes viennent de l'[ADR 0104](../docs/adr/0104-le-cap-du-mode-solo.md) ; les choix qui engagent le schéma, de l'[ADR 0109](../docs/adr/0109-la-generation-du-monde-demarre.md).*

**État au 26 novembre 2026** : spécifiée. Existent dans `src/core/worldgen/` : la ville en agrégat (G-2), le monde abstrait et l'histoire couche 1 (G-6), la lecture d'une carte Azgaar (G-7a), la création d'un monde depuis une carte, avec sa chronique, et la révélation des villes à la découverte (G-7b).

---

## 1. Le but

On lance une partie et le monde **semble avoir existé avant nous** (PDD §13) : des villes à leur place, des peuples, des guerres passées, des lignées. Rien de tout cela n'est inventé par l'IA. Le code génère, l'IA habille (règle absolue 8, ADR 0104 §1).

Ce que la génération ne cherche pas : simuler chaque habitant, chaque pierre ou chaque jour. Dwarf Fortress inspire la **méthode**, jamais l'échelle ni le contenu (ADR 0104 §7).

## 2. Les principes

1. **Pur et déterministe.** Toute la génération vit dans `src/core/worldgen/`, sans base ni réseau (règle 19). Elle reçoit une graine et rend des données. Même graine, même monde.
2. **Générer, figer, découvrir.** Trois temps distincts (PDD §13, « génération / simulation / rendu ») :
   - **générer** : carte, villes et histoire, calculées d'un bloc ;
   - **figer** : le résultat entre dans le wiki, qui devient gravé dans la pierre (ADR 0104 §2) ;
   - **découvrir** : les détails (une personne, une pièce, un objet) se matérialisent quand on s'y intéresse, par tirage à graine fixe, et ne s'écrivent dans le wiki qu'à l'interaction.
3. **Régénérer, seulement avant le figement.** Une graine permet de rejouer ou de varier un monde tant qu'il n'est pas figé. Après, le wiki l'emporte : on ne régénère jamais par-dessus.
4. **Des agrégats, pas des individus.** Une ville est un ensemble de chiffres (ADR 0104 §3). Un PNJ est une fonction de ces chiffres, d'un lieu et d'un rôle.
5. **Une seule mémoire.** Le monde généré remplit le **même** wiki que le MJ humain et le solo : entités, blocs, frise. Pas de deuxième système.
6. **Les mêmes fonctions pour le MJ.** Tout tirage que fait le solo, un MJ peut le lancer depuis sa fenêtre et obtenir le même résultat.

## 3. Le vocabulaire

| Terme | Sens | Identifiant |
|---|---|---|
| **graine** | Entier non signé de 32 bits dont découle un tirage | `seed` |
| **ville** | Un lieu habité décrit par ses agrégats, quelle que soit sa taille | bloc `settlement` |
| **occupant** | Une personne matérialisée dans un lieu, pas encore écrite dans le wiki | `Occupant` |
| **espace** | Une partie d'un lieu (la salle commune, l'étage). Jamais « zone » : ce mot désigne déjà les distances de scène et les régions de carte | `space` |
| **biome** | Le milieu d'un lieu, dans la liste fermée de §5 | `biome` |
| **élément** | Une entrée du catalogue (minéral, plante, animal, magie) | fiche de règle |
| **acteur** | Ce que l'histoire fait agir : un peuple, un État, une ville, une figure notable | — |
| **chronique** | La suite d'événements produite par la simulation de l'histoire | — |

## 4. La ville en agrégat

### 4.1 Les données

Un bloc `settlement` sur l'entité du lieu (ADR 0109, décision G1). Aucune table nouvelle. Schéma : `src/core/schemas/blocks/settlement.ts`.

| Champ | Type | Sens |
|---|---|---|
| `seed` | entier 0 à 2³² − 1 | La graine de la ville. Tirée par le serveur à la création, ou reprise d'Azgaar |
| `population` | entier ≥ 0 | Nombre d'habitants |
| `zone` | `bourg`, `ville`, `capitale` | Le rang de la ville. Mêmes clés que l'axe « Zone » des générateurs Taverne et Échoppe |
| `wealth` | `modeste`, `correcte`, `reputee` | La richesse. Mêmes clés que l'axe « Richesse » des mêmes générateurs |
| `biome` | clé de §5 | Le milieu |
| `peoples` | liste `{ key, share }` | Les peuples et leur poids relatif (`share` entier ≥ 1). `key` = clé d'espèce des règles |
| `trades` | liste `{ key, share }` | Les métiers et leur poids relatif |

`zone` n'est pas dérivé de `population` : une capitale est un fait politique, pas un seuil. Les deux sont donc saisis, sans contredire la règle 16. Les factions, les ressources et la religion attendent un tirage qui en ait besoin (règle des trois).

Les clés `zone` et `wealth` sont françaises parce qu'elles reprennent celles qui existent déjà dans les générateurs (`src/core/generators/tools.ts`) : une ville et son auberge parlent la même langue.

### 4.2 La matérialisation

`materializeOccupants(settlement, place, moment)` (`src/core/worldgen/occupants.ts`) rend la liste des personnes présentes dans un lieu de la ville, sans rien stocker.

- **Les gabarits de peuplement** disent qui se trouve dans un type de lieu. Un seul type pour l'instant, l'auberge (`inn`) :
  - un aubergiste, toujours ;
  - du personnel, de 1 à 3, plafonné par la richesse (1 pour une auberge modeste, 3 pour une réputée) ;
  - des clients, selon le moment de la journée, multipliés selon le rang.
- **La graine de chaque tirage** se calcule à partir de la graine de la ville, de l'identifiant stable du lieu, du rôle et du rang dans ce rôle (`deriveSeed`, FNV-1a sur 32 bits). Revenir dans la même auberge redonne le même aubergiste et le même personnel.
- **Les clients changent** avec le jour et le moment (matin, après-midi, soir, nuit) : leur graine les inclut. Le même soir rejoué redonne les mêmes clients.
- **Chaque occupant** porte son rôle, son rang, sa graine propre, son peuple (tiré selon `peoples`), son métier (fixe pour l'aubergiste et le personnel, tiré selon `trades` pour un client) et sa tranche d'âge. Sa graine propre sert ensuite aux tables du générateur PNJ (nom, apparence) : la même personne reçoit toujours le même nom.
- **Une personne écrite dans le wiki gagne.** Quand on interagit avec un occupant, `promoteSketch` en fait une entité. La matérialisation suivante doit la retrouver plutôt que la retirer : le service qui branche ce noyau sur le solo (ticket G-4) remplace l'occupant de même rôle et même rang par l'entité existante.

Ce que la graine devient quand la ville change (incendie, guerre) reste ouvert (§10).

**Les lieux ordinaires** (V4-363). Les auberges, tavernes, marché, temple, ateliers et casernes d'une ville née de la carte se tirent aussi de sa graine (`lieuxOrdinaires.ts`). Leurs pages naissent à l'arrivée du personnage ; un genre de lieu que le wiki porte déjà n'est jamais doublé.

## 5. Les biomes

La liste fermée d'Azgaar's Fantasy Map Generator (ADR 0109, décision G4), pour que l'import de sa carte s'y branche sans table de traduction : `marine`, `hot_desert`, `cold_desert`, `savanna`, `grassland`, `tropical_seasonal_forest`, `temperate_deciduous_forest`, `tropical_rainforest`, `temperate_rainforest`, `taiga`, `tundra`, `glacier`, `wetland`. Constante : `BIOMES` dans `src/core/worldgen/biomes.ts`.

Chaque biome aura ses listes (flore, faune, matériaux, climat), tirées du catalogue (§6), où l'IA puise pour habiller une scène.

## 6. Le catalogue

Des fiches de règles, avec un nouveau type et un bloc typé « élément du monde » (ADR 0109, décision G5) : on réutilise l'éditeur de règles, les variantes par ruleset et l'interdiction de modifier une base officielle (règle 18). Les bêtes du SRD reçoivent ce bloc sans être dupliquées.

Le format de départ, et rien de plus tant qu'aucun tirage n'en demande davantage : nom, catégorie (`mineral`, `metal`, `plant`, `animal`, `magic`), biomes, rareté, usages, lien vers une règle quand l'élément a des chiffres, source (Wikidata et son identifiant, SRD, ou maison). Wikidata fournit seulement ses données structurées CC0, jamais les textes de Wikipédia (ADR 0104 §8).

Ce chapitre demande sa migration (type de fiche) et la mise à jour de `docs/SCHEMA.md` au moment de son ticket (G-5).

## 7. Les espaces d'un lieu

Un lieu se découpe en espaces reliés (porte, escalier, ouverture). Chaque type de lieu a un gabarit ; la variante dépend des agrégats de la ville (une auberge modeste n'a pas d'étage). Les objets du catalogue sont posés dans un espace, avec deux drapeaux : bloque la vue, offre un abri (demi, trois quarts, total). **La disposition vient d'abord, la description en découle** : la prose ne peut pas parler d'une porte que le plan n'a pas. Un objet inventé par l'IA qui ne trouve pas de place est refusé (ADR 0104 §2).

Ce chapitre reste au niveau des intentions : ses gabarits se décideront avec la tranche « ville + auberge » du solo (ticket G-4).

**Le plan d'un espace** (ADR 0132, 29 novembre 2026) : chaque espace a un plan en mètres, sans cases, tiré à la demande à graine fixe depuis son gabarit et les agrégats de la ville ; seules les retouches sont stockées. Le plan de ville, tiré à la première visite depuis les traits d'Azgaar, vient en seconde étape. Tickets : V3.2-122 à 132 (`docs/backlog-v3.2/14-plans-d-espace/`).

## 8. La carte : Azgaar

L'**export JSON** d'Azgaar d'abord (ADR 0109, décision G2), pas son code : aucune dépendance ajoutée, et l'image exportée s'affiche déjà dans le bloc carte (ADR 0017). L'import, pur dans `src/core/worldgen/azgaar/`, lit le fichier validé par Zod et rend :

- chaque ville (`burg`) : une entité `location` avec son bloc `settlement` (graine dérivée de la graine de la carte et de l'identifiant de la ville) et une punaise sur la carte ;
- chaque État : une entité faction ;
- les biomes, directement (§5).

Le format d'export change avec les versions d'Azgaar : l'import dit la version qu'il connaît et refuse proprement un fichier qu'il ne sait pas lire. La notice MIT d'Azgaar va dans `NOTICE.md` dès qu'une ligne de son code ou de son format est reprise.

### 8.0 La lecture, telle qu'elle est construite

`azgaarToAbstractWorld(zAzgaarExport.parse(json))` (`src/core/worldgen/azgaar/import.ts`) :

- **la graine** du monde est celle de la carte ; **le présent** est l'année du calendrier d'Azgaar (`options.map.lore.calendar.year`), sinon la dernière année d'événement ;
- **une ville** par `burg` non retiré : population × `populationRate`, biome de sa cellule, graine dérivée de celle du monde. **Le rang** : capitale si Azgaar le dit, ville pour `city` et `town`, bourg pour `village` et `fort`. **La richesse**, qu'Azgaar ne donne pas, vient de la population (réputée dès 20 000 habitants, correcte dès 2 000) ;
- **les États** sans « Neutrals », **les peuples** sans « Wildlands », rien de ce qui est retiré ;
- **un lien** entre deux villes qui se suivent sur une route, un sentier ou une route maritime, long du tracé en kilomètres (`distanceScale`) ; entre deux mêmes villes, le plus court ;
- **les guerres** de `pack.events` deviennent des événements imposés ; les vassalités attendent la couche 3.

Une version d'Azgaar antérieure à 1.100 est refusée. Les cartes de 1.164 se lisent aussi (V4-243) : bases de noms par identifiant, biens par climat de Köppen, distances en milles converties. Sur la carte *Anteau* : 681 villes, 9 États, 14 peuples, 779 liens et 7 guerres, lus et simulés sur 300 ans en moins d'une seconde (`npm run apercu:azgaar -- <fichier.json>`).

**Sans fichier (V4-244, ADR 0191).** `genererLaCarte({ graine })` (`lib/monde/genererLaCarte.ts`) rend le même export depuis une copie du générateur servie par l'app, dans un cadre isolé et sans réseau. Après une montée de version : `npm run verifier:azgaar`. À l'écran (V4-245), c'est « Un monde neuf » de la nouvelle partie : la carte suit la graine de la partie, n'est écrite qu'au lancement, et son aperçu ne montre que les terres. Étendue, forme des terres et nombre d'États se règlent (V4-246, `lib/monde/reglagesDeCarte.ts`) ; le reste suit la graine.

### 8.0 bis Le climat de chaque cellule (V5-9)

Le bloc `map_geometry` garde la température (°C entiers) et la pluie (0 à 100) de chaque cellule, et une seule fois pour la carte ce qui donne le reste : la latitude du bord nord et son étendue, l'exposant des hauteurs, les vents dominants. `climatDe(géométrie, point)` (`src/core/worldgen/climatDeLaCarte.ts`) rend la température, la pluie, l'altitude, la côte, la latitude et le vent d'un point ; `climatsDuLien` rend les climats traversés le long d'une route. Une carte importée avant n'a pas ces champs : elle se lit comme avant.

**Comment Azgaar calcule vents et pluie** (MIT ; relu dans la copie 1.164 servie par l'app, dont la source est `src/model/physical/climate/` de son dépôt public) :

1. Les vents dominants sont un **réglage de la carte**, pas un calcul : jusqu'à 1.162, six directions, une par bande de 30° de latitude, du nord au sud ; depuis 1.163, une liste de couples latitude et direction (le changement de format est dans sa migration 1.163).
2. **La direction dit où va le vent**, pas d'où il vient : 90 souffle vers l'est. À 15° N, 225 est un alizé qui vient du nord-est.
3. Jusqu'à 1.162, des vents d'ouest, d'est, du nord et du sud balaient la grille rangée par rangée avec une réserve d'eau : ils la rechargent sur la mer, la perdent sur les pentes, et laissent sec derrière une montagne.
4. Depuis 1.163, le vent entre deux latitudes est interpolé, puis dévié par les moussons (l'écart de pression entre terre et mer), ralenti par la terre, freiné et détourné par le relief.
5. Il est résolu deux fois, en janvier et en juillet ; un jour quelconque est entre les deux.
6. L'air se charge sur la mer selon la température de l'eau, est porté par le vent, et rend sa pluie quand il monte une pente, quand deux vents se rencontrent, quand il est moite, ou sous les tempêtes des latitudes moyennes. Il sèche en redescendant (le foehn).
7. La température suit la latitude, les courants et la mer proche, puis baisse avec l'altitude.
8. L'export donne le résultat **annuel** par cellule de grille (`temp`, `prec` en centaines de mm). Celui de 1.164 donne aussi les douze mois (`monthTemp`, `monthPrec`), que nous ne lisons pas.
9. Le vent n'est **pas exporté par cellule** : on garde les vents dominants, et `climatDe` rend celui de la latitude la plus proche. C'est assez pour dire d'où vient l'orage (V5-15).
10. La pluie d'une cellule tient donc déjà compte du relief et du vent : rien n'est à recalculer chez nous.

### 8.1 Ce que contient un export réel

Lu sur l'export « Complet » de la carte *Anteau* de l'auteur (Azgaar 1.159.0, 26 novembre 2026, 7 Mo ; copie dans les fichiers du projet, `azgaar/`) :

| Clé | Nombre | Ce qu'on en tire |
|---|---|---|
| `info` | 1 | Version, graine de la carte (`seed`), nom, largeur et hauteur |
| `settings.populationRate` | 1 | Multiplicateur de population : `burg.population` × 1 000 habitants. La capitale de Grania compte 48 739 habitants, la ville médiane environ 4 150 |
| `pack.cells` | 4 741 | Pour chaque cellule : biome, voisines (`c`), État, culture, religion, province, ville. C'est par elle qu'une ville trouve son biome |
| `pack.biomes` | 13 | Exactement la liste et l'ordre de §5 |
| `pack.burgs` | 682 | Nom, cellule, position x/y (mêmes coordonnées que l'image SVG), population, État, culture, capitale, port, murs, temple, `group` (village, town, city, capital, fort) |
| `pack.states` | 10 (dont « Neutrals ») | Nom, forme (royaume, théocratie…), capitale, culture, voisins, diplomatie (allié, ennemi, méfiance…) |
| `pack.cultures`, `pack.religions`, `pack.provinces` | 15, 25, 157 | Peuples, cultes, découpage administratif |
| `pack.routes` | 532 | Routes, sentiers et routes maritimes, par suite de cellules : le graphe des voisinages entre villes |
| `pack.events` | 8 | Guerres et vassalités datées (années 194 à 354) : Azgaar fait déjà un peu d'histoire |
| `nameBases` | 43 | Les bases de noms par culture, utiles aux tables de noms |

L'image SVG de la même carte (900 ko) se pose telle quelle dans le bloc carte : les `x`/`y` des villes s'y placent sans conversion. L'ADR 0133 préfère toutefois dessiner la carte depuis une géométrie extraite du JSON (V3.2-141, 142) : l'image d'un seul tenant ne se filtre pas selon ce que connaît le personnage.

### 8.2 Créer un monde depuis une carte (G-7b)

Sur l'accueil, le bouton **Importer** reconnaît une carte d'Azgaar (export JSON « Complet ») et la convertit **dans le navigateur** (`azgaarFileToWorldExport`, `src/core/worldgen/azgaar/toWorldExport.ts`) : lecture (§8.0), histoire sur l'âge du monde choisi (V3.2-184, ADR 0138 : 300 à 2 000 ans, 300 depuis l'accueil) ou assez pour couvrir la plus vieille guerre de la carte, date du jour à l'année présente de la carte, puis le format d'export de monde (`worldToExport`, `src/core/worldgen/toWorldExport.ts`). La route d'import existante crée ensuite un **nouveau** monde ; elle ne touche jamais une partie en cours.

Les villes naissent **à la découverte** (choix de l'auteur, 26 novembre 2026) :

- à l'import : une **faction** par État, une page de **lieu** par ville **notable** (chez Azgaar, les capitales et les cités), avec son bloc Ville et son rattachement `part_of` à son État, et la **chronique** dans la frise du monde ;
- **toute la carte** est gardée sur la fiche de la frise (réservée au MJ), dans un bloc `generated_world` réservé au MJ : villes, routes, distances, et quelles villes ont déjà leur page. Elle ne quitte jamais le serveur par un lien de partage ;
- sur la fiche d'une ville née de la carte (son bloc Ville porte `siteId`), le MJ **révèle les lieux alentour** : les villes sans page à 25, 50 ou 100 km **par la route** (`sitesToReveal`, `src/core/worldgen/reveal.ts`), trente au plus par geste (`revealPlacesAround`, `src/server/services/worldReveal.ts`). Même graine, donc même ville qu'à l'import. Le tour solo le fera seul quand la personne qui joue arrive quelque part (G-4).

Tout ce qui vient de la génération est en visibilité MJ (ADR 0104 §3). L'import crée les fiches **par paquets** (`createImportedEntities`) : une fiche à la fois coûtait six allers-retours. Pour Anteau : 9 États, 74 villes notables, la carte (environ 200 ko) et 500 entrées de frise.

## 9. L'histoire du monde

### 9.1 La méthode

Faire passer des siècles sur la carte, au niveau des **groupes et des figures**, jamais des individus, puis figer le résultat (ADR 0104 §7). On génère d'abord les faits, puis on leur donne une explication cohérente après coup (méthode de Caves of Qud) : l'IA peut rédiger l'explication, jamais décider d'un fait.

**Le présent est fixé par la carte.** Azgaar donne l'état du monde *aujourd'hui* : ses États, leurs frontières, leurs capitales, leurs guerres en cours. La simulation ne part donc pas d'une page blanche vers un résultat libre : elle doit **aboutir** à ce présent. Les capitales sont fondées tôt, chaque État actuel existe à la fin, et les événements d'Azgaar (`pack.events`) sont gardés comme des faits imposés près de la fin. La simulation remplit ce qui se passe entre ces ancres.

**Un monde abstrait, pas une carte.** Le simulateur ne lit jamais l'export d'Azgaar directement. Il reçoit un « monde abstrait » : des lieux avec leur bloc `settlement`, leurs voisinages et distances, des peuples, des États et leurs relations, et des ancres datées. Ce format est calqué sur ce que contient l'export (§8.1). On peut donc l'écrire à la main pour tester (cinq villes), et l'import Azgaar le remplira ensuite.

### 9.2 Les couches

| Couche | Contenu | Écrit dans |
|---|---|---|
| 1 | Trois types d'événements : fondation, guerre, mort d'un chef, sur un monde abstrait de test écrit à la main | La frise du monde (`world_timeline`, ADR 0048), portée `major` ou `notable` |
| 2 | Les figures notables, leurs liens, leurs descendants (les maisons et leurs souverains : V3.2-146) | Des entités avec bloc `character`, `relations`, la généalogie (`src/core/genealogy/`) |
| 3 | Les conséquences en chaîne (famine → guerre → chute → exil), l'explication après coup | La frise, et le texte des pages |
| 4 | Les artefacts, les religions, les légendes | Des entités, des blocs `timeline` |

Chaque couche se termine par une chronique qu'on lit dans la frise du monde avant d'ouvrir la suivante.

### 9.2 bis La couche 1, telle qu'elle est construite

`simulateHistory(monde, { years, maxEvents })` (`src/core/worldgen/history/simulate.ts`) :

- **Les États** naissent avec leur capitale dans les premiers 15 % de la période, et toujours avant leur première guerre imposée.
- **Les autres villes** sont fondées après leur capitale et avant le présent, les plus peuplées d'abord.
- **Les règnes** durent de 5 à 40 ans ; chaque fin de règne est un événement, numéroté (« Fin du 3e règne de Grania »). Les noms des souverains viendront avec les figures notables (couche 2).
- **Les guerres imposées** sont gardées telles quelles. Les guerres inventées n'opposent que des États voisins déjà fondés, durent de 1 à 8 ans, finissent avant le présent et ne chevauchent aucune autre guerre de la même paire. Elles ne déplacent aucune frontière : les conquêtes attendent la couche 3.
- **Le plafond** (500 par défaut) écarte d'abord les fins de règne, puis les fondations de villes, puis les guerres inventées ; il ne touche jamais aux fondations d'États ni aux guerres imposées.

`chronicleToTimelineEntries` en fait des entrées de frise réservées au MJ (visibilité `gm`) : la toile de fond se découvre, elle ne s'affiche pas d'office.

### 9.2 ter Les couches 2 et 3, telles qu'elles sont construites (V3.2-146)

`simulateLineages` (`src/core/worldgen/history/lineages.ts`), appelé par `simulateHistory` avec sa propre graine (la couche 1 ne change pas) :

- **Les maisons** : chaque État naît avec une maison régnante. Chaque règne de la couche 1 reçoit un souverain nommé (prénom et nom de maison, tirés de fragments, sans genre) ; la succession reste d'ordinaire dans la maison.
- **Les usurpations** : une succession sur sept environ tourne à l'usurpation, une sur deux dans les trois ans qui suivent une guerre perdue (l'issue d'une guerre finie est tirée à sa propre graine, `warLosers`). Une nouvelle maison prend le trône.
- **Les exils** : la maison déchue part dans la capitale d'un État voisin, sinon dans une autre ville de l'État ; sa lignée y vit encore au présent.
- **Dans la frise** (réservé au MJ) : la fondation de chaque maison (`history:house:<maison>:<État>`, titre « Fondation de la maison X »), les fins de règne nommées, les usurpations (`history:usurpation:<année>:<État>:<usurpatrice>:<déchue>`, genre « trahison ») et les exils (`history:exile:<année>:<maison>:<ville>`). Le tamis des intrigues relit ces identifiants (V3.2-115).
- Pas encore : les figures autres que les souverains (généraux, prétendants), les mariages entre maisons, l'explication après coup par l'IA, et l'écriture des souverains en pages du wiki.

### 9.2 quater La suite : un vrai moteur d'histoire

Le moteur à couches qui remplace la couche 1 (climat, catastrophes, population et migrations, économie, guerres aux effets réels, convergence vers le présent) est décrit dans `specs/histoire-du-monde.md` (ADR 0137, V3.2-185 à 199).

### 9.3 Où elle tourne

Le simulateur est **pur** (`src/core/worldgen/history/`), donc il tourne n'importe où (ADR 0109, décision G3). Il n'est jamais lancé dans une route `/api` : une fonction Vercel gratuite est coupée bien avant mille ans simulés. Il tourne **dans le navigateur** (un Web Worker) ou dans un **script local**, puis le résultat est écrit en une seule fois par une action serveur validée par Zod.

**Un plafond d'événements stockés** protège la base (500 Mo, `docs/QUOTAS.md`) : la simulation peut produire des milliers d'événements, seuls les plus marquants deviennent des entrées de frise. Le chiffre du plafond se fixera à la couche 1, mesure à l'appui.

## 10. Questions ouvertes

- Ce que devient la graine d'une ville qui change (incendie, guerre, croissance) : nouvelle graine, ou graine gardée et agrégats modifiés.
- Ce que « s'intéresser » veut dire pour figer un détail : regarder, demander, toucher, revenir (Backlog solo, D3).
- La simulation après le début de partie (PDD §13, « le monde continue à évoluer ») : écartée pour l'instant, la chronique est figée au lancement (ADR 0109).
- Où vit la donnée du catalogue importée de Wikidata : versionnée dans `data/` comme le SRD, ou en base seulement.
- La place de la magie dans le catalogue : un élément, une propriété d'un élément, ou les deux.

## 11. Les tickets

| Ticket | Contenu | Modèle conseillé | État |
|---|---|---|---|
| G-1 | Cette spec et l'ADR 0109 | Opus | fait |
| G-2 | Le noyau de la ville en agrégat : schéma du bloc, `deriveSeed`, `materializeOccupants` pour l'auberge, tests | Opus | fait |
| G-3 | Le bloc `settlement` enregistré : registre des blocs, éditeur, vue publique, planche du catalogue, libellés | Sonnet | fait |
| G-4 | La tranche ville + auberge du solo : tables de départ du biome tempéré (noms, PNJ, taverne), peuplement à l'entrée d'un lieu, l'entité existante remplace l'occupant, même tirage depuis la fenêtre du MJ | Opus | à faire, après les étapes 1 et 2 du Backlog solo |
| G-5 | Le catalogue : type de fiche, bloc « élément du monde ». Pour la faune et la flore, repris par `specs/faune-et-flore.md` (ADR 0149, V4-72 à V4-74) : les treize biomes, la limite au biome tempéré est levée | Opus | à faire |
| G-6 | Le monde abstrait et l'histoire, couche 1 : format calqué sur l'export d'Azgaar (§8.1), monde de test écrit à la main, chronique convertie en entrées de frise, aperçu par `npm run apercu:histoire` | Opus | fait |
| G-6b | Figer la chronique dans la frise d'un monde : écriture en une fois sur la fiche `world_timeline` | Opus | fait par G-7b pour un monde créé depuis une carte ; ajouter une chronique à un monde existant attend un besoin |
| G-7a | La lecture d'un export Azgaar en monde abstrait, aperçu par `npm run apercu:azgaar` | Opus | fait |
| G-7b | Créer un monde depuis une carte Azgaar : villes notables avec leur bloc `settlement`, factions des États, carte gardée, chronique figée (G-6b), révélation des lieux alentour par le MJ | Opus | fait |
| G-7c | ~~Poser l'image SVG de la carte dans un bloc carte et une punaise par ville~~ Remplacé par V3.2-141 à 143 (ADR 0133) : la carte est dessinée depuis une géométrie gardée à l'import, pour n'envoyer au joueur que ce qu'il connaît | Opus | remplacé |
