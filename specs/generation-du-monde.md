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

## 12. Les cinq paliers, du monde à la pièce (V5-10, ADR 0222)

Section écrite le 31 décembre 2026. Elle dit le contrat commun des paliers ; le §7 et le §8 gardent le détail de la pièce et du monde. Ce qui est « choix maison » le dit : un chiffre de réglage posé ici, à corriger par la mesure.

### 12.1 La règle

Un palier est **tiré à la demande, à graine fixe, depuis le palier du dessus et le wiki**. Rien de tiré n'est stocké (règle 16). Seules **les retouches** sont gardées. **Le wiki l'emporte** : ce qui a une page est posé d'abord, et garde sa place. Le serveur n'envoie que ce que le personnage connaît (règle 5).

Trois exigences s'ajoutent quand on monte d'échelle (ADR 0222, points 3, 4, 7 et 8) : l'unité de tirage ne dépend pas de la vue ; ce qui traverse un bord se tire d'une identité partagée par les deux côtés ; une retouche s'ancre à un endroit, jamais à un rang, et chaque palier a une version de tirage.

### 12.2 Le tableau des paliers

| Palier | Maille | Unité de tirage | Étendue d'une vue | Reçoit du dessus | Rend au dessous | Retouches |
|---|---|---|---|---|---|---|
| **Monde** | la cellule, environ 40 km sur Anteau | le monde entier, à l'import | la carte | le fichier de carte (terre seule pour un monde généré) et l'histoire | par cellule : hauteur, biome, température, pluie, eau, État ; rivières, côtes, routes ; villes et liens (`map_geometry`, `world.ts`) | `map_edits` sur la fiche du monde |
| **Contrée** | la case d'un kilomètre | une cellule du monde | une fenêtre de 48 km de côté, qu'on déplace | les champs des cellules, les tracés, la ville du pays et sa population, ses ressources, ses cultures, les lieux que la simulation connaît | par case : altitude, pente, eau, occupation du sol ; villages, hameaux, chemins, lieux ; pour une ville, son site (côté de la mer, sens du fleuve, directions des routes) | `map_edits` sur la page de la ville du pays |
| **Ville** | 10 m (des polygones, en mètres) | la ville | le plan entier | le site rendu par la contrée, le bloc `settlement`, la société (classes, foi, peuples, quartiers détruits) | quartiers, rues, murs ; pour un lieu, l'empreinte de son bâtiment et la rue devant | `map_edits` sur la page de la ville |
| **Lieu** | 1 m | le lieu, ou un niveau de donjon | le bâtiment et ses étages | l'empreinte, le bloc `rooms`, la richesse de la ville | pour chaque pièce : ses dimensions, ses sorties et leur mur | `rooms` (le wiki) |
| **Pièce** | 0,5 m | la pièce | la pièce | dimensions et sorties données par le lieu, gabarit, repères demandés | meubles, lumière, positions (ADR 0132, 0133) | `space_plan` |

**Un palier peut manquer.** Un relais, une ferme isolée, un lieu d'aventure pendent d'une case de la contrée sans passer par une ville. Un hameau ou un village est une petite Ville (V5-13 leur donne un plan à leur mesure). **Un niveau de donjon est un Lieu** : le niveau 2 d'une mine est un Lieu de plus sur la même page, relié au niveau 1 par un escalier comme deux lieux d'une ville le sont par une rue ; ses salles sont des Pièces (§32.2 de `specs/histoire-du-monde.md`, ADR 0210). Un lieu sans bâtiment (donjon, place, rue, clairière) n'a pas d'empreinte : ses pièces se disposent librement.

**Les graines.** `deriveSeed(graineDuMonde, palier, identité, bâtisseur)`. L'identité est le numéro de la cellule pour la contrée, l'identifiant de la ville, du lieu (et le rang du niveau), de la pièce.

### 12.3 La contrée

**Le quadrillage.** Un pas d'un kilomètre, posé une fois sur le monde depuis son origine (`kmPerUnit` de la géométrie). La case (i, j) est la même quelle que soit la personne qui demande et la fenêtre ouverte. Une cellule d'Anteau en couvre environ 1 750.

**Le pays d'une ville** est l'ensemble des cellules dont elle est la ville la plus proche. C'est déjà le sens de « contrée » pour la nature (`src/core/nature/reserve.ts`) : la carte de la contrée donne enfin un endroit à ses réserves et à ses cultures. Une cellule appartient à un seul pays.

**La suite des bâtisseurs** (la méthode de Caves of Qud), appliqués dans cet ordre, chacun pur et testable seul. Chacun lit le monde et le résultat des précédents **pour sa cellule**, jamais le tirage fin d'une voisine.

| Rang | Bâtisseur | Lit | Rend | Comment ses bords se raccordent |
|---|---|---|---|---|
| 1 | **Le terrain** | hauteur, biome, température et pluie de la cellule et de ses voisines (`climatDe`) | par case : altitude, pente, humidité | les champs sont interpolés entre les centres des cellules, puis froissés par un bruit qui ne dépend que de la graine du monde et de (i, j) : continus partout |
| 2 | **L'eau** | rivières, côtes et lacs de la géométrie | cases d'eau, rive, gué possible (rivière étroite, pente douce) | le tracé fin d'une rivière ou d'une côte est un déplacement du milieu tiré du numéro du tracé et de son tronçon : le même des deux côtés |
| 3 | **Les voies** | routes de la géométrie, genre simulé du lien (V4-214), `traceDuLien` | cases de route ou de sentier ; pont ou gué là où la voie croise l'eau | comme l'eau, par les deux bouts de chaque segment : deux routes qui se confondent n'en font qu'une |
| 4 | **Le sol** | terrain, eau, climat, `fertiliteDe`, `culturesDuPays`, la part des ruraux qui revient à la cellule | occupation de chaque case : champ, pâture, verger ou vigne, bois, lande, marais, roche, sable, neige | la part de la cellule se calcule sur des données du palier Monde seulement ; le sol sauvage vient du terrain, déjà continu |
| 5 | **Les villages et hameaux** | la part des ruraux, le sol, l'eau, les voies, `ressourcesDe`, `metiersDe` | villages et hameaux posés sur une case, avec leur métier (labour, pêche, mine, bois, élevage, carrière) et leur population | tirés par cellule ; rien ne traverse |
| 6 | **Les chemins** | villages, hameaux, voies, ville | un sentier de chaque hameau au village ou à la voie la plus proche, au moindre coût (pente, bois, marais, eau) | un chemin ne sort d'une cellule que par **la porte** de l'arête commune : un point tiré de la paire de cellules, au passage le plus bas ; elle n'existe que si les deux cellules sont habitées |
| 7 | **Les lieux connus** | relais (V4-214), lieux d'aventure (V4-43), camps de bandes (V4-216), sources magiques, terres perdues, et tout lieu du pays qui a une page | chaque lieu sur une case qui lui convient | un relais est à son kilomètre sur le tracé du lien ; les autres se tirent de leur propre identité |

**L'ordre de préséance sur une case** : une retouche du MJ, puis un lieu qui a une page, puis les bâtisseurs dans l'ordre inverse (7 avant 6, etc.). Un village ne se pose jamais sur une case d'eau ni sur une ville.

**La part des ruraux.** Le pays compte **cinq ruraux pour une personne en ville** (choix maison : cinq personnes sur six vivent de la terre), plafonnés par ce que les cases cultivables peuvent nourrir. Depuis V5-17, ils se répartissent d'après ce que chaque cellule apporte au terroir de la ville (accueil, aire, effort pour l'atteindre ; `specs/histoire-du-monde.md` §35.4), et le pays d'une ville est celui qu'elle atteint au moindre effort : une ville à moitié vide a un pays à moitié en friche. Un monde créé avant garde l'ancien partage (`partagerLesRuraux` : fertilité, distance, voie ou rivière). La population lue est celle de la **carte** (`mapPopulation`), pas celle du jour : une peste ou une guerre qui vide une ville ne déplace pas les villages autour.

**Les cibles de réglage** (choix maison, d'après les ordres de grandeur d'une campagne médiévale ; V5-11 les mesure sur trois contrées d'Anteau).

| Grandeur | Plaine fertile | Collines, forêt | Montagne, toundra | Désert, steppe sèche |
|---|---|---|---|---|
| Villages (150 à 250 âmes) pour mille ruraux | 3 à 5 | 2 à 4 | 1 à 2 | 0 à 2, sur l'eau seulement |
| Hameaux et fermes isolées (20 à 60 âmes) pour mille ruraux | 4 à 8 | 6 à 12 | 10 à 16 | 2 à 6, sur l'eau seulement |
| Cases de champ pour cent ruraux | 1,2 à 2 | 1,5 à 2,5 | 0,5 à 1,5 (fonds de vallée) | 0,3 à 1 (oasis, rive) |
| Cases de pâture pour cent ruraux | 0,5 à 1 | 1 à 2 | 2 à 4 | 2 à 5 (parcours) |
| Part des ruraux à moins de 5 km d'une voie ou d'une eau | 70 % et plus | 60 % et plus | 80 % et plus | 95 % et plus |

Une case de champ nourrit donc de 50 à 80 personnes : un hectare et demi par tête, jachère comprise. Les champs vont d'abord aux cases fertiles près de l'eau et des villages ; les pâtures aux pentes ; le bois reste là où personne ne défriche. Une cellule sans rural garde son sol sauvage : la plupart des cases d'un monde sont vides, et c'est voulu.

**Mesuré (V5-11, Anteau, 31 décembre 2026).** Sur 108 pays habités, 107 tombent dans toutes les cibles ; un pays de plaine manque la proximité de l'eau de peu. Anteau n'a aucun pays surtout montagnard : la montagne se mesure sur ses douze cellules habitées. Le plafond de nourriture coupe 19 millions de ruraux voulus à 14,8. `npm run apercu:contree -- <export> <ville>` dessine une contrée en caractères et donne ses mesures.

**Le budget.** Le tirage d'une cellule : 30 ms au plus sur le conteneur ; une fenêtre (quatre à sept cellules) : 150 ms. Une cellule tirée se garde en mémoire du serveur le temps de la session (une vingtaine au plus), jamais en base. La fenêtre envoyée pèse 20 ko au plus (deux octets par case connue, plus les lieux). Une lecture à l'ouverture du palier, celle de la géométrie comprise (environ 470 ko, lue une fois, jamais par tour) ; rien ensuite.

**Ce que le personnage connaît d'une contrée.** Les cases à moins de 3 km d'un trajet fait : un lien parcouru (déjà gardé par le voyage) ou une marche hors des routes, dont la scène garde la trace en points du quadrillage (400 au plus par pays, comme `streetsWalked`). Les lieux connus par une découverte se montrent comme des points, sans le terrain autour. Rien d'autre n'est stocké : la connaissance se recalcule depuis les traces.

**Quitter la route.** Aller vers un point de la contrée suit le moindre coût sur les cases ; la durée vient du terrain (`src/core/voyage/terrain.ts`) qui domine les cases du trajet. Le voyage tient déjà un terrain par tronçon, et il relit sa vitesse en chemin (météo, détour) : une durée par case demanderait une seconde règle de vitesse. **Codé (V5-11)** : la personne écrit « je pars pour Lormel » ; un village ou un hameau à portée d'une journée (une fenêtre de 60 km) devient une étape du voyage, sa page naît à l'arrivée, à sa place, et la scène garde les cases passées (`contreeWalked`). Les habitats portent un nom de la langue du pays et une identité faite de leur genre et de leur case (`hameau:61:70`).

### 12.4 Du monde à la ville : le site

La contrée rend à la ville ce que son plan ignore aujourd'hui : de quel côté est la mer, par où entre et sort le fleuve, dans quelles directions partent les liens. Le plan de ville le reçoit en entrée (V5-13) au lieu de tirer la côte au hasard. Les portes regardent les voies ; un bourg-pont a son pont.

**Fait (V5-13).** Le site s'écrit une fois sur la page de la ville (`settlement.site` : `sea`, `river`, `roads`, des directions en degrés, 0 au nord), à l'import ou à la naissance de la page. **C'est lui qui choisit le tirage** : une ville sans site garde l'ancien plan au bâtiment près ; une ville qui en a un suit sa carte et sa société. Un réimport doit donc l'écrire, et une ville qui en reçoit un change de plan. Avant cela, ses lieux ont leur place notée dans `settlement.places` (ADR 0222, point 5) : un point en mètres depuis le centre et l'enveloppe du bâtiment. Sous 500 âmes, sans mur ni citadelle, c'est un village.

### 12.5 Les retouches

Un seul type de bloc, `map_edits`, réservé au MJ, pour les trois paliers du haut. Sa forme :

```
{ __v: 1, tirage: <version de tirage du palier>, edits: [ <retouche>, ... ] }   // 400 au plus, 64 ko au plus
<retouche> = { id, palier, op, cible, valeur?, jour, note? }
```

| Palier | Sur quelle page | `op` et `cible` | Ancre |
|---|---|---|---|
| Monde | la fiche du monde | `add`, `remove`, `move`, `rename` une ville, un lien, un lieu ; `paint` le biome ou la hauteur d'un groupe de cellules (200 au plus par retouche) | l'identifiant de la ville ou du lien ; les numéros de cellules |
| Contrée | la page de la ville du pays | `add`, `remove` un village, un hameau, un bois, un pont, un gué, un chemin ; `paint` l'occupation de cases ; `pin` un lieu qui a une page | la case (i, j) du quadrillage |
| Ville | la page de la ville | `pin` un lieu sur un bâtiment ; `add`, `remove` un bâtiment, un mur, une porte | un point en mètres depuis le centre ; le bâtiment est celui qui contient le point, ou le plus proche |

`jour` est le jour de jeu de la retouche : c'est lui qui date une ruine ou une fondation. La liste s'applique dans l'ordre, après le tirage ; retirer une ligne rend le tirage d'origine. L'écriture passe par `canEditEntity` et un schéma Zod. La personne qui joue ne reçoit jamais le bloc : elle reçoit la carte retouchée, filtrée par ce qu'elle connaît.

**Dans le code** (V5-14). Le Monde se range sur la page de la **frise**, qui porte déjà la carte, et non sur une fiche du monde. Les opérations ont leur nom français dans `src/core/schemas/blocks/mapEdits.ts` (`ville-ajouter`, `sol-peindre`, `lieu-epingler`…) ; les règles pures sont dans `src/core/worldgen/retouches/`. L'écran n'envoie qu'une intention, le serveur calcule les valeurs d'après la carte. **La simulation et les écritures lisent la carte tirée (`carte.tire`) ; tout le reste lit la carte retouchée (`carte.map`)** : une retouche ne se mélange donc jamais au tirage. Un bâtiment rasé laisse une parcelle vide, les autres ne bougent pas.

**La version de tirage.** Une constante par palier dans le code. Quand elle monte, une retouche qui ne trouve plus son ancre (un bâtiment à moins de 15 m du point, une case qui existe encore) est rendue comme **orpheline** : la liste des retouches la montre au MJ, qui la repose ou la retire. Elle n'est jamais effacée par le moteur.

**Choix de l'auteur** (1er janvier 2027, ADR 0222, point 9) : la retouche vaut à partir d'aujourd'hui (une ville retirée devient une ruine datée) ; une carte réimportée garde le monde, ses pages et ses retouches.

**Réimporter une carte corrigée** (V5-78 ; `src/core/worldgen/retouches/reimport.ts`, `src/server/services/reimportDeLaCarte.ts`). À la table seulement : une partie solo est refusée.

- **Reconnaître.** Une ville se reconnaît à son identifiant d'Azgaar, et à son nom ou à sa place (à 10 km près). Sous la moitié, c'est une autre carte : refusée. Un monde généré sans Azgaar l'est donc aussi.
- **La terre** vient du fichier : le dessin, les frontières, la place des villes, et la longueur des chemins. Une ville ne relit son biome, son climat, sa rive et sa terre que si son endroit a changé : ailleurs, l'histoire a pu changer son climat. Un État dont la capitale est effacée garde ses terres.
- **Les villes tirées** restent les mêmes et dans le même ordre : la simulation range ses états par rang. Une ville neuve, renommée ou effacée est une retouche du Monde, datée du jour, dont l'identifiant commence par `carte-` : réimporter le même fichier ne fait rien deux fois. Elles passent avant celles du MJ, qui l'emportent. Une ville déplacée n'a pas de retouche : sa place est celle de la carte.
- **Les liens de la simulation** ne naissent ni ne disparaissent ; les chemins du voyage suivent le fichier.
- **Les pages** : le nom suit s'il est resté celui d'avant, une ville effacée n'a plus d'habitants, et le `site` d'une ville qui en a un se relit si l'eau ou les voies autour d'elle ont changé. Rien d'autre.
- **Annuler** : la carte d'avant est gardée dans `map_backup`, pour la dernière correction seulement. Ce que l'histoire et le MJ ont fait depuis reste.

### 12.6 Du bâtiment aux pièces : l'emboîtement

**Ce qui existe** (lu dans le code le 31 décembre). `batimentsDesLieux` donne un bâtiment du plan à chaque lieu qui a une page, d'après le genre du quartier, sans regarder sa taille (sauf le temple, qui prend le plus grand). `drawSpacePlan` tire les dimensions d'une pièce dans la fourchette de son gabarit, sans connaître le bâtiment. **Les deux ne se parlent pas.** Le bâtiment médian fait 60 m² ; la seule salle commune d'une auberge en fait de 48 à 192 : une auberge de cinq pièces ne tient pas dans sa maison. Le bloc `rooms` ne dit ni l'étage d'une pièce, ni ses voisines.

**La règle.**

1. **Le besoin** d'un lieu : la somme des surfaces minimales de ses pièces fermées (le bas de la fourchette de leur gabarit), plus 15 % pour les murs et les passages au sol, et 60 % sur l'ensemble : des pièces ne pavent jamais tout un étage (mesuré sur Anteau).
2. **Le choix du bâtiment** : dans les quartiers voulus, d'abord ceux dont la surface, comptée sur trois étages au plus, couvre le besoin et dont le rectangle loge la salle ; à défaut le plus grand libre. L'ordre de création des pages reste la règle entre deux lieux.
3. **L'enveloppe** : le rectangle orienté qui tient dans l'empreinte. Le nombre d'étages est le besoin divisé par sa surface, de un à trois ; une cave s'y ajoute si le bloc en nomme une.
4. **La découpe** : la pièce ouverte au public (salle commune, nef, boutique) au rez-de-chaussée, côté rue ; les autres se posent une par une, dans l'ordre de la page, dans le plus petit reste qui leur suffit : une pièce ajoutée en cours de partie ne déplace jamais celles qu'on a visitées (V5-13 ; l'idée d'abord, des tranches alternées, redistribuait tout l'étage). Chaque pièce reçoit ainsi une largeur et une profondeur, **données** à `drawSpacePlan` au lieu d'être tirées.
5. **Les sorties** : deux pièces mitoyennes ont leur porte sur leur mur commun ; l'escalier relie deux étages ; la sortie « dehors » est sur le côté de la rue (`rueDevant`). La prose ne parle toujours pas d'une porte que le plan n'a pas.
6. **Quand ça ne tient pas** (un lieu trop grand pour toute maison de la ville) : les dimensions retombent dans la fourchette du gabarit, et le plan du lieu se dessine en schéma, hors échelle. Le tirage n'échoue jamais.
7. **Le wiki l'emporte** : deux champs facultatifs d'une pièce, `floor` (l'étage) et `next_to` (ses voisines), sans changer `__v`, disent ce que la découpe ne doit pas deviner.
8. **Les pièces déjà retouchées** : un `space_plan` écrit sous l'ancien tirage garde l'ancien tirage pour ses pièces (champ `tirage`, absent : 1). Une retouche n'est jamais déplacée par un changement de règle.

Une cour, un jardin, une écurie ouverte (`exposure` hors de `indoor`) sont hors de l'enveloppe, sur la parcelle.

### 12.7 L'écran

Esquisses : `/mnt/project-files/carte-paliers/esquisses.html`. Prises (autonomie du 27 décembre, à corriger par l'auteur) : **A** pour le parcours, **R1** pour les retouches.

- **Le fil d'Ariane** en haut de l'onglet Carte nomme les lieux, pas les paliers : « Anteau › Pays de Paignter › Paignter › Le Cerf d'Or › Salle commune ». Toucher un cran remonte. Un palier qui manque n'a pas de cran ; un palier inconnu du personnage non plus.
- **Descendre** : toucher une chose qui s'ouvre (une ville, un village, un bâtiment connu, une pièce), ou la molette vers l'avant sous le curseur. **Remonter** : le fil, ou la molette vers l'arrière. « Où je suis » ramène d'un geste au palier le plus fin où se tient le personnage.
- Le plan de la pièce quitte son onglet à part : c'est le dernier cran du même écran. `PlanDeLaPiece` et `PlanDeVille` restent les composants ; seul le cadre change.
- **Les retouches du MJ** sont la forme « le geste sur le plan » (`specs/grammaire-des-mecaniques.md` §2.3) : la `BarreDuPlan` gagne un outil **Carte** (MJ), dont les pinceaux dépendent du palier ; le mode de pose est le même (`BandeauDePose`, « Annuler » à gauche, « Valider » à droite) ; la liste des retouches du palier s'ouvre dans un volet, une ligne par retouche, avec « Retirer » et, pour une orpheline, « Reposer ». Aucune forme nouvelle.

### 12.8 Ce qu'on prend aux générateurs de watabou

Regardés le 31 décembre (watabou.github.io et sa foire aux questions). Les cartes qu'ils produisent sont libres d'emploi ; leur code est fermé, sauf l'ancienne version de City que nous avons portée. On n'embarque rien. Ce qu'on en retient :

| Générateur | Notre palier | Ce qu'on retient pour qui |
|---|---|---|
| Realm (Perilous Shores) | Contrée | V5-11 : peu de genres de sol, lisibles d'un coup d'œil ; des noms posés sur les lieux, pas sur les cases ; les voies dessinées après le sol. Son rendu sert de référence au dessin de la contrée (V5-12) |
| Village | Ville, petite | V5-13 : un village est une rue, ou un carrefour, bordé de maisons avec leur parcelle derrière, puis les champs en lanières ; pas de quartiers, pas de mur |
| City (la version en ligne) | Ville | V5-13 : la rivière qui coupe la ville avec ses ponts, les quais d'un port, les faubourgs le long des routes qui sortent : ce que notre portage n'a pas |
| Cave/Glade | Lieu sans bâtiment | un contour irrégulier autour de salles posées librement ; pour les lieux d'aventure naturels |
| Dungeon (One Page Dungeon) | Lieu (niveau) et Pièces | des salles rectangulaires sur une trame, reliées par des portes, une note par salle : c'est la forme de nos niveaux (ADR 0210) |
| Dwelling | Lieu avec bâtiment | la découpe d'une empreinte en pièces, étage par étage, avec un escalier : la méthode du §12.6 |

**Importer leurs fichiers ?** City exporte un GeoJSON et Realm un JSON depuis peu. Pour City et Village, non : notre plan est une fonction de la fiche de la ville, et un plan importé serait une seule retouche géante, sans lien avec le site ni la société ; l'export de City est de plus incomplet (ni tours ni portes, les bâtiments en un seul objet, d'après les retours sur sa page). Pour Dungeon, oui, un petit ticket (V5-63, fait) : des salles et des portes se rangent telles quelles dans un bloc `rooms`, qui est du wiki et l'emporte donc sur tout tirage. Son format a été lu sur neuf fichiers réels (version 1.2.7) : des rectangles en cases, chaque passage étant une case à lui, des notes placées par un point.

**`maphub`** (voluminor, MPL-2.0, regardé le 31 décembre : 28 commits, JavaScript, Vite et Vitest, sérialisation en protobuf). Ce n'est pas une réécriture : son LISEZMOI dit partir de la version web en JavaScript publiée par watabou, donc du code compilé d'outils dont la source n'a jamais été ouverte, puis le modifier. La licence posée dessus ne peut pas couvrir ce code. On n'en reprend rien, et la question d'une dépendance ne se pose pas. Limite : le dossier `src/js` n'a pas été lu fichier par fichier.
