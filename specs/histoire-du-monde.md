# Spécification — Le moteur d'histoire du monde

**Statut :** choix de l'auteur faits le 7 décembre 2026 (§2 : A, c, 2) ; détail à valider à la relecture (V3.2-185). Décision d'architecture : [ADR 0137](../docs/adr/0137-un-moteur-d-histoire-a-couches.md).
**Lien :** prolonge `specs/generation-du-monde.md` §9 (couches 1 à 3 déjà construites) et l'ADR 0135 (le monde vit pendant l'absence). Respecte l'[ADR 0104](../docs/adr/0104-le-cap-du-mode-solo.md) §7 : la **méthode** de Dwarf Fortress, pas son contenu.

---

## 0. Pourquoi

Demande de l'auteur (7 décembre, fil « Régler l'âge, le calendrier et l'âge du monde ») : « Il faut vraiment qu'il y ait un moteur qui simule l'histoire : la montée, la descente, l'économie, la guerre, la migration, l'émigration, la température, les catastrophes naturelles. » L'âge du monde, de 300 à 2 000 ans, se règle au curseur (V3.2-184) ; la simulation doit **vraiment** couvrir toute cette durée.

## 1. Ce que fait le simulateur aujourd'hui (audit du 7 décembre)

Mesuré sur la carte Anteau (681 villes, 779 routes, 9 États), `simulateHistory` dans `src/core/worldgen/history/simulate.ts` :

| Âge du monde | Temps de calcul | Fondations gardées | Guerres | Fins de règne gardées | Événements écartés |
|---|---|---|---|---|---|
| 300 ans | 7 ms | 446 sur 681 | 54 | 0 | 339 |
| 2 000 ans | 12 ms | 206 sur 681 | 294 | 0 | 1 216 |

Ce que cela veut dire :

- **La durée compte, mais seulement pour le nombre de guerres.** Une paire d'États voisins entre en guerre une année sur quatre-vingts, quelle que soit la situation. 2 000 ans donnent six fois plus de guerres que 300.
- **Aucune guerre n'a d'effet.** Pas de vainqueur dans la chronique, pas de frontière déplacée, pas de ville prise, pas de mort. Seule la couche 3 (`lineages.ts`) tire une issue après coup pour rendre une usurpation plus probable.
- **Rien ne monte ni ne descend.** Les États naissent au début et vivent tous jusqu'au présent ; aucun ne disparaît, aucun ne se fragmente. Les populations ne bougent pas : chaque ville a, de sa fondation au présent, la population que la carte lui donne aujourd'hui.
- **Pas d'économie, de climat, de catastrophe, de migration, d'épidémie, de famine.**
- **Le plafond de 500 événements mange l'histoire.** À 2 000 ans, il écarte toutes les fins de règne et deux tiers des fondations de villes : la frise d'un monde ancien est *plus pauvre* que celle d'un monde jeune.
- **Les tirages s'enchaînent dans un seul générateur.** Ajouter une couche décale tous les tirages qui suivent : chaque ajout change toutes les chroniques existantes.
- **Le calcul est presque gratuit.** 12 ms pour 2 000 ans : il y a de la marge pour un vrai moteur.

Ce qui existe et se garde : le monde abstrait (`world.ts`), l'import Azgaar (`azgaar/import.ts`), les maisons et usurpations (`lineages.ts`), le tamis des rancunes (`siftGrudges`, V3.2-115), l'écriture en frise (`timeline.ts`), la vie après le présent (`apres.ts`, `guerresApres.ts`, ADR 0135).

Ce que la carte Azgaar contient déjà et que l'import ne lit pas encore : la température et les précipitations de chaque cellule, l'altitude, les fleuves, les côtes, les volcans et autres repères (`markers`), les provinces, les religions, les biens et leur rendement par biome (`goods`), les marchés et leurs prix, la diplomatie entre États (allié, méfiant, ennemi), les armées, les zones de conflit et de révolte en cours (`zones`).

## 2. Les choix de l'auteur

| N° | Question | Options | Recommandation |
|---|---|---|---|
| H1 | Que devient le présent de la carte ? | **A.** Le passé est libre, le présent est tenu : les frontières bougent, des royaumes naissent et meurent, mais la simulation aboutit aux États et aux villes de la carte. **B.** Le monde est libre : la simulation redessine les États sur le relief d'Azgaar, la carte ne garde que le terrain et les villes. **C.** À rebours : on part du présent et on remonte le temps. | **A** : la carte que l'auteur a faite reste vraie, et l'histoire a quand même ses conquêtes, ses effondrements et ses ruines. **Choisi par l'auteur le 7 décembre.** |
| H2 | Que reçoit le wiki ? | **a.** La frise seule. **b.** La frise, une section « Histoire » (MJ) sur les pages des États et des villes, et des pages pour les royaumes disparus et les ruines, nées à la découverte. **c.** b, plus des figures (généraux, héros, fondateurs) avec leur page. | **b** : les ruines et les royaumes disparus sont les meilleures accroches d'aventure ; les figures attendent la couche 4. L'auteur a choisi **c** le 7 décembre : les figures aussi (V3.2-200). |
| H3 | Le moteur tourne-t-il après le présent ? | **1.** Seulement pendant l'absence entre deux personnages (comme aujourd'hui). **2.** Aussi en cours de partie : à chaque année de jeu écoulée, le même moteur fait passer un an au monde. | **2** : un seul moteur pour le passé, l'absence et la partie ; le monde ne se fige pas. **Choisi par l'auteur le 7 décembre.** |

La suite de la spec décrit les options choisies par l'auteur (A, c, 2).

## 3. Les principes

1. **La méthode de Dwarf Fortress** : on fait passer les années une à une sur un monde fait de groupes (villes, États, peuples), jamais d'individus ; chaque année produit des événements datés ; à la fin, un **tamis** choisit ce qui mérite d'être raconté. Le contenu (races, mégabêtes, noms) n'est pas repris.
2. **Les faits d'abord, l'explication après** (Caves of Qud, déjà dans §9.1 de la génération du monde). Le moteur produit des faits chiffrés et leurs causes structurées (« famine, parce que trois mauvaises récoltes ») ; l'IA peut rédiger la prose d'une page, jamais décider d'un fait (règles 8 et 9).
3. **Pur et déterministe** (règle 19). Même carte, même graine, même âge du monde : même histoire, au chiffre près.
4. **Une graine par couche et par année** : `deriveSeed(seed, "history:<couche>", année)`. Ajouter ou retoucher une couche ne décale pas les tirages des autres.
5. **Aucune carte particulière** : le moteur lit le monde abstrait, jamais l'export d'Azgaar. Un monde écrit à la main (cinq villes) doit tourner aussi.
6. **Des causes, pas des dés nus.** Une guerre éclate parce que le rapport de force, une rancune ou une disette la rendent probable ; une ville se vide parce qu'on y meurt de faim ou qu'on la fuit. Le hasard choisit *parmi* ce que la situation rend plausible.
7. **La durée compte vraiment** : 2 000 ans, c'est 2 000 pas de simulation ; un monde ancien a plus de ruines, plus de royaumes disparus, plus de peuples mêlés qu'un monde jeune.

## 4. L'état du monde simulé

Ce que le moteur fait évoluer, année après année (`src/core/worldgen/history/sim/etat.ts`) :

| Objet | Ce qu'il porte |
|---|---|
| **Région** (une province d'Azgaar, sinon chaque ville seule) | température et précipitations moyennes, altitude, biome dominant ; anomalie climatique de l'année ; récolte de l'année (indice, 1 = normale) |
| **Ville** (un `WorldSite`, plus les ruines et les villes disparues) | population, peuples présents (parts), réserves de nourriture, richesse, maître (État ou libre), fondée / ruinée (années), fleuve, côte, port, murailles, mœurs (§14) |
| **État** | capitale, villes, trésor, stabilité (0 à 1), armée, maison régnante (couche 2), relations avec chaque autre État (de −1, ennemi, à 1, allié), rancunes (villes perdues, défaites), naissance / mort |
| **Peuple** (culture) | foyer d'origine, expansion, parts dans chaque ville, mœurs de départ (§14) |
| **Fléau en cours** | épidémie, guerre, famine : où, depuis quand, quelle force |

Tout tient en tableaux numériques : 700 villes × 2 000 ans, c'est 1,4 million de mises à jour, quelques centaines de millisecondes en TypeScript (§9).

## 5. Les couches, dans l'ordre de chaque année

Chaque année, les couches passent dans cet ordre ; chacune lit ce que les précédentes ont écrit cette année-là. L'ordre exact, qui fait passer les catastrophes avant les récoltes, est fixé au §12.1.

### 5.1 Le climat

- Chaque région part de la température et des précipitations de la carte (moyenne de ses cellules).
- Une **anomalie globale** évolue lentement (marche aléatoire qui revient vers zéro) : des siècles plus froids, des siècles plus doux, un « petit âge glaciaire » possible sur un monde de plus de 800 ans.
- Une **anomalie régionale** s'y ajoute, plus rapide : des sécheresses de deux à six ans, des étés pourris.
- Un **volcan** de la carte (repère `volcanoes`) peut entrer en éruption : rare (une fois tous les deux à cinq siècles par volcan), il refroidit le monde un à trois ans et ruine les récoltes alentour.
- Le climat **du présent** (l'anomalie de la dernière année) passe à la météo du jeu (`specs/meteo.md`) : un monde sorti d'un siècle froid a des hivers plus rudes.

### 5.2 Les récoltes et la nourriture

- La récolte d'une région dépend de son biome (ce qu'il nourrit, d'après la table des biomes et les rendements des biens d'Azgaar quand la carte les donne) et de l'écart de l'année au climat qui lui convient.
- Chaque ville produit selon sa région et sa taille, mange selon sa population, stocke le surplus (les réserves s'usent) et commerce le reste (§5.5).
- **La famine** : réserves vides et commerce coupé. Elle tue (2 à 15 % selon sa durée), pousse au départ (§5.4) et fait tomber la stabilité de l'État.

### 5.3 Les catastrophes

Chaque catastrophe a sa fréquence de base, ses conditions et ses effets ; aucune ne tombe hors de ses conditions.

| Catastrophe | Conditions | Effets |
|---|---|---|
| Crue | ville sur un fleuve ; année très pluvieuse | morts, réserves perdues, parfois quartier détruit |
| Séisme | relief marqué ou volcan proche | morts, murailles abattues, richesse perdue |
| Éruption | volcan de la carte | ville proche ruinée ou désertée ; hiver volcanique (§5.1) |
| Incendie | grande ville, été sec | richesse perdue, rarement des morts |
| Épidémie | ville dense, reliée par des routes fréquentées | 10 à 25 % de morts ; **voyage par les routes** et les ports, d'année en année, et s'éteint |
| Sauterelles, sécheresse | biomes chauds et secs | récolte détruite |
| Tempête, raz-de-marée | ville côtière | morts, port endommagé |

### 5.4 La population et les migrations

- **Croissance** : une ville bien nourrie grandit (0,2 à 0,6 % par an), jusqu'à ce que sa région et son commerce ne la nourrissent plus.
- **Les départs** : famine, guerre, épidémie, oppression (stabilité basse) poussent les gens à partir ; ils vont vers les villes reliées, d'autant plus volontiers qu'elles sont proches, prospères et en paix. Des réfugiés suivent chaque guerre.
- **Les peuples se mêlent** : les migrants emportent leur peuple ; une ville garde les parts de chaque peuple, et une ville frontalière de 2 000 ans n'a plus le peuple de ses fondateurs seul.
- **Les fondations** : des colons fondent une ville là où la carte en met une et qu'elle n'existe pas encore (§6). D'autres fondent des villes que la carte ne connaît pas, sur une cellule habitable libre : si elles ne survivent pas jusqu'au présent, elles deviennent des **ruines**.
- **Les ruines** : une ville sous un seuil (cent âmes) est désertée. Elle garde son nom, sa date de fondation, sa date d'abandon, sa cause, et l'État qui la tenait.

### 5.5 L'économie

- **La richesse** d'une ville suit ce qu'elle produit (biens de sa région, d'après les rendements d'Azgaar quand la carte les donne) et ce qui passe par elle.
- **Le commerce** suit les routes : chaque lien porte un volume d'échange qui croît avec la taille des deux villes et décroît avec la distance (modèle gravitaire). La guerre et l'embargo le coupent ; la paix et l'alliance le rouvrent. Un port relie par la mer. L'embargo est celui des relations (V4-289) : sous −0,5, un État ne laisse plus rien passer vers l'autre ; il survit donc à la guerre le temps que la rancune retombe.
- **Le trésor d'un État** vient de l'impôt sur ses villes ; il paie l'armée et absorbe les crises. Un trésor vide fait tomber la stabilité.
- **Âges d'or et crises** : quand la richesse d'un État dépasse nettement sa moyenne du siècle (ou s'effondre), le tamis le raconte.
- La richesse du présent alimente le bloc `settlement` (`wealth`) et les prix des marchés (`specs/vie-du-monde.md`).

### 5.6 La politique et la guerre

- **La stabilité** d'un État monte avec la paix, la prospérité, une succession sans heurt, l'unité de peuple ; elle baisse avec la famine, la défaite, l'épidémie, le trésor vide, les villes d'un autre peuple, l'éloignement de la capitale.
- **La guerre éclate** entre États voisins quand elle paraît rentable ou nécessaire : rapport de force favorable, rancune (ville perdue, défaite récente), disette chez l'un et grenier chez l'autre, relations hostiles, expansionnisme de l'État (lu dans la carte), convoitise d'une denrée altérée que le voisin tient et que l'attaquant n'a pas (cause `convoitise`, avec la ville, V4-103). Une alliance entraîne l'allié.
- **La guerre se joue année par année** : chaque camp lève une armée selon sa population et son trésor ; les pertes, la lassitude et le pillage des villes frontalières s'accumulent ; un siège peut prendre une ville. La paix se signe quand un camp s'épuise.
- **La paix a des effets** : villes cédées (frontières qui bougent), tribut, vassalité, rancune durable chez le perdant. La défaite rend l'usurpation plus probable (couche 3 existante).
- **Les révoltes et sécessions** : une région lointaine, d'un autre peuple, dans un État instable, peut se soulever. Une révolte réussie fonde un nouvel État (nom tiré du peuple de la région).
- **L'effondrement** : un État qui perd sa capitale sans relève, ou dont la stabilité reste au plus bas, se fragmente ou disparaît ; ses villes passent à ses voisins ou deviennent libres. Un **royaume disparu** garde son nom, ses dates, sa dernière maison, ses villes et sa plus grande étendue.
- **Les relations** entre États évoluent : guerres, alliances, mariages de maisons (couche 2), commerce. Celles du présent rejoignent la diplomatie de la carte (§6).

### 5.7 Les figures et les maisons (couches 2 et 3, existantes)

`lineages.ts` reste la source des maisons, des souverains, des usurpations et des exils. Il lit désormais les vrais vainqueurs et vaincus des guerres (§5.6) au lieu de les tirer après coup, et les nouveaux États (sécessions) fondent leur maison.

Au-delà des souverains (option c, V3.2-200), le moteur fait naître des **figures** quand un événement en appelle une : le général qui gagne ou perd une bataille décisive, le chef d'une révolte, le fondateur d'une ville ou d'un État, le héros ou le saint d'une catastrophe, le meneur d'une migration. Une figure a un nom (tiré de son peuple), une maison quand elle en a une, ses dates, les événements où elle paraît ; on ne simule jamais sa vie au jour le jour (méthode de Dwarf Fortress : des figures historiques, pas des individus simulés). Le tamis garde les plus marquantes.

### 5.8 Plus tard : religions, légendes, artefacts (couche 4)

Les schismes de cette première version sont remplacés par la vie des courants (§25, V4-52).

Les religions d'Azgaar se répandent avec les peuples et les conquêtes, se divisent (schismes) ; les faits les plus marquants deviennent des légendes, certains objets des artefacts. Un ticket à part (V3.2-199), après les autres.

## 6. Tenir le présent (option A)

La carte dit ce qu'est le monde **au présent** : ses États, leurs villes, leurs capitales, la population de chaque ville, leurs guerres récentes. Le moteur doit y aboutir exactement, sans tricher sur le passé.

- **Avant la convergence** (les 85 premiers pour cent de la durée, au moins 30 ans gardés pour elle) : la simulation est libre. Des États qui n'existent pas au présent peuvent naître, conquérir, mourir ; ceux du présent peuvent ne pas encore exister.
- **Pendant la convergence**, le moteur oriente le hasard sans le supprimer :
  - une guerre entre deux États tourne plus souvent à l'avantage de celui qui tient, au présent, les villes disputées ;
  - un État du présent qui n'existe pas encore naît d'une sécession ou d'une colonie dans ses futures villes ;
  - un État qui n'existe pas au présent s'affaiblit (stabilité poussée vers le bas) jusqu'à tomber ;
  - la population de chaque ville est tirée vers celle de la carte ;
  - les guerres de la carte (`pack.events`) sont imposées à leurs dates, leurs camps et leurs issues.
- **Le règlement final** : ce qui ne s'est pas réglé tout seul se règle par des événements explicites et datés dans les dernières années (« traité de … : la ville passe à … », « la ville de … se donne à … », « … proclame son indépendance »). Le présent est alors exactement celui de la carte, et chaque écart a une cause écrite dans la frise.
- **Les villes du présent** existent toutes à la fin ; une ville de la carte peut avoir été fondée, ruinée, puis refondée.

## 7. Ce que l'histoire nourrit

### 7.1 Le tamis et la frise

Chaque événement reçoit une **importance** (morts, villes touchées, rang des États, durée, nouveauté). Le tamis choisit ce qui part dans la frise du monde (`world_timeline`, ADR 0048), en garantissant une **couverture par siècle** : chaque siècle a ses événements, même un siècle calme ; un monde de 2 000 ans n'est plus réduit à ses guerres.

- Nouveaux genres d'entrée : catastrophe, épidémie, famine, migration, économie, révolte, sécession, chute d'un royaume, ville prise, ville ruinée, traité, climat.
- Le plafond est mesuré, pas fixé d'avance : la cible est de 1 500 entrées pour 2 000 ans (environ 400 Ko par monde, `docs/QUOTAS.md` : chaque partie copie son monde, ADR 0126). V3.2-193 le mesure et le fixe.
- Tout reste réservé au MJ (brouillard, ADR 0104 §3) : la personne qui joue apprend l'histoire en jouant.

### 7.2 Le résumé dans le monde généré

Le bloc `generated_world` (MJ seulement) garde, en compact :

- pour chaque ville : fondation, maîtres successifs (année, État), population la plus haute et son année, abandon et refondation, catastrophes subies, peuples présents ;
- pour chaque État, présent ou disparu : naissance, mort, cause, plus grande étendue, capitales successives ;
- le climat du présent (anomalie, tendance du dernier siècle) ;
- les ruines : nom, position (cellule de la carte), fondation, abandon, cause.

*Fait (V3.2-193)* : `zHistorySummary` (`src/core/schemas/blocks/historySummary.ts`), en tableaux, ≈ 148 Ko pour Anteau à 2 000 ans ; il garde aussi les rancunes d'États au présent pour le tamis des rancunes.

Le détail complet n'est pas stocké : il se **recalcule** à l'identique depuis la graine (§3, principe 3), par exemple pour un futur écran « Légendes ».

### 7.3 Le wiki (option b)

- **Les pages d'États et de villes** reçoivent une section « Histoire » réservée au MJ : les faits du tamis qui les concernent, en liste datée. L'IA peut la rédiger en prose sur demande du MJ (une proposition, règle 9), sans rien ajouter.
- **Les royaumes disparus** ont leur page (type faction, bloc `timeline`), créée à la découverte : la première fois qu'un PNJ, une ruine ou un livre les nomme.
- **Les ruines** naissent à la découverte comme les lieux de la carte (V3.2-155) : quand le personnage passe à portée ou qu'on les nomme. Une ruine est un lieu avec son histoire ; c'est une accroche de donjon.

- **Les figures** (option c) ont leur page de personnage (bloc `character` avec naissance et mort, liens `relations` vers leur maison, leur État, leurs batailles), réservée au MJ et créée à la découverte, comme les royaumes disparus. Une figure encore vivante au présent devient un PNJ de la ville où elle vit.

### 7.4 La carte

- Les frontières du présent restent celles de la carte (option A).
- Les ruines deviennent des repères, visibles une fois découvertes (calques, V3.2-143).
- Plus tard, un curseur « la carte à une date » redessine les frontières d'une année passée, d'après les maîtres successifs de chaque ville (V3.2-198, esquisses d'abord).

### 7.5 Le présent du jeu

Le dernier état de la simulation alimente la partie :

- la **richesse** et la **stabilité** d'une ville règlent les événements de la ville et de la semaine (V3.2-34, V3.2-35) et les rumeurs ;
- une **famine**, une **épidémie**, une **guerre** récentes ou en cours deviennent des rumeurs, des réfugiés, des prix plus hauts, des quêtes possibles ;
- les **peuples présents** d'une ville règlent ceux des occupants tirés (`materializeOccupants`) ;
- les **rancunes** (villes perdues, royaumes déchus, maisons en exil) nourrissent le tamis des intrigues (`siftGrudges`) ;
- le **climat** du présent règle la météo.

## 8. Après le présent (option 2)

Le même pas annuel sert après le présent, mais sans convergence : le présent n'est plus fixé.

- **Pendant l'absence** (ADR 0135) : il remplace `guerresApres.ts` et la partie « villes » de `soloAnnees.ts`. Les règnes (`apres.ts`) restent tels quels, branchés sur la couche 2.
- **En cours de partie** : chaque fois que l'horloge de la scène franchit une année du calendrier, le moteur fait passer un an au monde de la partie, depuis l'état gardé dans `generated_world`. Le résultat s'écrit en une fois (frise, monde généré, pages des villes connues), comme pour l'absence.
- **Le rattrapage à l'arrivée dans une ville** (demande de l'auteur, 7 décembre) : loin du personnage, le monde n'avance qu'à l'année. Quand le personnage arrive dans une ville, le moteur la rattrape **à la saison**, de la date de sa dernière simulation jusqu'au jour de l'arrivée : sa population, ses réserves et ses prix, une famine qui commence, une épidémie qui arrive par la route, une crue, un incendie, des réfugiés. C'est le brouillard de guerre de la simulation : détaillé là où est le personnage, grossier ailleurs (même principe que le rattrapage hebdomadaire de la vie du monde, `specs/vie-du-monde.md` §2, principe 4).
  - Seules les couches locales se rattrapent (climat de la région, récoltes, catastrophes, population et migrations de la ville). Les faits du monde (guerres, frontières, règnes) restent annuels ; le rattrapage les lit, il ne les décide pas.
  - Graine par ville, par couche et par saison : revenir dans la ville ne retire rien, et la même arrivée donne le même résultat.
  - Les villes voisines (V4-286) : celles à trois jours de route, dix au plus, rattrapent au même pas que la ville du personnage, saison par saison pour toutes ; on n'arrive pas dans une ville qui n'a pas vécu la saison qu'on vient de traverser à côté.
  - Pas de contradiction : quand l'année suivante passe pour le monde, elle part de ce que le rattrapage a déjà écrit pour cette ville, sans le retirer ; la date de dernière simulation de chaque ville est gardée dans `generated_world`.
  - Ce qui a changé depuis la dernière visite passe au récit de l'arrivée (« la ville a doublé depuis ton dernier passage », « on enterre encore les morts de la fièvre »), dans la limite de ce que le personnage peut voir ou entendre.
- Ce qui a été simulé après le présent est public quand le personnage peut l'avoir appris (une guerre, un avènement), réservé au MJ sinon.


## 9. Où il tourne, et combien il coûte

- **Dans le navigateur, dans un Web Worker**, au moment de l'import d'une carte ou de la création d'une partie, avec une barre d'avancement ; puis une action serveur validée par Zod écrit le résultat en une fois (ADR 0109, G3). Jamais dans une route : une fonction gratuite est coupée trop tôt.
- **Budget** : il se compte en **étalons**, le temps d'un petit travail fixe (`sim/coherence/etalon.ts`), parce que la même histoire prend trois fois plus de temps sur un portable sur batterie que dans un conteneur. 2 000 ans sur Anteau : **45 étalons** au plus (§12.9). Mesuré sur la Surface de l'auteur, sur batterie (V4-264) : 16 s aux réglages simples, 45 s avec tous les réglages de l'histoire vivants, derrière une barre d'avancement. En cours de partie, une année passe en 0,3 s et une saison en 0,1 s : cela tient dans une route.
- **Le langage reste TypeScript** : le moteur est pur, testé, partagé entre le navigateur, le serveur et les scripts. Si le budget n'est pas tenu, on passe l'état en tableaux typés (`Float64Array`) avant d'envisager autre chose ; Rust ou WebAssembly ajouteraient une chaîne d'outils pour un gain dont on n'a pas besoin (la couche 1 tourne en 12 ms).
- **En base** : la frise (1 300 entrées au plus depuis la mesure de V3.2-193) et le résumé compact. Aucune table nouvelle n'est prévue : tout vit dans les blocs existants (`timeline`, `generated_world`). Si la mesure de V3.2-193 dit le contraire, une migration sera proposée, avec son SQL complet.
- **Aperçu** : `npm run apercu:histoire` affiche, siècle par siècle, les populations, les États vivants, les guerres, les catastrophes et les migrations, pour régler les fréquences à l'œil.

## 10. Questions ouvertes

- Les fréquences (guerres, épidémies, éruptions) se règlent à l'aperçu, sur Anteau et sur le monde d'essai ; un monde de 2 000 ans doit sembler ancien sans être un charnier permanent.
- Une ville que la carte met au présent mais que la simulation a ruinée trop tard pour la refonder : on la garde refondée dans les dernières années (« refondée en … »), jamais absente.
- La densité des ruines (combien par région) : réglée pour que chaque région explorée en ait une ou deux, sans saturer la carte.

## 11. Les tickets

Dans `docs/backlog-v3.2/20-histoire-du-monde/`, V3.2-185 à 201. L'ordre : 185 (cette spec), 186 (le noyau), puis 187 à 191 (les couches), 192 (tenir le présent), 193 (tamis et frise), 194 et 195 (wiki et présent du jeu), 196 (après le présent), 201 (le rattrapage à l'arrivée dans une ville), 197 (le calcul dans un Web Worker), 198 (frise filtrée et carte à une date), 199 (couche 4), 200 (les figures, après 191 et 194).

## 12. Lignes directrices de construction (Fable, 7 décembre)

Ces règles valent pour toutes les couches (V3.2-187 à 201). Chaque ticket porte en plus ses propres lignes directrices : formules de départ, champs d'état, pièges, cibles de réglage. Elles sont écrites pour qu'on puisse coder une couche sans avoir à la concevoir. Une formule donnée ici est un **point de départ** ; une cible de réglage (§12.8) est un **engagement**.

### 12.1 L'ordre des couches

`climat → terres (§17) → catastrophes → recoltes → population → nature → economie → politique → regnes`, puis les guerres, les religions, les mœurs (§14), les réponses aux crises (§15), les violences (§24), la servitude (§13.6), la société (§27), les courants religieux (§25), puis la convergence (§6) qui corrige en fin d'année. La nature (gibier, prédateurs) est décrite dans `specs/faune-et-flore.md` §6. Les catastrophes passent **avant** les récoltes (et non après, comme le laissait croire l'ordre des §5.2 et §5.3) : une nuée de sauterelles ou une crue doit pouvoir abîmer la récolte de l'année. Chaque couche lit ce que les précédentes ont écrit la même année, et ce que les suivantes ont écrit l'année d'avant. Aucune couche n'appelle une autre couche : elles ne se parlent que par l'état.

### 12.2 L'état

- **Des indices, pas des recherches.** À l'initialisation, chaque ville, région, État et peuple reçoit un indice (son rang par identifiant trié). L'état porte des tableaux indexés (`pop[i]`, `stock[i]`, `maitre[i]`…) ; les voisinages (villes reliées, villes d'une région, villes d'un volcan) sont des tableaux d'indices calculés une fois dans le contexte.
- **Rien n'est alloué ni trié dans le pas annuel** : pas de `new Map`, de `new Set`, de `filter`, de `sort` ni de `[...]` par année. Le brouillon de V3.2-187 le faisait : la couche coûtait 500 ms à elle seule.
- **L'état se sérialise tel quel** : des nombres, des tableaux de nombres, des objets plats. Pas de `Map` ni de `Set` dans `WorldSimState`. C'est ce qui permettra de le garder dans `generated_world` et de reprendre le pas après le présent (V3.2-196) ; son schéma Zod versionné (`zSimSnapshot`, champ `__v`) est écrit par V3.2-196, mais chaque couche tient son morceau d'état prêt pour lui.
- **Les fléaux qui durent vivent dans l'état** (sécheresse, famine, épidémie, guerre, âge froid) : où, depuis quand, quelle force. L'événement s'écrit **une seule fois, à la fin du fléau**, daté de son début, avec son année de fin ; un fléau encore en cours au présent s'écrit à la clôture avec `endYear: null`.
- **La mémoire d'une ville** : chaque ville garde ses maîtres successifs (`[année, État]`), sa population la plus haute et son année, et ses huit fléaux les plus graves (`[année, genre, force]`). Le tamis, le wiki et la carte à une date (V3.2-193, 194, 198) lisent cette mémoire, jamais le journal entier.

### 12.3 Les unités

| Grandeur | Unité |
|---|---|
| population, capacité d'une ville | personnes (nombre à virgule ; arrondi seulement à la sortie) |
| nourriture (récolte, réserves, besoin) | bouches-années : ce que mange une personne en un an |
| indices (récolte, richesse) | 1 = l'année ou la ville normale |
| stabilité | 0 à 1 |
| relations entre États | −1 (ennemi) à 1 (allié) |
| trésor | années de recette de l'État |
| distances | kilomètres (`WorldLink`) |
| durées, taux | par an ; un pas plus court les multiplie par sa fraction d'année (§12.7) |

La **capacité** d'une ville de la carte est `1,15 × sa population de la carte` : la carte dit ce que la terre et les routes nourrissent au présent. C'est le pivot du modèle : la population croît vers sa capacité, la famine naît quand on la dépasse ou que la récolte manque, et la convergence (§6) n'a presque rien à forcer.

### 12.4 Les tirages

- Les tirages **du monde et des régions** viennent du générateur de la couche et de l'année (`rngOf`, principe 4), entités parcourues dans l'ordre de leurs indices.
- Les tirages **d'une ville** viennent d'un mélange d'entiers sans objet : `tirage(graineDeLAnnée, indiceDeLaVille, n)` rend un nombre de [0, 1) (à ajouter dans `sim/couches.ts`, avec un test d'uniformité). Ajouter une ville, ou ne simuler qu'une ville (V3.2-201), ne décale donc aucun autre tirage, et on ne construit pas 700 générateurs par an.
- Aucun `Math.random`, aucune date du jour, aucun ordre de parcours d'un objet ou d'une `Map` dont dépendrait un tirage.

### 12.5 Les événements et leurs causes

- Chaque événement a un **identifiant stable** (`genre:année:sujet`, fonction `eventId` dans `sim/journal.ts`, reprise par la frise au lieu de ses identifiants à elle). Même monde, même graine : mêmes identifiants.
- Chaque événement qui a une cause la porte, **structurée** : un genre (`secheresse`, `eruption`, `froid`, `disette`, `rancune`, `rapport_de_force`…), des chiffres, et `because` : les identifiants des événements dont il découle. C'est ce qui permettra d'écrire « famine, après trois ans de sécheresse » sans que l'IA invente rien (principe 2).
- *Fait (V4-231)* : les faits politiques aussi. Une sécession, un soulèvement ou un effondrement porte `instabilite` (le facteur le plus lourd, et depuis quand) ; une source qui s'écrit plus tard que son effet (une famine, une guerre s'écrivent à leur fin) est reliée après la simulation, par `relierLesCauses`.
- On agrège avant d'écrire : un fléau qui touche vingt villes d'une région est **un** événement qui les nomme, pas vingt.
- Aucune prose dans le noyau au-delà du titre de frise ; les libellés des genres vivent dans `messages/` (V3.2-193).

### 12.6 Des causes, pas des dés nus

Toute probabilité s'écrit `base × conditions`. Chaque couche a un test « hors de ses conditions, jamais » (pas de crue sans fleuve, pas de guerre entre États sans frontière, pas de famine avec des greniers pleins). Quand un événement est tiré, le moteur note **laquelle** de ses conditions pesait le plus : c'est sa cause.

### 12.7 La fraction d'année (pour le rattrapage à la saison, V3.2-201)

Les couches locales (climat de la région, catastrophes, récoltes, population) s'écrivent dès maintenant pour pouvoir avancer d'une fraction d'année :

- ce qui est **continu** (manger, croître, partir, s'user) prend un `dt` : 1 pour le pas annuel, 0,25 pour une saison ;
- ce qui est **ponctuel** a sa saison : la récolte à l'automne, la crue au printemps, l'incendie et les sauterelles en été, la tempête en automne ou en hiver, le séisme et l'épidémie n'importe quand (saison tirée) ;
- une probabilité annuelle `p` devient `1 − (1 − p)^dt` ;
- chaque ville garde `faitJusqua` (année et saison). Le pas annuel d'une ville déjà rattrapée de `k` saisons ne fait que le reste : `dt = (4 − k) / 4`, et il saute les faits ponctuels des saisons déjà passées.
- **Le climat de l'année se tire d'avance** : la couche climat de l'année `Y` ne dépend que de l'état à la fin de `Y − 1`. Le rattrapage peut donc la faire passer avant le reste du monde ; le pas annuel la trouvera déjà faite (`climat.annee === Y`) et ne la retirera pas.

Chaque couche locale expose donc des fonctions pures **par ville** (`recolteDe`, `consommer`, `croitre`…), que le pas annuel appelle en boucle et que le rattrapage appellera pour une seule ville.

### 12.8 Les cibles de réglage

Les constantes se règlent au banc de cohérence, sur **dix graines d'Anteau** agrégées, jusqu'à tenir ces fourchettes. Le monde d'essai (cinq villes, deux États) ne juge plus que les règles strictes et la dernière ligne (V4-232). Chaque ticket ajoute ses colonnes à l'aperçu et un test large sur graines fixes.

| Mesure | 300 ans | 2 000 ans |
|---|---|---|
| Famines vécues par une ville, par siècle | 0,5 à 2 | 0,5 à 2 |
| Part des famines de plus d'un an | 30 à 50 % | 30 à 50 % |
| Âges froids ou doux (40 à 200 ans chacun) | 0 à 1 | 2 à 6 |
| Éruptions par volcan | 0 à 2 | 4 à 10 |
| Grandes épidémies (plus d'une ville sur dix) par siècle | 0,5 à 1,5 | 0,5 à 1,5 |
| Part du temps qu'un État passe en guerre | 15 à 30 % | 15 à 30 % |
| Durée moyenne d'une guerre | 2 à 6 ans | 2 à 6 ans |
| Ruines au présent, en part des villes de la carte | 3 à 8 % | 20 à 40 % |
| Royaumes disparus | 0 à 3 | au moins autant que d'États au présent |
| Villes ayant changé de maître au moins une fois | 10 à 30 % | 60 à 90 % |
| Villes à plusieurs peuples (minorité de plus de 10 %) | 5 à 15 % | 30 à 60 % |
| Pire chute de la population du monde en un siècle | moins de 35 % | moins de 35 % |

La dernière ligne est le garde-fou de la §10 : un monde ancien n'est pas un charnier.

*Fait (V4-223)* : le banc de cohérence (`npm run apercu:coherence -- anteau.json`, `sim/coherence/`) mesure ces lignes, le budget de la §12.9 et les règles de cohérence entre couches sur Anteau et vingt graines du monde d'essai, avec un code de sortie non nul en cas d'écart. Ses écarts du 21 décembre sont repris par V4-231 à V4-233.

*Fait (V4-232)* : toutes les lignes à 2 000 ans tiennent. La colonne à 300 ans se lit au banc mais ne règle rien. Une guerre qui dure réserve l'année suivante dans la table des périodes : les couches qui passent avant celle des guerres (§12.5) la voient.

### 12.9 Le budget

**Récrit par V4-264.** Les premières cibles (150 ms par couche, 1,5 s en tout) dataient de huit couches ; il y en a vingt-six. Celles-ci viennent d'une mesure sur la Surface de l'auteur, plus un quart, et se comptent en étalons (§9) : un écart dit alors que le code a changé, pas que la machine est lente. Les millisecondes écrites dans les sections suivantes sont des mesures d'époque ; seul ce tableau juge.

| Couche (Anteau, 2 000 ans, réglages simples) | Mesuré sur la Surface | Étalons | Budget |
|---|---|---|---|
| Population | 3,7 s | 8 | 14 |
| Politique, guerres et convergence | 2,5 s | 5,4 | 8 |
| Récoltes | 1,2 s | 2,6 | 4 |
| Réponses aux crises | 1,2 s | 2,7 | 3,5 |
| Mœurs | 1,0 s | 2,2 | 3,5 |
| Religions | 0,9 s | 1,9 | 3 |
| Catastrophes | 0,8 s | 1,8 | 2,5 |
| Économie | 0,8 s | 1,7 | 2,5 |
| Courants | 0,6 s | 1,2 | 2 |
| Puissances et magie | 0,6 s | 1,2 | 1,7 |
| Société | 0,3 s | 0,7 | 2 |
| Bandes | 0,4 s | 0,9 | 1,5 |
| Nature | 0,3 s | 0,6 | 1 |
| Climat, terres, routes, monnaie, édits, vice, violences, servitude (chacune) | 0,1 à 0,25 s | 0,2 à 0,55 | 0,8 |
| **Toute l'histoire** | **15,8 s** | **34** | **45** |

Le banc juge les mêmes budgets au réglage « les personnes décident » (20 % de plus), ce qui explique la marge de la société et de la population. Tous les réglages de l'histoire allumés ensemble, l'histoire prend 2,8 fois plus de temps : ce cas se lit, il ne se juge pas.

**Le poids** de ce qu'on garde (ko, Anteau) : monde 714, résumé 463 (534 tout allumé), instantané compressé 282 (334).

Deux commandes, sur le code compilé (sous `tsx`, le banc se ralentit lui-même de plus de moitié) : `npm run apercu:budget -- anteau.json 1 2000 1` juge les budgets ; `npm run mesure:histoire -- anteau.json` dit les temps de cette machine, une année, une saison et les tailles.

V4-233 : une couche qui veut les guerres de l'année lit `guerresDUneAnnee` (`etat.ts`), jamais la table `busy` entière ; qui change une période en place appelle `oublierLesGuerresLues`.

### 12.10 Le plafond, en attendant le tamis

Tant que le tamis de V3.2-193 n'existe pas, le plafond de `simulateHistory` garde par importance : un genre nouveau et fréquent en chasse d'autres. Sur Anteau à 300 ans, le brouillon de V3.2-187 ne laissait que 9 fondations sur 681 dans la chronique. Règle provisoire : **chaque famille** (climat et récoltes ; catastrophes ; population ; économie ; politique et guerres ; fondations ; règnes) a droit à une part égale du plafond, remplie par importance ; les places qu'une famille n'utilise pas vont aux autres. V3.2-193 remplace cette règle par la couverture par siècle.

*Fait (V3.2-193)* : le tamis (`sim/tamis.ts`) remplace ce plafond. Il garde la règle des parts égales à l'intérieur de chaque siècle, puis plafonne chaque famille à 30 % de la frise. V4-36 ajoute une famille, `societe`, pour les réponses aux crises (§15).

## 13. Les flux et les ombres (Fable, 21 décembre)

Demande de l'auteur du 20 décembre : une simulation profonde, d'où l'histoire émerge. État des lieux : `docs/audit/2026-12-20-simulation-profonde.md`. Décision : ADR 0182. Tickets : V4-213 à V4-223 (`docs/backlog-v4/11-les-flux-et-les-ombres/`). Les règles du §12 valent ici sans exception ; cette section dit seulement ce qui s'ajoute. Une formule est un point de départ, une cible de réglage (§13.9) un engagement.

### 13.1 Le modèle commun : trois rangements

Tout ce que ce thème ajoute se range dans l'un de ces trois tiroirs, et dans un seul.

| Tiroir | Ce qui y va | Où ça vit |
|---|---|---|
| **Recalculé** | Ce qui se déduit de l'état à tout moment : le trafic d'un lien, la garde d'une route, la misère d'une ville, le calendrier des passages, la force du marché noir, les villes-marchés | Nulle part (règle 16) : une fonction pure de l'instantané |
| **Gardé** | Ce qui a une durée et une cause : l'usage et le genre d'un lien, une foire, une bande, la part de consommateurs, la part de personnes asservies, le statut légal d'un commerce | L'état de la simulation (`WorldSimState`), donc l'instantané |
| **Matérialisé** | Ce que le personnage croise : une caravane, les membres d'une bande, un revendeur, une personne asservie | Tiré à graine fixe à la découverte, comme les occupants d'un lieu ; né au wiki seulement s'il compte |

Trois mesures servent à plusieurs couches. Elles ont **une seule formule**, dans `sim/mesures.ts`, que tout le monde appelle :

- `misere(i)`, de 0 à 1 : `clamp(1 − richesse[i], 0, 1)`, plus 0,5 pendant une famine, bornée à 1.
- `garde(i)`, de 0 à 1 : la stabilité de l'État maître de la ville, multipliée par 0,6 si son trésor est sous zéro ; 0,3 pour une ville libre. La garde d'un lien est la moyenne de ses deux bouts.
- `trafic(lien)` : §13.2.

L'histoire ne connaît ni le crime ni l'emprise d'une ville (ce sont des agrégats du régime, qui n'existent qu'au présent, `specs/vie-du-monde.md` §6). `garde` et `misere` en tiennent lieu dans le pas annuel ; le §13.8 dit comment les deux côtés se rejoignent.

**Les couches nouvelles** passent après l'économie et avant la politique, dans cet ordre : `… → economie → routes → bandes → vice → politique → regnes`, sauf la servitude, qui passe **après les violences et avant la convergence** : elle lit les villes cédées, les paix et les réponses de l'année même (V4-219). Chacune a sa graine (`history:routes`, `history:bandes`, `history:vice`, `history:servitude`), son morceau d'état **facultatif** dans l'instantané (comme `religions` : absent d'un instantané écrit avant, il part vide), ses colonnes à l'aperçu et ses vérifications au banc de cohérence (V4-223). Aucune n'a de famille nouvelle au tamis : les routes, les foires et les drogues se rangent dans `economie`, les bandes et la servitude dans `politique`.

### 13.2 Le trafic d'un lien, et ce qu'il laisse (V4-214)

- **Le trafic** : `trafic = V + passages`. `V` est le volume de commerce de `volumeDuLien` (V3.2-190), dans son unité (des personnes, à peu près). Les passages sont les gens que l'année fait passer par le lien : les départs de `migrer` qui l'empruntent, et les passages saisonniers du §13.3. Recalculé, jamais gardé.
- **Cinq crans**, par seuils fixes sur le trafic (et non par rapport à une moyenne recalculée, qui rendrait toute route « ordinaire ») : désert sous 50, peu fréquenté sous 1 000 (800 avant V4-264), ordinaire sous 2 200, fréquenté sous 4 500, grand axe au-delà (réglés sur Anteau par V4-214 ; les seuils de départ étaient 300, 1 500 et 6 000). Repères : deux hameaux de 200 et 300 âmes à 30 km donnent 180 ; un bourg de 3 000 et un village de 500 à 40 km, 820 (peu fréquenté ; ordinaire avant V4-264) ; deux bourgs de 3 000 et 2 000 à la même distance, 1 630 ; deux capitales de 20 000 et 15 000 à 120 km, 6 900.
- **Ce que le trafic laisse** : chaque lien de terre garde `usage`, la moyenne lente de son trafic (`usage ← usage + (trafic − usage) / 50`), et son `genre` simulé : sentier ou route, ou effacé. Un sentier devient une route quand son usage passe 1 500 ; une route redevient un sentier quand il tombe sous 150 ; un sentier s'efface quand il tombe sous 20 et qu'un de ses bouts est une ruine. Un sentier effacé se retrace au-dessus de 50. Jamais deux changements en vingt ans (l'année du dernier est gardée). Chaque changement est un événement (`road_built`, `road_lost`), avec sa cause : la paix, la ville qui grandit, la foire ; la guerre longue, la ruine, la bande qui tient le passage.
- **Une route porte mieux** : sur une route, `V` est multiplié par 1,15. C'est la seule boucle de cette couche ; elle ne s'allume qu'une fois le banc de cohérence en place, et les cibles du §12.8 doivent encore tenir.
- **Tenir le présent** (§6) : la carte dit quels liens sont des routes au présent. Un lien que la carte donne pour une route a son seuil divisé par deux ; s'il n'est toujours qu'un sentier cinquante ans avant le présent, il devient une route à une année tirée dans ces cinquante ans, cause `reglement`. Un lien que la carte donne pour un sentier ne devient jamais une route avant le présent. Après le présent, un sentier de la carte ne devient une route qu'au-dessus de 4 500 : elle l'a voulu sentier avec le passage qu'il avait déjà ; tout le reste est libre, et la carte du monde suit. Les liens de mer n'ont pas de genre.
- **Au présent** : `traficDuLien(instantané, lien, date)` refait le calcul de l'année en cours, plus les passages de la semaine (§13.3). Le cran multiplie les taux des imprévus de la route (`voyage/imprevus.ts`), à la place du facteur fixe « route ou sentier » pour les rencontres : marchands, pèlerins et patrouilles ×0,2, ×0,6, ×1, ×1,6, ×2,4 du désert au grand axe ; bêtes et égarement à l'inverse (×1,6, ×1,3, ×1, ×0,6, ×0,3). Les brigands suivent `cran × (1 − garde du lien)` : nombreux sur une route riche et mal gardée, rares sur une route pauvre ou bien gardée. Le réglage « Paisible / Périlleux » multiplie toujours le tout.
- **Les relais** : sur un lien fréquenté ou grand axe, un relais par journée de marche (30 km) ; sur un lien ordinaire, un sur deux ; aucun en dessous. Un poste de péage là où l'État taxe la route (V4-87). Ils se matérialisent à la découverte, graine du lien et rang du relais.

### 13.3 Les gens qui passent (V4-215)

Un **calendrier des passages**, recalculé par `passagesDe(monde, instantané, année)` : une liste de passages, chacun avec son genre, sa ville, ses semaines, ses liens et sa force. Cinq genres, chacun avec ses conditions (§12.6) :

| Genre | Condition | Quand | Sur quels liens | Trafic de ces semaines |
|---|---|---|---|---|
| Foire | La ville a une foire (voir plus bas) | Une semaine fixe, tirée une fois par la graine de la ville, au printemps ou à l'automne | Tous ses liens ouverts | ×2 |
| Pèlerinage | La ville est le centre d'une religion vivante, ou un lieu marqué (V4-42) | Deux semaines fixes, graine de la religion | Les liens des chemins les plus courts depuis les villes de cette foi, à trois liens au plus | ×1,5 |
| Transhumance | Région d'élevage (prairie, savane, montagne) | Une semaine au printemps, une à l'automne | Les liens entre plaine et hauteur de la région | ×1,3 |
| Saisonniers | Une ville pauvre (`misere` au-dessus de 0,3, ou richesse sous 0,7 fois la moyenne) reliée à une région dont la récolte est bonne | Les deux semaines de la moisson | Le lien entre les deux | ×1,3 |
| Réfugiés | Une famine, une guerre ou une épidémie en cours dans la ville | Tant que le fléau dure | Vers les voisines les plus attirantes (`attraitDe`) | ×1,5 |

Un passage ne fait monter un lien que d'un cran au plus. Les présents de la ville changent pendant le passage (marchands étrangers, pèlerins, saltimbanques, tire-laine) ; un groupe croisé se matérialise à graine fixe, avec le peuple et la religion de sa ville d'origine.

**La foire est le seul fait gardé** : `foireDepuis[i]`. Elle naît quand la ville est riche (richesse au-dessus de 1,2 fois la moyenne des villes vivantes ; un seuil fixe en donnait à quatre villes sur dix, réglé sur Anteau par V4-215) et tient au moins deux liens fréquentés pendant vingt ans ; elle meurt quand ce n'est plus vrai depuis vingt ans. Chaque ville est regardée tous les cinq ans, chacune son année. Une ville au front (occupée, ou un lien fermé) garde sa foire mais ne la tient pas tant que dure la guerre. Naissance et fin sont des événements avec leur cause. Une ville qui a sa foire gagne 2 % de revenu et 10 % d'attrait pour les migrants. Un pèlerinage ajoute un petit poids à la diffusion de sa religion dans les villes de son chemin (couche des religions, V3.2-199), compté tous les vingt-cinq ans.

### 13.4 Les bandes et les compagnies (V4-216)

Une **bande** est un objet gardé : identifiant, genre (brigands, pirates, mercenaires, contrebandiers, pillards), année et cause de naissance, ville d'origine, territoire (quatre liens au plus), effectif, butin, graine (d'où sortent le chef, le repaire et les membres). Soixante-quatre bandes vivantes au plus dans un monde ; au-delà, aucune ne naît.

- **Naissance**, par région et par an, `base × conditions`, jamais hors condition. Les conditions, et ce qu'elles deviennent comme cause : une guerre perdue ou finie depuis moins de cinq ans (`licenciement`, la plus lourde), une famine (`famine`), une persécution (V4-50), une ville ruinée depuis moins de dix ans (`ruine`), un lien fréquenté dont la garde est sous 0,4 (`route_mal_gardee`). Des pirates demandent un port et un lien de mer ; des pillards, un peuple hostile au maître de la région. Une compagnie de mercenaires naît à la paix, du camp qui licencie.
- **Chaque année** : la bande prend `0,02 × trafic de son territoire × (1 − garde)`. Si la prise nourrit l'effectif, il croît de 10 % ; sinon il fond de 20 %. Elle pèse sur les liens qu'elle tient : leur ouverture est multipliée par `1 − 0,3 × pression`, où `pression = min(1, 20 × effectif / trafic)`. Une route pillée se vide, et la bande avec. Le résumé garde, par bande qui pille, la part qu'elle prend (`present.tolls`), et les paires d'États sous embargo hors des guerres (`present.embargoes`) : le marché du présent les lit (V4-289, `economie-des-denrees.md` §4).
- **La répression** : un État dont le trésor est positif la bat avec une chance qui suit sa garde (une sur cinq par an dès 0,6) : l'effectif est divisé par deux, et sous dix elle est détruite.
- **Les fins**, toutes écrites une fois, à la fin, avec leur cause (§12.2) : dispersée (effectif sous dix), détruite (répression, ou le personnage, §13.8), **devenue seigneur** (effectif de 100 ou plus, 150 avant V4-264, et une ville voisine de moins de 1 500 âmes, libre ou d'un État dont la stabilité est sous 0,3 : elle la prend, et fonde un État par la même porte qu'une sécession), engagée (une compagnie rejoint l'armée d'un État en guerre dont le trésor dépasse 1 ; sans contrat depuis trois ans, elle devient une bande de brigands, cause `licenciement`).
- **Au présent** : `bandeDuLien(instantané, lien)` rend la bande qui tient ce lien. Une rencontre de brigands sur ce lien **est** cette bande : sa graine donne le même chef, le même repaire et la même humeur (`humeurDeLaBande`) à chaque fois. Sans bande sur le lien, les brigands restent le tirage d'aujourd'hui, à 0,3 fois son taux : des rôdeurs sans nom. Les pertes que le personnage inflige reviennent par le §13.8.

**Ce que V4-216 a fixé en codant.** Base de naissance 0,0018, conditions multipliées, jamais plus de 0,05 par région et par an. Répression : une chance sur cinq ; la bande battue perd la moitié de ses gens, son butin et son meilleur lien, et se disperse quand elle n'en a plus. Un lien n'a jamais deux bandes. Les pirates tiennent des liens de mer, les autres des liens de terre ; une compagnie sans contrat ne prend rien et ne pèse sur aucun lien. Un chef mène vingt-cinq ans au plus. La persécution attend V4-50.

**Ce que V4-264 a changé** (1er janvier 2027). La garde des États ne dépassait presque plus 0,6 au présent : plus personne ne chassait les bandes, certaines tenaient neuf siècles, et les soixante-quatre places restaient pleines, ce qui empêchait aussi les vaincus d'en faire naître davantage.
- La répression n'a plus de seuil sec : `0,2 × min(1, garde / 0,6)` par an, toujours d'un État dont le trésor est positif. Un pays gardé à moitié chasse ses bandes, moins souvent.
- Une paix sans défaite pèse 2 au lieu de 6 dans la naissance ; une défaite reste à 6. Après elle viennent donc la famine et la route mal gardée, qui donnent désormais leur cause à une bande sur trois ou quatre.
- Une bande peut prendre une ville dès cent personnes au lieu de cent cinquante : chassée, elle grossit moins.

### 13.5 Les drogues et les commerces du vice dans une société (V4-217)

**Tel que codé** (V4-217, 28 décembre 2026, `src/core/worldgen/history/sim/vice.ts` ; à relire par Fable). Le code s'écarte des formules ci-dessous là où le réglage l'a demandé, et ce paragraphe l'emporte :

- La cible des consommateurs est `0,01 + 0,04 × misere + 0,02 si guerre depuis moins de dix ans + 2 × abondance × misere²`, multipliée par `1 − 0,5 × garde` sous un interdit, moins 0,03 pendant des soins. Avec la somme d'origine, toutes les villes d'Anteau se ressemblaient (de 5 à 13 %) et aucune ne passait 15 % : la drogue prend désormais là où elle arrive **et** où la vie est dure. La guerre pèse peu, parce qu'un État d'Anteau en a presque toujours une de moins de dix ans. Le réglage d'origine (`0,5 × abondance × misere³`) a été relevé quand les guerres rouvertes sans fin ont disparu (§25) : les villes étaient moins misérables, et la drogue ne prenait plus que dans une ville sur deux cents. Le plafond de 0,4 se pose avant l'interdit et les soins, pour qu'ils se voient même là où tout le monde consomme.
- L'abondance (0 à 1) est celle du présent (`specs/economie-des-denrees.md` §4) sans les guerres : le surplus de la terre, ou celui des voisines moins la route ; la part venue suit l'ouverture des liens de l'année. V5-64 la multiplie par la rareté des drogues dans ce monde (§13.9).
- La couche passe tous les cinq ans, un cinquième des États chaque année.
- La crise est celle d'un État : elle commence quand trois de ses villes sur dix sont au-dessus de 0,15 depuis cinq ans, finit quand moins de trois sur dix passent 0,12, et s'écrit à sa fin (`drug_crisis`). L'État répond au début, puis tous les dix ans, jamais deux fois de suite pareil (`vice_policy`). Un État qui s'endette peut aussi taxer ou prendre en régie un commerce, une fois en quarante ans.
- Le statut de départ se tire d'après les mœurs de la capitale ; une ville libre laisse tout libre. Un interdit coûte au trésor `0,1 × part`.
- **Mesuré** sur Anteau (six graines, 2 000 ans) : médiane 3,8 %, 2,9 % des villes au-dessus de 15 %, 0,7 crise par siècle pour vingt États. Temps : 2,5 % de l'histoire, 90 ms sur une machine où toute l'histoire en prend 3 400 au lieu des 1 500 prévues, donc une quarantaine à l'échelle du budget, pour 30 prévues.
- **Au présent, les lieux** (`src/core/worldgen/lieuxDuVice.ts`) : fumerie, tripot, maison close et fosse de combat sont quatre types de lieu. Une ville en a `population × part × poids du commerce / 120`, au plus un dans un bourg, trois dans une ville, cinq dans une capitale, et 30 % de moins sous un interdit ; tout se retire de la graine, rien n'est gardé. La page d'un lieu naît quand le personnage en apprend le chemin (« je cherche un tripot ») : n'importe qui indique un lieu ouvert, et dans la rue on le trouve seul ; un lieu interdit, seulement une personne du milieu (revendeur·euse, malfrat, qui joue, qui consomme), et la marche dans les rues ne le remarque pas. Un lieu écrit au wiki passe d'abord.
- **Au présent, les gens** (`occupants.ts`, `avecLeVice`) : dans une auberge, une taverne ou un marché, un malfrat habitué revend avec une chance de 8 × la part de consommateurs, un autre habitué avec la moitié de cette part ; chaque adulte consomme avec la part de la ville pour chance, et cela se voit (« le regard vitreux »). À la fumerie, tout le monde consomme, sauf le personnel et qui revend. Ces tirages sont à part : les gens d'une ville sans histoire ne changent pas. Dans les quatre lieux, il n'y a que des adultes. Une intrigue qui cherche un malfrat accepte un·e revendeur·euse.

- **Quatre commerces de l'ombre**, liste fermée : `drugs`, `gambling` (tripots), `brothels` (maisons closes), `pits` (combats). Chaque État garde un **statut légal** pour chacun, d'une liste fermée de cinq : libre, taxé, encadré, tenu par l'État, interdit (`specs/economie-des-denrees.md` §6.2). Le statut de départ vient des mœurs (V4-35) et de la religion ; il ne change que par une réponse à une crise (V4-36), avec sa cause au journal.
- **Deux parts par ville**, gardées : `consommateurs[i]` (la part de la population qui consomme une drogue à dépendance moyenne ou sévère) et `vice[i]` (le poids des trois autres commerces). Elles suivent une cible, lentement : `part ← part + (cible − part) / 10`.
  - `cible des consommateurs = 0,02 + 0,06 × misere + 0,04 si guerre depuis moins de dix ans + 0,05 × abondance des drogues (0 à 1, V4-84) − 0,05 × garde si interdit`, bornée de 0 à 0,4.
  - `cible du vice = 0,03 + 0,05 × misere + 0,04 × cran du plus gros lien (0 à 1) + 0,03 si port − 0,04 × garde si interdit`.
- **Ce que ça pèse** : au-dessus de 0,12, le revenu de la ville est multiplié par `1 − 0,5 × (part − 0,12)`. Un commerce taxé, encadré ou tenu par l'État rapporte au trésor `0,5 × part moyenne des villes` années de recette par an (0,3 s'il est seulement taxé). La **force du marché noir** d'un commerce dans une ville se recalcule : `part × 1` sous un interdit, `× 0,3` taxé, `× 0,25` tenu par l'État, `× 0,2` encadré, 0 s'il est libre.
- **La crise de la drogue** est un fléau qui dure (§12.2) : elle commence quand la part de consommateurs d'une ville reste au-dessus de 0,15 cinq ans. L'État répond, selon ses mœurs, son trésor et sa garde : interdire, taxer, encadrer, tenir lui-même, soigner (les temples). Chaque réponse change le statut ou la cible, et s'écrit avec la crise pour cause.
- **Une guerre pour un commerce** : quand un État interdit ce qu'un voisin vend sous monopole, leur relation baisse de 0,2 et la guerre gagne une cause possible, `commerce`.
- **Au présent** : les deux parts passent à l'héritage du régime de la ville (crime et corruption, §13.8), aux présents (consommateurs, revendeurs, fumeries, tripots) et aux étals (V4-88).

### 13.6 La servitude qui circule (V4-219)

- **Huit formes**, liste fermée validée par l'auteur le 20 décembre, écrite une seule fois (`sim/servitude.ts`) et lue par V4-50 : esclavage-marchandise, servage, servitude pour dette, engagement à terme, travail forcé pénal, corvée d'État, captifs de guerre et otages, servitude sacrée. Chaque État garde, pour chaque forme, **admise, tolérée ou interdite**, d'après les mœurs (V4-35) et les classes (V4-39).
- **Une part par ville**, gardée : `asservis[i]`, la part de la population tenue par l'une des formes dures (esclavage-marchandise, captifs, travail forcé). Le servage, la corvée et l'engagement sont un statut de la société, pas un flux : ils ne comptent pas dans cette part.
- **Les entrées**, chacune avec sa cause : une ville prise par un État qui admet les captifs ou l'esclavage (5 % de sa population part vers les villes-marchés du vainqueur) ; les raids des pirates et des pillards (0,5 % par an des villes de leur territoire) ; la dette et la peine (0,1 % par an × `misere`, là où ces formes sont admises).
- **Les sorties** : morts et affranchissements (2 % par an) ; fuites vers les voisins où c'est interdit (0,5 % par an par lien ouvert), qui emportent leur peuple comme toute migration.
- **Une ville-marché** se recalcule : une ville d'un État qui admet l'esclavage-marchandise, port ou carrefour d'au moins trois liens fréquentés, de richesse au-dessus de 1,1. Là où c'est interdit, aucun marché ouvert : la traite passe au marché noir (V4-88).
- **Les suites** : le revenu de la ville est multiplié par `1 + 0,3 × asservis` ; la stabilité de l'État perd 0,05 × la part moyenne par an au-dessus de 0,2. La **révolte servile** passe par la couche des révoltes, cause `servitude`, avec une probabilité `base × asservis × (1 − stabilité)`, doublée pendant une famine. L'**abolition** est une réponse à une crise (V4-36), après une révolte servile ou un changement de mœurs : la forme devient interdite, la part tombe en dix ans, et les maîtres ruinés pèsent sur la stabilité. Un peuple asservi garde une **rancune** contre l'État qui l'a pris (`rancunes`, V3.2-191).
- **Bornes** : celles de V4-50. Les faits existent ; le récit les montre selon les réglages de contenu de la partie ; aucune violence sexuelle n'est mise en scène, aucune ne vise un enfant.

**Tel que construit (V4-219, 28 décembre).** Le noyau commun à l'histoire et au jeu est `src/core/worldgen/servitude.ts` (les formes, la loi, le marché), la couche `sim/servitude.ts`, le jeu `servitudeEnVille.ts`. Les formules ci-dessus étaient des points de départ ; le banc sur Anteau a donné :

| Ce qui a bougé | Départ | Retenu | Pourquoi |
|---|---|---|---|
| La dette et la peine, par an × `misere` | 0,1 % | 0,5 %, moitié moins là où elles sont tolérées | Les fers se vidaient plus vite qu'ils ne se remplissaient (1,8 % de gens tenus) |
| Morts et affranchissements | 2 % partout | 2 %, mais 0,3 % là où l'esclavage-marchandise est admis | Il s'hérite |
| Fuites, par an et par lien | 0,5 % | 0,3 %, trois liens au plus | Même raison |
| Loi de départ | un tirage par forme dure | un tirage commun aux trois, à 0,08 près, déplacé par les mœurs | Qui possède des gens vend aussi ses captifs ; sinon, neuf États sur dix en admettaient une |
| Budget | 40 ms | 110 à 140 ms mesurés, cible portée à 150 ms comme les autres couches | Vingt mille passages de gens d'une ville à l'autre, avec leurs peuples et leurs cultes ; le temps total est le sujet de V4-233 |

- **Le pas** : les lois, les prises et les révoltes, chaque année ; tout ce qui est lent (morts, dette, raids, fuites, ventes, poids sur la stabilité), tous les cinq ans, de cinq ans d'un coup.
- **Au départ**, une ville où l'on possède des gens en compte de 4 à 14 %. Une ville libre n'a pas de prince pour en décider : tout y est toléré.
- **La vente** : une ville-marché revend par an 2 % de ses captifs à ses voisines qui admettent l'esclavage, avec leur origine.
- **La révolte** est écrasée quatre fois sur cinq environ. Elle ouvre une crise (`servile_revolt`) dont une réponse est l'abolition (trace `abolition`, qui voyage comme les autres).
- **Une cour abolit aussi d'elle-même** quand ses mœurs tiennent à la liberté et à l'entraide, d'autant plus que l'idée lui est venue d'ailleurs. Un vainqueur endetté qui avait aboli rétablit la servitude huit fois sur cent (`servitude_restored`).
- **Au présent**, `present.bondage` garde la loi de chaque État et les villes où des gens sont tenus ou vendus ; `history_present.bondage` du bloc Ville en reçoit la sienne. Le marché est `open`, `hidden` (la loi l'interdit ou ferme les yeux, et des captifs y passent) ou `none`.
- **De près**, `statutDeLaPersonne` tire à graine fixe, chez les adultes seulement : tenu·e par quelqu'un (à la part de la ville), serf, affranchi·e, ancien·ne captif·ve, marchand·e de gens, maître. Qui tient un lieu n'est jamais tenu par personne. Le récit reçoit, au MJ seul, la loi du lieu et le statut de deux présents au plus.
- **Les raids** viennent des villes qui vivent de pillage (trace `raiding`) et des bandes (V4-216). Brigands, pirates et pillards enlèvent un dixième de personne par membre et par an autour des villes de leur territoire, jamais plus de 0,2 % d'une ville, et les vendent à la plus peuplée de celles où l'on en achète, au grand jour ou en cachette. Sans acheteur, ils n'enlèvent personne ; les mercenaires et les contrebandiers non plus. Sur dix graines d'Anteau, la part asservie passe de 9 à 12 % (cible : 5 à 30 %).
- **Ce qui attend d'autres tickets** : V4-88 lira `market: "hidden"` ; V4-39 affinera la loi de départ par les classes . Le fait `captifs_liberes` (V4-220) fait baisser la part de gens tenus.

**La drogue et la servitude.** La servitude enrichit la ville, pas les gens qu'elle tient : pour la consommation de drogues (§13.5), la part asservie s'ajoute à la misère de la ville. Sans cela, le banc trouvait deux fois moins de villes droguées.

### 13.7 Les substances : ce que l'histoire en retient

L'histoire ne suit pas chaque substance. Elle connaît une seule famille de denrées, `drugs` (`specs/economie-des-denrees.md` §3.3), et une part de consommateurs par ville. La liste des substances (`docs/economie/substances.md`), leurs effets et la dépendance sont du jeu de près : les règles de V4-218, en données.

### 13.8 Le retour du présent dans le pas annuel (V4-220)

Aujourd'hui, l'héritage va dans un seul sens : l'équilibre du régime d'une ville lit le présent de l'histoire une fois, à sa création (`heritageDeLHistoire`, V3.2-195), et rien ne remonte. Deux règles ferment la boucle.

**1. Une seule source par mesure.**

| Mesure | Qui fait foi | Comment l'autre côté s'en déduit |
|---|---|---|
| Population, réserves, maître, guerre, famine, épidémie | L'histoire (l'instantané) | La vie du monde les lit par `presentDe`, jamais ailleurs |
| Richesse | L'histoire (`richesse[i]`) | Le rang `settlement.wealth` et l'héritage de la prospérité s'en déduisent |
| Stabilité | L'histoire (la stabilité de l'État) | L'héritage de l'agrégat `stability` de la ville s'en déduit |
| Crime, emprise, corruption, légitimité, cohésion | La vie du monde (le bloc `regime` de la ville) | L'histoire n'en garde rien : elle calcule `garde` et `misere` sur ses propres mesures |
| Trafic, bandes, parts de consommateurs et d'asservis | L'histoire | L'héritage du crime et de la corruption les lit |

L'héritage devient **vivant** : à chaque pas annuel et à chaque rattrapage, pour une ville qui a son bloc `regime`, le moteur ajoute à son équilibre la différence entre l'héritage du nouveau présent et celui de l'ancien (`ecartDHeritage(avant, après)`). Une ville dont la famine finit retrouve sa prospérité sans que rien ne soit gardé de plus. L'héritage gagne les mesures de cette section : une bande sur un lien de la ville (crime +8), la part de consommateurs au-dessus de 0,12 (crime +10, prospérité −5), le poids du vice (corruption jusqu'à +10).

**2. Une liste fermée de faits qui pèsent.** Ce qui se passe en jeu remonte par elle, et seulement par elle. Le moteur écrit un fait au moment où il arrive, jamais l'IA (règle 9).

| Fait | Ce qu'il porte | Ce qu'il fait au pas suivant |
|---|---|---|
| `mort_de_notable` | l'État ou la ville, le rang (souverain, héritier, poste clé) | Une succession (V4-44, sinon la couche des règnes), stabilité −0,05 à −0,15 |
| `reserves_detruites` | la ville, la part détruite | `stock[i]` baisse d'autant : la disette suit si la récolte est faible |
| `richesse_deplacee` | la ville, le montant en pièces d'or (positif ou négatif) | `richesse[i] × (1 + montant / (pop × 50 po))`, borné à ±20 % par an |
| `bande_touchee` | la bande, les morts, le chef tué ou non | L'effectif baisse ; chef tué : divisé encore par deux ; sous dix, détruite, cause `personnage` |
| `captifs_liberes` | la ville, le nombre | `asservis[i]` baisse ; les personnes rejoignent la population libre ou repartent |
| `choc_de_regime` | la ville, l'agrégat, le cumul de l'année | Prospérité : richesse ×(1 + cumul / 1 000) ; stabilité : celle de l'État, au prorata du poids de la ville |
| `fleau_porte` | la ville, la contagion (V4-94) | Une épidémie naît là, de la virulence que disent les règles, cause `personnage` |
| `haut_fait` | la ville, le fait (V3.2-166) | Candidat aux légendes (V3.2-199) ; le personnage peut devenir une figure |

- **Ce qui compte** : un fait ne s'écrit qu'au-dessus d'un seuil (un notable et non un passant ; 1 % de la richesse annuelle de la ville ; 5 % de ses réserves ; un cumul de 10 points sur un agrégat dans l'année). Les faits de même genre et de même sujet dans la même année se cumulent en un seul : la liste reste courte (deux cents au plus, les plus légers tombent).
- **Le passage** : au début du pas annuel, avant le climat, une étape `faits` applique les faits en attente, triés par identifiant, puis les retire dans la même écriture que l'instantané. Toutes les couches de l'année réagissent donc à l'état déjà changé. Le rattrapage d'une ville n'applique que ses faits locaux (réserves, richesse, captifs, fléau). Chaque fait appliqué entre au journal avec la cause `personnage` (ou `vie_du_monde` pour un choc de régime venu d'un événement de la ville), et `because` vers ce qu'il déclenche.
- **Deux garanties**, chacune avec son test : sans fait en attente, le pas est le même qu'avant, au chiffre près ; les mêmes faits sur le même instantané donnent le même monde.

**Ce que V4-220 a fixé en codant.**

- **Une fois, par l'année.** Un fait porte son année et seul le pas de cette année l'applique : l'instantané connaît sa dernière année simulée, donc rien ne repasse, même quand la liste s'écrit ailleurs. Le rattrapage note la part déjà comptée (`rattrapage.faits`), le pas annuel ne fait que le reste.
- **Le seuil se lit à l'application**, pas à l'écriture : dix ventes modestes finissent par peser.
- **Trois sources** : la scène (argent, réserves, fléau), le bloc `regime` (`shocks`), et ce que la base garde déjà (`pc_deeds`, dates de mort).
- **Un haut fait** entre dans la frise ; il n'est pas encore candidat aux légendes, qui ne se calculent qu'à la naissance du monde.
- **`bande_touchee`** s'applique depuis V4-216 (la route en tient compte dès la fin du combat). **Les captifs** sont dans la liste, sans effet avant V4-219.

### 13.9 Cibles de réglage et budget

Sur vingt graines du monde d'essai et sur Anteau, à l'aperçu et au banc de cohérence (V4-223) :

| Mesure | Fourchette |
|---|---|
| Liens de terre par cran, au présent | désert 10 à 25 %, peu fréquenté 25 à 40 %, ordinaire 25 à 40 %, fréquenté 8 à 20 %, grand axe 2 à 8 % |
| Changements de genre par siècle, pour cent routes de la carte | 2 à 8 |
| Villes à foire, au présent | 3 à 10 % |
| Bandes vivantes, à tout moment | une pour 15 à 40 villes |
| Durée de vie médiane d'une bande | 5 à 25 ans |
| Fins des bandes | dispersées 50 à 70 %, détruites 20 à 35 %, devenues seigneurs 1 à 5 %, le reste engagées |
| Bandes nées dans les cinq ans après une guerre, chez les vaincus | au moins deux fois le taux ordinaire |
| Part médiane de consommateurs d'une ville | 2 à 6 % ; au-dessus de 15 % dans 2 à 8 % des villes |
| Crises de la drogue, par siècle et pour vingt États | 0 à 3 |
| États qui admettent une forme dure de servitude, à un moment de leur histoire | 20 à 60 % |
| Part asservie d'une ville d'un État esclavagiste | 5 à 30 % |
| Révoltes serviles, par siècle et pour vingt États | 0 à 2 |
| Abolitions, sur 2 000 ans | au moins une dans trois mondes sur quatre |

**Mesuré par V4-264** (dix graines d'Anteau, 2 000 ans, aucun réglage en écart) : liens peu fréquentés 28 % ; 4,6 bandes vivantes pour cent villes (de 2,9 à 6,1), dix ans de vie médiane, 59 % dispersées, 31 % détruites, 1,4 % devenues seigneurs ; 3,3 fois plus de naissances chez les vaincus. `npm run test:lent` rejoue ces fourchettes sur une carte suivie par Git.

**Sur les cartes que l'app génère** (V5-64, dix cartes, deux histoires de 2 000 ans chacune). Elles ont deux fois plus de ports qu'Anteau, des villes plus proches et plus peuplées, et la drogue y pousse presque partout. Trois choses ont changé :
- une épidémie passe par mer comme par 1 500 km de route, au lieu de 300, et naît un peu moins souvent (une chance sur 4 000 par an et par grande ville, au lieu de 3 500) ;
- l'abondance des drogues se pèse par leur **rareté** dans ce monde : `min(1, 0,1 / abondance moyenne)`. Ce qui pousse partout ne rapporte rien, et personne ne fait métier de le pousser ;
- mesuré : 1,35 grande épidémie par siècle (de 0,9 à 1,9 selon la carte), 3,8 % de villes droguées (de 0,4 à 7,9). Anteau reste dans ses fourchettes.

**Les liens par cran** ne se jugent que sur une carte de la densité d'Anteau. Sur les cartes générées, 15 % des liens sont peu fréquentés et 11 % sont de grands axes, parce qu'il y passe vraiment plus de monde. Les seuils restent fixes (§13.2) : les rapporter à la carte rendrait toute route ordinaire. V5-18, qui trace les routes d'après le commerce, reprendra cette cible.

Les cibles du §12.8 tiennent toujours, couches nouvelles allumées. **Budget** : celui du §12.9 ; `traficDuLien` au présent, moins d'une milliseconde par lien.

## 14. Les mœurs (V4-35, 27 décembre)

Chaque peuple et chaque ville ont des mœurs qui ont une histoire. Code : `sim/moeurs.ts` (la couche), `src/core/worldgen/moeurs.ts` (les mots, et ce que le jeu en fait).

### 14.1 Les axes et l'unité

Six axes : les quatre du ticket, et deux choisis par l'auteur le 27 décembre (entraide, force).

| Axe | Vers −1 | Vers +1 | Pôle de conviction d'un PNJ |
|---|---|---|---|
| `novelty` | tradition | nouveauté | `tradition_progress` |
| `freedom` | autorité | liberté | `order_freedom` |
| `openness` | méfiance envers les étrangers | accueil | aucun (tempérament : curiosité) |
| `piety` | peu de foi | piété | `sacred_profane`, inversé |
| `mutual_aid` | chacun pour soi | entraide | `individual_collective` |
| `warlike` | la paix | la force | `peace_force` |

Dans la simulation, une valeur va de −1 à 1. Partout ailleurs (résumé, bloc Ville), elle est en dixièmes entiers, de −10 à 10. **Elle ne se montre jamais en nombre** : `phraseDesMoeurs` dit trois traits au plus, à partir de 0,25, et « très » à partir de 0,6. V4-49 ajoutera les axes de l'intime à la fin de la liste : l'ordre des axes est celui des données gardées, il ne change jamais.

### 14.2 Au départ

Chaque peuple tire chaque axe entre −0,8 et 0,8, à la graine de la couche. **V4-272** : dans une histoire neuve, ce tirage penche d'après le berceau du peuple (ses cinq plus grandes villes dont la carte dit le climat) et son espèce, d'un tiers de l'amplitude au plus (`src/core/worldgen/penchants.ts`, table `PENCHANTS_DU_MILIEU`) : le chaud montre le corps et le froid le couvre (axe `pleasure` de l'intime, d'où se lit la pudeur), une terre rude pousse à l'entraide, la côte ouvre et l'isolement ferme, une longue vie garde la tradition. Sans climat connu ni espèce, aucun penchant. Une ville naît avec les mœurs de ses peuples, au prorata de leurs parts, à 0,15 près. La carte ne dit rien des mœurs : la convergence (§6) ne les touche pas. Un instantané écrit avant V4-35 reçoit ce tirage de départ au premier pas suivant.

### 14.3 La dérive et la rencontre

La couche passe tous les cinq ans, cinq années d'un coup.

| Mouvement | Effet |
|---|---|
| courant de la région | un tirage par axe, commun à ses villes |
| inflexion de la ville | un tirage sur un axe au hasard : c'est ce qui fait diverger une ville isolée |
| retour à la mesure | 0,1 % par an vers 0 |
| voisines reliées | jusqu'à 0,6 % par an vers elles, selon la distance, leur taille, l'ouverture du commerce et celle des gens ; moitié plus avec la même foi |
| tutelle | 0,8 % par an vers la capitale de son maître |
| migrants, colons, réfugiés | la ville devient la moyenne de ses habitants et des arrivants, au prorata |

**La crainte raidit.** Face à une voisine d'un État brouillé (relation sous −0,25), ou pendant les trente ans qui suivent une conquête par un autre peuple, une ville ne se rapproche plus : elle se ferme, s'arme et accuse ses différences. Une frontière en paix fait l'inverse, plus lentement.

### 14.4 Ce que les mœurs changent dans l'histoire

- **Stabilité d'un État** : des villes aux mœurs loin de celles de la capitale la minent ; un peuple épris de liberté se tient un peu moins bien, un peuple d'autorité un peu mieux. C'est une cause nommée (`moeurs`).
- **Révoltes** : ×0,5 à ×2, selon le goût de la liberté et l'écart avec la capitale.
- **Migrations** : une ville fermée attire deux fois moins, une ville ouverte moitié plus.
- **Guerres** : ×0,6 à ×1,4, selon le goût de la force de la capitale.

Les réponses aux crises (§15) lisent les mêmes valeurs.

### 14.5 Ce que les mœurs changent dans le jeu

- **Le résumé** garde les mœurs des villes qui vivent et celles dont chaque peuple est parti (`present.mores`, facultatif). Le bloc Ville reçoit les siennes (`history_present.mores`) et les montre en puces au MJ (esquisse B, choisie le 27 décembre). Un monde plus ancien n'a rien, et garde son comportement d'avant.
- **La section « Histoire »** d'une page (§7.3) les dit à l'année du présent, avec celles du peuple d'origine quand elles diffèrent ; la page d'un État dit celles de sa capitale.
- **Le régime** (`regime.ts`) : l'autorité renforce l'emprise (20 points au plus) et la légitimité (10) ; l'entraide et la piété, la cohésion (15 et 5) ; l'entraide fait reculer le crime (8).
- **Les personnes calculées** (notables, proches, habitants) ont leurs convictions tirées autour des mœurs, avec un écart personnel plus grand que le poids de la ville : un conformiste vit dans une ville ouverte. Leur tirage d'origine ne change pas, il est seulement déplacé.
- **L'accueil fait au personnage** (`amitieDansLaVille`) : tant qu'aucun vrai lien n'existe, l'axe amitié part de l'ouverture de la ville, à un écart personnel près. Il s'efface à mesure que le lien se fait, sans saut, et disparaît à 34 (attitude Amicale ou Hostile). Il compte pour l'action Influence et pour le mot d'attitude donné au récit. Il est calculé, jamais stocké. Une personne à gages ou un compagnon n'est pas concerné.
- **Le récit** reçoit une phrase réservée au MJ (ADR 0117), avec la consigne de montrer ces mœurs par la conduite des gens.

### 14.6 Mesures et budget

Anteau, 2 000 ans, 681 villes, le 27 décembre. L'écart va de 0 (les mêmes mœurs) à 1 (opposées en tout) :

| Villes | Écart moyen |
|---|---|
| reliées par une route | 0,05 |
| d'un même État | 0,07 |
| d'États différents | 0,14 à 0,16 |

Le banc de cohérence vérifie que des villes reliées restent sous 70 % de l'écart entre États (`moeurs_des_villes_reliees` : 36 % sur Anteau). Budget de la couche : 150 ms ; mesure : 110 ms. L'histoire entière passe de 1,62 s à 1,81 s sur la même machine.

## 15. Les réponses aux crises (V4-36, 27 décembre)

Une crise n'a pas un effet : elle ouvre un éventail de réponses, et la société qui la traverse en choisit une. Ce qu'elle choisit reste : une loi, une coutume, un savoir. Code : `src/core/worldgen/reponses.ts` (le catalogue, que des données), `sim/reponses.ts` (la couche).

### 15.1 Les crises et leurs réponses

La couche ne tire aucune crise. Elle lit dans le journal de l'année celles que les autres couches y ont écrites. « Subir », c'est-à-dire ne rien changer, est toujours possible.

| Crise | Ce que la société peut en garder |
|---|---|
| Épidémie | culte de pénitence · chasse aux coupables · foi perdue · quarantaine · caisse de secours · école de médecine · parents au loin · portes closes aux étrangers · prime aux naissances |
| Famine (un quart de manque au moins) | loi sur les naissances · greniers publics · rotation des cultures · abandon des plus faibles · chair des morts · culte de pénitence · parents au loin · vie de pillage |
| Sécheresse (trois ans au moins) | canaux et citernes · partage des eaux · sacrifices pour la pluie · culte de pénitence · parents au loin · vie de pillage |
| Défaite | serment de revanche · armée de métier · art des remparts · pouvoir sans partage · conseil de la ville · jour du souvenir · prime aux naissances |
| Conquête | usages du vainqueur · résistance cachée · parents au loin · culte nouveau · jour du souvenir |
| Ruine du commerce | métiers nouveaux · remise des dettes · servitude pour dettes · vie de pillage · portes closes aux étrangers · parents au loin |
| Schisme | paix des cultes · tribunal de la foi · foi perdue · lois contre une minorité · culte nouveau |
| Révolte ou sécession | charte de franchises · pouvoir sans partage · lois contre une minorité · conseil de la ville · armée de métier · chasse aux coupables · parents au loin |
| Catastrophe naturelle (3 % de morts au moins, une éruption, des sauterelles, ou un grand incendie) | art de bâtir solide · caisse de secours · culte de pénitence · jour du souvenir · chasse aux coupables · parents au loin |

Chaque ville répond pour elle-même, sauf à la défaite, à la ruine du commerce et à la révolte : l'État y répond par sa capitale, et une loi s'étend aussitôt à six de ses villes sur dix.

### 15.2 Le choix

Un tirage pondéré, à la graine de la couche. Le poids d'une réponse est sa base, multipliée selon :

- les **mœurs** de la ville (§14), sur les axes que la réponse touche ;
- sa **richesse**, et la **stabilité** de son État ;
- ses **traces** : certaines doublent la chance d'une réponse voisine (un savoir en amène un autre) ;
- ce qu'elle a **déjà vécu** : à chaque crise du même genre, elle subit un peu moins, s'organise et invente un peu plus.

Aucun facteur ne descend sous 0,1 : une ville pieuse peut fonder une école de médecine, c'est seulement plus rare. Une ville ne répond qu'une fois par génération (trente ans) au même genre de crise.

### 15.3 La trace

Une trace est gardée sur la ville : son rang au catalogue, sa force (0 à 1), l'année, la crise d'origine, et si elle vient d'ailleurs. Une ville en garde huit au plus. L'ordre du catalogue est celui des données gardées : on ajoute à la fin, on ne retire jamais.

- Elle **s'use** de 0,5 % par an, deux fois plus vite dans une ville tombée sous la moitié de sa grandeur, et s'oublie sous 0,2 : cent soixante ans si rien ne la ravive. La même réponse à une crise suivante la remet à neuf.
- Certaines **s'excluent** : une charte chasse le pouvoir sans partage, la foi perdue chasse les cultes.
- Elle **pousse les mœurs** de la ville dans son sens, d'un cinquième d'axe par siècle au plus.
- Elle **voyage**, tous les cinq ans : vers les voisines reliées, selon la distance, le commerce, l'ouverture des gens et leur goût pour elle ; de la capitale vers ses villes, pour une loi ; avec les colons d'une fondation et les réfugiés d'un exode. Une trace intime (parents au loin, abandon, chair des morts, résistance cachée, usages du vainqueur) ne se transmet pas.
- Une ville désertée perd les siennes.

### 15.4 Ce que les traces changent dans l'histoire

Chaque trace porte des facteurs, au prorata de sa force, que les autres couches lisent par `effetDe` : contagion, malades qui meurent, morts de faim, perte d'une année sèche, récolte, naissances, richesse, accueil des migrants, morts d'une catastrophe, guerres déclarées, sièges, révoltes ; et un terme de stabilité, nommé `traces` parmi les causes. Trois réponses agissent aussi sur le moment : l'exil emporte 8 % des gens, une persécution chasse la moitié des minorités, et prendre les usages du vainqueur rapproche des mœurs de sa capitale.

Une boucle à connaître : la quarantaine réduit de moitié l'étendue d'une épidémie, mais il en éclate davantage, parce que les villes épargnées ne sont pas immunisées. Le compte des vivants reste meilleur.

### 15.5 Ce que les traces deviennent dans le jeu

- **La frise** reçoit une entrée par réponse (genre `society`, famille politique, signe « ¶ »), avec sa crise pour cause. La première d'un monde est un événement majeur ; une réponse que cinq villes prennent ensemble est notable ; les autres sont des détails.
- **Le résumé** garde les traces des villes qui vivent (`present.traces`, facultatif) et le bloc Ville reçoit les siennes (`history_present.traces`). Le MJ les y lit, une ligne par trace avec son origine : « Quarantaine · an 812, après une épidémie » (esquisse B).
- **La section « Histoire »** d'une ville les cite ; celle d'un État cite ses lois, tenues par sa capitale.
- **Le régime** d'une ville les ressent par ses mœurs et par la stabilité, sans terme de plus.
- **Le récit** reçoit quatre usages au plus, réservés au MJ (ADR 0117). Les traces dures (chair des morts, sacrifices, abandon, persécution, servitude pour dettes) n'y vont que si la partie a permis les thèmes durs.
- Un monde plus ancien repart sans trace et répond à ses prochaines crises.

### 15.6 Mesures et budget

Anteau, 2 000 ans, 681 villes, le 27 décembre : environ 7 400 réponses, trois traces par ville au présent, et deux capitales prises au hasard ne partagent pas neuf traces sur dix. Le banc de cohérence le vérifie (`capitales_aux_traces_differentes`, 50 % au moins).

Les autres mesures du banc bougent vers leurs cibles : temps passé en guerre de 12 à 25 % (cible 15 à 30), villes ayant changé de maître de 56 à 61 % (60 à 90), famines longues de 52 à 49 % (30 à 50).

| | Avant | Après |
|---|---|---|
| Couche des réponses | | 0,37 s |
| Histoire entière | 1,85 s | 3,0 s |
| Instantané compressé | 94 ko | 116 ko |

La couche dépasse le budget de 150 ms du §12.9, et le total s'en éloigne : une part vient des guerres, deux fois plus nombreuses. V4-233 reprend ce budget pour toutes les couches.

## 16. Les langues de nommage (V4-37, 27 décembre)

Chaque peuple a ses sons : ses villes, ses gens et ses maisons se reconnaissent à l'oreille. Code : `src/core/worldgen/langue.ts`, `history/renommages.ts`.

### 16.1 D'où vient une langue

Trois sources ont été comparées :

| Source | Pour | Contre |
|---|---|---|
| Les bases de noms d'Azgaar, ou des listes de Wikidata | des noms attestés | ce sont des noms de villes réelles, pas de personnes ; elles n'existent plus sans import (V4-38) |
| Une génération pure | aucune donnée, aucune licence | les gens ne sonnent pas comme les villes de la carte |
| **Apprendre des villes du monde** (retenue), avec la génération pure en secours | les gens sonnent comme leurs villes ; marche avec toute carte, aucune donnée ajoutée | il faut assez de villes |

La règle, dans l'ordre : au moins dix villes de deux syllabes ou plus, la langue s'en apprend ; sinon, un peuple parent (`parentId`, lu des origines d'Azgaar) lui donne la sienne, à deux glissements de consonnes, une voyelle et quelques terminaisons près ; sinon, elle se tire d'une palette de sons, et les palettes tournent avant de se répéter. `NOTICE.md` ne change pas.

### 16.2 Ce qu'est une langue

Six petites listes : débuts de syllabe, voyelles, fins de syllabe, et des terminaisons pour les lieux, les personnes et les maisons. À l'apprentissage, on garde les sons fréquents chez ce peuple **et** plus fréquents chez lui qu'ailleurs. Un son qu'une bouche française ne dit pas sans buter est rogné. Un nom a deux ou trois syllabes ; il ne bégaie pas, n'aligne pas quatre consonnes, et les terminaisons sont épicènes, comme les prénoms d'avant.

### 16.3 Qui s'en sert

- Les règnes, les maisons et les figures de l'histoire, avant et après le présent.
- Le tirage de secours d'une personne croisée ou d'un enfant né en jeu : la langue du peuple le plus nombreux de la ville où l'on est (`history_present.tongue`). Les tables de noms du monde, quand le MJ en a, l'emportent toujours.
- Un nom déjà donné ne change pas. Un monde plus ancien garde les siens ; ses règnes suivants prennent la langue de leur État.
- Les religions gardent les noms de la carte : aucun dieu n'est nommé aujourd'hui. Un courant né dans l'histoire (§25) prend le nom de sa ville.

### 16.4 Les villes qui changent de nom

Le nom de la carte est celui du présent. Après la simulation, on remonte donc le temps : une ville prise par un État d'un autre peuple a pu porter avant un nom dans la langue de son ancien maître. C'est toujours le cas si elle a pris les usages du vainqueur (§15) ; sinon, une fois sur six, si elle a été tenue cinquante ans. Deux noms perdus au plus par ville. La section « Histoire » de la page le dit ; la frise aussi, quand le tamis garde le fait, ce qui est rare. Sur Anteau à 2 000 ans, 90 changements de nom.

Après le présent, une ville prise garde son nom : sa page le porte, et les gens de la table le connaissent.

### 16.5 Mesures

Un trieur qui a entendu cent noms de chaque peuple range ensuite plus de neuf noms sur dix du bon côté (test). Les langues pèsent 4 ko dans le résumé d'Anteau.

## 17. Le milieu de vie (V4-40, 27 décembre)

La terre explique la taille, la richesse et les mœurs des villes, et elle s'use. Code : `src/core/worldgen/milieu.ts` (ce qu'un lieu apporte), `history/sim/terres.ts` (la couche `terres`, entre le climat et les catastrophes).

### 17.1 Ce qu'un lieu apporte

- **Une fertilité**, de 0,03 à 1,3 : le sol du biome, la chaleur, l'eau et le relief. Un fleuve arrose une terre sèche.
- **Un accès** : la côte, le fleuve, le nombre et la longueur des routes. Son contraire est l'isolement.
- **Des ressources** : métal, sel, bois, pierre, métaux précieux et gemmes. L'export d'Azgaar les donne quand il a des gisements (dans la cellule de la ville ou à deux cellules près) ; sinon elles se tirent à graine fixe d'après le relief et le biome.

### 17.2 La terre explique le passé, la carte tient le présent

La carte dit combien il y a de grandes et de petites villes ; la terre dit lesquelles, dans le passé. On range donc les capacités de la carte de la plus grande à la plus petite, et on les donne aux villes de la meilleure terre à la moins bonne, avec une part de hasard (35 %) : un site moyen l'emporte parfois. Le monde nourrit ainsi autant de gens hier qu'aujourd'hui.

De la moitié de l'histoire au début de la convergence (§6), chaque ville glisse en ligne droite vers la capacité de la carte, et sa population avec elle. L'écart de départ est borné pour que ce glissement reste lent. Le glissement est linéaire et non géométrique : le second vidait le monde à mi-chemin.

### 17.3 La terre s'use

- Une ville qui vit aux limites de sa terre l'use, plus vite sur une pente, un sol sec ou irrigué. Une terre morte nourrit 55 % de moins.
- Au-delà de 40 % d'usure, elle peut **céder** (`land_ruined`), deux fois plus souvent pendant une sécheresse, qui en est alors la cause écrite. Cinq natures, selon le lieu : épuisement, ravinement, sel, poussière, déboisement. Des collines nues rendent les crues plus fréquentes.
- Elle se remet en quelques siècles si on lui en demande moins ; les bois, plus lentement.
- Au présent, la population de la carte compte déjà l'usure : la ville reste comme la carte la veut, et sa terre à bout se lit sur sa page.

### 17.4 Ce que les autres couches en font

- **Récoltes** : une famine où la terre pèse plus que le temps a pour cause `terre`, et renvoie au fait `land_ruined`.
- **Économie** : la production suit l'accès, le climat et les ressources.
- **Réponses (§15)** : une terre qui cède est une crise. Trois traces de plus : la jachère obligatoire, les terrasses, les bois gardés ; une terre pauvre pousse aussi à partir, à piller ou à changer de métiers.
- **Mœurs (§14)** : une ville isolée diverge jusqu'à moitié plus vite.
- **Guerres** : un État qui manque de métal, de sel ou de métaux précieux s'en prend 20 % plus souvent à un voisin qui en a (cause `ressource`). Deux États dont un tiers occupe toute la frontière ne se déclarent plus la guerre.

### 17.5 De près

Les métiers d'une ville importée suivent sa terre (mines, salines, coupes, pêche) ; ses habitués les portent ; ses ressources se vendent sur place. La page de la ville dit ses ressources, que le MJ peut cocher, et sa terre à bout. Le récit reçoit ce que cela change à la vie des gens, comme un secret du lieu.

### 17.6 Mesures (Anteau, 2 000 ans)

188 terres cèdent, dont 127 forêts ; 157 villes ont une terre à bout au présent ; 299 famines viennent surtout de la terre. À l'an 1 000, fertilité et taille des villes sont liées à 0,7. La couche prend 135 ms ; la simulation entière reste à 3 s, comme avant.

Deux mesures du banc de cohérence sortent un peu de leur cible, et vont à V4-232 : les villes ayant changé de maître (56 % pour 60 à 90) et les famines longues (50,1 % pour 30 à 50).

## 18. La monnaie et la dette (V4-48, 27 décembre)

La couche `monnaie` (`sim/monnaie.ts`) passe après l'économie et avant la politique. Elle ne tire **aucun dé** : chaque crise découle du trésor (§5.5), que vident les guerres, les tributs, les famines et les épidémies.

### 18.1 L'enchaînement

1. **La dette** (`debt`). Le trésor passe sous zéro : une ville marchande prête, celle qui commerce le plus parmi les villes de l'État (trois fois leur poids) et celles d'ailleurs reliées aux siennes, sauf ennemies. Personne ne prête à un État déjà enfoncé (sous −0,5 année de recette), ni à celui qui vient de faire défaut. La cause : le tribut, la guerre, le fléau, sinon le commerce.
2. **L'altération** (`debasement`). Sous −0,5, l'État met moins de métal dans ses pièces : 0,04 par an, jusqu'à la moitié. Il y gagne un dixième de recette par an. Les prix rejoignent `1 / titre` d'un quart de l'écart par an, donc jusqu'au double. La bonne monnaie revient une fois une demi-année de recette d'avance.
3. **La fin de la dette**, à −1,5 après cinq ans au moins :
   - la créancière est une ville de l'État qui pèse au moins la moitié de la capitale, et aucune des deux n'est occupée : elle **prend le pouvoir** (`capital_moved`, `byLender`) ;
   - sinon, la **banqueroute** (`bankruptcy`) : la créancière perd trois dixièmes de sa richesse, la stabilité baisse de 0,1, les relations avec l'État de la créancière de 0,3.
   - Dans les deux cas la dette est effacée, et plus personne ne prête pendant trente ans.
4. **La révolte de l'impôt** (`tax_revolt`). Des prix à 1,4 fois l'ordinaire, un trésor vide et une stabilité sous 0,6 soulèvent la plus grande ville hors de la capitale, une fois en quarante ans au plus. L'État cède en partie : il remet du métal dans ses pièces.

Une monnaie affaiblie appauvrit aussi les villes qui s'en servent (2 % par an quand les prix ont doublé). Une crise (`economic_era`) sans guerre ni fléau pendant ce temps a l'altération pour cause. La stabilité lisait déjà la dette ; sa cause remonte maintenant à l'emprunt.

Une guilde marchande ou un ordre du temple (§27) rend sa ville plus souvent prêteuse : leur effet `credit` s'ajoute dans `chercherPreteuse`.

### 18.2 En jeu

- Le résumé garde les monnaies affaiblies (`present.money` : l'État, le niveau des prix, l'événement d'origine). `presentDe` le rend par ville.
- **Les prix** (`src/core/economie/prix.ts`) : le facteur de chaque famille est multiplié par ce niveau, par-dessus la rareté et hors de sa fourchette. Le prix de base des règles ne change pas. Quand la rareté n'y est pour rien, la raison donnée est la monnaie.
- **La revente** se compte en bonne monnaie : une dévaluation ne fait pas la fortune de qui change de ville.
- Un monde plus ancien repart d'une bonne monnaie à sa prochaine année simulée. Aucune migration.

### 18.3 Mesures (Anteau, 2 000 ans)

Sur la graine de la carte : 169 dettes, 89 altérations, 63 banqueroutes, 15 créancières au pouvoir, 89 révoltes de l'impôt, et 2 États sur 9 avec une monnaie affaiblie au présent. Le banc (dix graines d'Anteau, vingt du monde d'essai) garde toutes ses fourchettes du §12.8. La couche coûte 36 à 50 ms pour 2 000 ans, sous les 150 ms de la §12.9 (`temps_monnaie`).

## 19. Les lieux d'aventure (V4-43, 27 décembre)

Un lieu d'aventure est ce qu'un fait de l'histoire a vidé. Le calcul (`history/lieuxAventure.ts`) passe après la simulation, comme les légendes et les artefacts : il ne change pas l'histoire et ne coûte rien au pas annuel.

### 19.1 D'où ils viennent

Un ou deux lieux par région, chacun né d'un fait **gardé dans la frise**. Le genre se tire d'abord, le fait ensuite : une région pleine d'épidémies garde une chance d'avoir son temple.

| Genre | Fait |
|---|---|
| Ville morte | `ruin` (elle garde son nom, son emplacement et sa page de ruine) |
| Tombeau | `state_fall`, près de la dernière capitale |
| Forteresse | `town_taken`, `war_end` |
| Lazaret | `epidemic` |
| Mine | une crise (`economic_era`), près d'une ville à 500 m d'altitude ou plus |
| Temple | `state_religion`, `schism` |
| Village | famine, sécheresse, crue, séisme, tempête, sauterelles, éruption, incendie, exode, gibier décimé, hiver des loups |
| Camp | `uprising`, `tax_revolt` |

Une région sans fait local prend une guerre de son État, sinon un âge du climat. Le lieu est à 3 à 18 km d'une ville de la carte (la distance de la ruine pour une ville morte).

Le résumé garde sept valeurs par lieu (`history.places`). Un monde créé avant ce ticket n'en a pas.

### 19.2 Ce qu'ils contiennent

`contenuDuLieu` le redéduit à graine fixe, sans rien stocker : le peuple qui l'a bâti et la langue des inscriptions, ce qui y est resté, ce qui s'y est installé, ses pièces, son piège. Les artefacts y ont leur place : la couronne dans le tombeau de son royaume, la relique ou l'épée d'une figure là où son fait s'est joué.

**Aucun chiffre n'est écrit ici** (règle 8). Un objet laissé est une fiche d'équipement du SRD, avec son prix ; un piège, une fiche du SRD à la tranche du niveau de qui entre ; les occupants, des fiches du ruleset au budget de rencontre, jamais au-dessus du niveau du personnage.

### 19.3 En jeu

1. **On en entend parler.** À l'auberge, à la taverne ou au marché, certains jours, ou en demandant (« y a-t-il des ruines par ici ? », « que sais-tu du Tombeau royal ? »). La page naît alors, avec « Ce qu'on en dit ». Le nom et la distance sont vrais ; le reste l'est une fois sur trois. Quand le fait a sa légende (§5.8), la rumeur la suit : la date décalée, les morts grossis, un dieu pour cause. La vérité est dans la section « Histoire », réservée au MJ : le récit la connaît et ne la dit pas (ADR 0117).
2. **On y va par la route** (`carteAvecLesLieux`) : un lieu connu est une étape au bout d'un sentier, avec ses heures de marche et ses imprévus. On en repart de même.
3. **On y entre.** La première fois naissent ce qu'on y voit, les pièces (leur plan se tire à la demande, avec quatre gabarits de ruine sans feu ni lumière), ce qui y est caché et le piège. Ce qui occupe le lieu attaque.
4. **On fouille, puis on prend** (« je prends le livre », « j'emporte tout ») : seul ce qui a été trouvé entre dans le sac. « Annuler ce tour » le remet à sa place.

Les repaires des puissances attendent V4-42 ; la langue de nommage d'un peuple (V4-37) nommera ces lieux quand elle sera fusionnée.

### 19.4 Mesures (Anteau)

Les 149 régions habitées ont toutes un ou deux lieux, à 200, 500, 1 000 et 2 000 ans (189 à 203 lieux), tous avec leur cause dans la frise. Le résumé grossit d'environ 15 ko.

## 20. La mémoire et le mensonge (V4-45, 28 décembre)

La frise dit ce qui s'est passé ; personne ne la lit que le MJ. Ce qu'on entend en jeu est une **version**, celle d'un peuple. Le calcul passe après la simulation et ne change pas l'histoire.

### 20.1 Ce qui se garde

Le résumé (`history/memoire.ts`) garde deux choses, à l'exclusion de toute version :

- **les faits à deux camps** (`accounts`) : au plus 80 paix, 50 sièges et 20 schismes. Ceux dont une légende est née et les derniers de chaque État passent d'abord. Une guerre compte les morts de ses deux chefs (`war_end.deaths`), dits aussi dans la frise ;
- **les noms effacés** (`erased`), un par État au plus : une maison chassée du trône, un culte que l'État a quitté (six fois sur dix). **Un nom dont plus rien ne se souviendrait n'est pas effacé** : il faut une ville d'un autre État qui a accueilli l'exil ou garde le culte, ou un temple oublié (§19).

### 20.2 Les versions

`versionDe` les redéduit à graine fixe (`history/recits.ts`). Deux personnes du même camp disent la même chose.

| | Ce que dit chaque camp |
|---|---|
| Qui a commencé | Toujours l'autre |
| Qui a gagné | Le vainqueur le dit ; le vaincu parle de trahison, ou d'une victoire à lui ; après une paix blanche, c'est l'autre qui a demandé la paix |
| Les morts | Qui gagne diminue les siens et grossit ceux d'en face ; qui perd fait l'inverse. Une légende grossit encore (§5.8) |
| Une ville prise | Reprise « de droit », ou volée et pillée |
| Un schisme | La vraie foi sauvée, ou des égarés |

Une personne garde la version de **son peuple** quand il n'est que d'un côté ; sinon celle de l'État qui tenait la ville **à l'époque** ; sinon celle de son État. Loin des deux camps, on ne tranche pas. Une légende sans deux camps change de dieu avec la ville qui la raconte.

Un nom effacé se tait chez qui l'a effacé (« on a martelé son nom sur les pierres »), jusque dans le titre de sa page, et se dit là où l'on s'en souvient.

### 20.3 Qui raconte, et comment

Nul ne raconte sans raison (`porteurDe`). Ce qui touche la ville, sa région ou son État, chacun peut le savoir : à la veillée, en chanson à l'auberge, ou par les livres d'un temple ou d'une famille noble. Ce qui est arrivé ailleurs ne se raconte que par qui voyage, qui prie (la foi, les fléaux) ou qui monte la garde (la guerre). Une ville épargnée par l'histoire se raconte ce qui est arrivé à la plus proche, le long des routes.

`choisirUnRecit` prend d'abord ce que la phrase nomme, puis le sujet demandé, puis une version jamais entendue, une histoire d'ici, et une piste vers un lieu ou un objet.

### 20.4 En jeu

1. **On demande** (« connais-tu une vieille légende ? », « parle-moi de la guerre ») à une personne ou à la cantonade ; ou l'on arrive un soir à l'auberge, et l'on chante. L'IA reçoit la version en fait établi, et n'y ajoute rien (ADR 0148).
2. **Le wiki** ouvre une page pour le fait, avec les seules versions entendues : « Selon Bran (Romnyvania) : … ». La vérité y est, dans un bloc réservé au MJ.
3. **On suit la piste** : le lieu où mène le récit se fait connaître (§19).
4. **On tranche** : les traces sur place, dans un lieu né du même fait, disent ce qui s'est passé. La page les ajoute à la suite, sans effacer les autres.

---

## 21. Les artefacts jouables (V4-51, 28 décembre)

Un artefact de l'histoire s'équipe et sert. Deux valeurs le décrivent, et l'une ne dit rien de l'autre : **ce qu'il est** (sa puissance) et **ce qu'on en dit** (sa renommée). Tout est dans `history/artefacts.ts` et `history/natureDesArtefacts.ts` ; rien n'est stocké, tout se redéduit du résumé à graine fixe.

### 21.1 Combien, et de quels faits

Le nombre suit la durée et la taille de l'histoire (`nombreDArtefacts`), 126 au plus et moins de 16 ko dans le résumé. Les genres prennent chacun leur tour, pour qu'aucun ne chasse les autres.

| Genre | Né de |
|---|---|
| Épée | Une victoire |
| Armure | La défaite qui a coûté sa capitale à un État |
| Relique, livre | Une figure d'un fléau ; un livre si elle pratiquait la magie |
| Couronne | Un royaume tombé |
| Instrument, bâton | Une figure de révolte ; un bâton si elle pratiquait la magie |
| Sceau | Une fondation |
| Bâton | Une figure qui a mené un exode |

### 21.2 Ce qu'il est, ce qu'on en dit

- **La puissance** va de rien à légendaire. Une figure qui pratiquait la magie laisse presque toujours un objet magique, et plus fort ; un fait majeur et mille ans d'âge aident un peu. **Beaucoup n'ont aucune magie.** Qui pratiquait la magie se tire d'après le rôle (`pratiquaitLaMagie`) : V4-42 remplacera ce seul endroit.
- **Le but** (vaincre, protéger, régner, guérir, sceller) vient du genre, avec une part de hasard. Il oriente le choix de la fiche.
- **La renommée** va d'oublié à connu de tous : les légendes (§5.8), les récits gardés (§20.1), l'importance de la figure. Une maison effacée emporte ses objets dans l'oubli.

Seul un artefact qui porte une vraie magie marque la terre (V4-99) ou maudit un lieu (V4-240).

### 21.3 De l'origine aux propriétés

La table `PROPRIETES` donne, par genre, des **clés de fiches** d'objets magiques du SRD et les buts qu'elles servent ; aucun chiffre. La rareté se lit sur la fiche **du ruleset de la partie**. Le moteur prend une fiche de la rareté voulue, qui sert le but si possible ; à défaut une plus modeste, jamais une plus forte ; sans aucune, l'objet est ordinaire.

### 21.4 En jeu

1. **On le trouve** dans un lieu d'aventure (§19) et on le prend. Il entre dans le sac sous son nom, avec l'apparence d'un objet ordinaire (« Épée de Marn (Épée longue) »), marqué non identifié, **qu'il soit magique ou non**. Son identité est rangée à part (V4-95).
2. **Sa page** naît, avec « Ce qu'on en dit », vrai ou faux. Ce qu'il est, sa renommée et qui le veut sont dans l'infobox réservée au MJ.
3. **Sa nature se découvre** comme pour tout objet : une heure d'étude, le sort Identification, ou en s'en servant. La page l'écrit alors, à la suite de la rumeur.

### 21.5 Qui le veut

`pretendantsDe`, d'après la renommée et jamais la puissance : personne pour un objet oublié, trois au plus. Dans l'ordre : la maison de la figure (pour une couronne, celle d'une figure du royaume tombé), le clergé pour ce qui guérit ou scelle, l'État, une personne qui collectionne dans une grande ville.

### 21.6 La convoitise

Le personnage qui porte **au vu de tous** un artefact connu de tout un pays, dans une ville où un prétendant a des gens, y laisse un tort (`intrigues/convoitise.ts`) : une dépossession, dont il est l'auteur, une fois par objet et par prétendant dans chaque ville. Les suites ordinaires (`intrigues.md` §13) font le reste : on se plaint, on demande réparation, on fait chanter, on se venge, et les attitudes suivent. Un objet caché ne se remarque pas.

## 22. La longévité des espèces (V4-41, 27 décembre)

Tous les peuples ne vivent pas le même temps, et cela change leurs naissances, leur mémoire et leurs règnes. Code : `src/core/worldgen/longevite.ts` (les rythmes), `history/sim/longevite.ts` (la simulation), `history/memoire.ts` (les témoins).

### 22.1 D'où viennent les âges

- La longévité se lit sur la **fiche de l'espèce** (bloc `species_traits`, `lifespan`), jamais dans une table du code : `services/longevites.ts`. Pour « jusqu'à » ou un intervalle, on garde le plus grand âge dit.
- L'âge adulte est `adult_age` si la fiche le donne, sinon un cinquième de la vie (18 ans pour 90).
- Un lignage prend l'âge de son espèce ; une fiche muette, celui de la fiche officielle de même clé.
- La vie de référence est de 90 ans. **Un peuple sans espèce, ou d'une espèce de 90 ans, vit exactement comme avant ce ticket.**

### 22.2 L'espèce d'un peuple

- Une carte d'Azgaar ne dit pas l'espèce de ses peuples. D'office, elle vient de leur langue (« Elven », « Dwarven »…), sinon Humain. Un peuple issu d'un autre garde toujours son espèce.
- L'écran « Nouvelle partie » liste toutes les espèces **du jeu de règles de la partie** (V4-419) et peut les tirer selon leur présence, à graine fixe : absente 0, rare 0,2, au hasard 1, courante 8, dominante 30. L'espèce humaine « au hasard » garde un peu plus d'un tiers des peuples ; tout « au hasard » redonne donc le tirage de V4-41. Toutes absentes est refusé.
- Le choix peuple par peuple ne reste que pour une carte importée, et l'emporte sur les parts.
- L'import depuis l'accueil n'applique que ce que dit la langue.
- L'espèce est copiée dans le monde à sa création (`cultures[].species`) : l'histoire ne change pas si la fiche change ensuite.

### 22.3 Ce que cela change dans l'histoire

Soit *f* la longévité divisée par 90.

| Quoi | Règle | À 750 ans de vie |
|---|---|---|
| Naissances d'une ville, et part d'un peuple dans une ville mêlée | × *f* puissance −0,7, entre 0,2 et 1,2 | cinq fois moins |
| Dérive des mœurs, oubli des rancunes, usure des relations | × *f* puissance −0,6, entre 0,25 et 1,2 | quatre fois moins vite |
| Durée d'un règne | × *f*, jamais plus que de l'âge adulte à la fin de la vie | de l'ordre de deux siècles |
| Âge des figures | × *f*, jamais enfant au moment d'agir | vit encore des siècles après |
| Légendes d'une ville | d'autant moins déformées qu'on y oublie lentement | presque fidèles |

Le présent de la carte reste tenu (§6), même pour un peuple qui a peu d'enfants. Après le présent, les successions suivent la même mesure (`apres.ts`), et les PNJ du wiki vieillissent selon la fiche de leur espèce (`annees.ts`).

### 22.4 Les témoins

- La page d'une ville garde au plus douze faits de son histoire (maîtres, fléaux, refondation, ancien nom), aussi loin que vit l'espèce la plus âgée de ses habitants (`history_present.memory`, avec `species`).
- En partie, le moteur compare chaque fait à l'âge des présents **qui vivent ici** : le personnel et les habitués calculés, et les PNJ du wiki qui y travaillent. Une personne se souvient de ce qu'elle a vu à partir de 8 ans. Qui est de passage n'est témoin de rien.
- Le récit reçoit au plus deux témoins et trois faits chacun, parmi les secrets du lieu, avec la consigne d'en parler comme d'un souvenir.
- Une personne calculée a un âge fixe, tiré dans sa tranche à la mesure de son espèce, et son espèce se lit sur son étiquette : « aubergiste, âgé·e (elfe) ».

### 22.5 Mesures (Anteau, 2 000 ans, espèces tirées au sort)

Le temps de calcul ne bouge pas. 50 villes sur 74 ont une mémoire (34 sans espèces), avec 2,8 faits en moyenne au lieu de 0,6.

### 22.6 Une longévité réglée, et « sans âge » (V4-419)

- À la création, chaque espèce peut recevoir une autre longévité, de 20 à 9 999 ans, ou « sans âge », qui vaut 10 000 ans : plus long que toute histoire simulée, et une simple grande vie pour tous les calculs du §22.3.
- La valeur est copiée sur le peuple (`cultures[].species`) ; la fiche de l'espèce n'est jamais touchée. L'âge adulte de la fiche tient, sauf s'il dépasse la nouvelle vie.
- En jeu, les PNJ du monde suivent la valeur du monde, lignages compris, avant celle de la fiche.
- Mesuré sur le petit monde d'essai (six graines, 2 000 ans, un peuple sur deux sans âge) : l'histoire va au bout, sans invariant rompu de plus que sans espèces.

## 23. Les règles de succession (V4-44, 27 décembre)

Chaque royaume a sa façon de choisir qui règne, et c'est elle qui fabrique les crises. Code : `src/core/worldgen/succession.ts` (les lois et leurs phrases), `history/sim/successions.ts` (la simulation), `history/sim/trones.ts` (l'état des trônes), `history/lineages.ts` (les maisons).

### 23.1 Les lois

Tirées une fois, à graine fixe, d'après les mœurs de la capitale (§14). Aucune société n'est condamnée à une seule loi.

| Loi | Ce qui la rend probable | Ce qu'elle risque |
|---|---|---|
| L'aînesse | la tradition, l'ordre | peu de crises, mais un trône parfois vide ou un enfant sur le trône |
| Le partage entre héritiers | l'entraide, la tradition | le royaume éclate |
| L'élection | la liberté | un vote contesté ; le trône change souvent de maison |
| La désignation | l'autorité, la force | un choix contesté |

Qui peut régner : tout le monde, les hommes seuls ou les femmes seules (à égalité). Une société fermée réserve plus souvent le trône, et reste alors plus souvent sans héritier.

### 23.2 Ce qui arrive à la fin d'un règne

| Fait | Quand | Effet |
|---|---|---|
| Régence | qui hérite est encore enfant (3 à 13 ans) | la stabilité visée baisse de 0,06 |
| Crise | personne n'hérite, plusieurs prétendent, le vote ou le choix est contesté ; plus souvent dans un royaume fragile | la stabilité tombe de 0,15, et sa cible de 0,3 pendant 1 à 6 ans ; une crise sur quatre change la loi |
| Partage | au moins six villes, loi du partage | une couronne neuve prend les villes les plus proches de son siège, avec la même loi |
| Union | trône vide, et un mariage de moins de 80 ans avec le voisin | un royaume se fond dans l'autre ; un État de la carte garde sa couronne, sous celle du voisin |
| Mariage | succession calme, voisin ami | les relations montent, et chacun gagne un droit sur le trône de l'autre |

Chaque fait est au journal (`succession:<année>:<État>:<issue>`) avec la fin de règne qui l'a causé ; une crise dit aussi sa raison. Dans la fenêtre de convergence (§6), ni partage ni union : la carte reprend la main.

### 23.3 Les maisons

- Une usurpation arrive une fois sur trois juste après une crise.
- Une élection porte une autre maison une fois sur deux, une désignation une fois sur cinq : une maison qui a déjà régné, ou une maison neuve. Personne n'est renversé, donc aucune rancune n'en naît.
- Après le présent, les règnes finissent aux dates que la simulation a jouées et suivent la même loi (`apres.ts`). Un monde sans simulation gardée tire ses règnes comme avant.

### 23.4 Ce que le jeu en montre

- Le résumé garde les trônes du présent (`present.thrones`), et la page d'une ville celui dont elle dépend (`history_present.throne`) : une ligne « Trône » dans le bloc « Ville ».
- La section « Histoire » d'un État dit sa loi et le trouble en cours.
- Le récit le reçoit parmi les secrets du lieu ; une régence ou une crise voisine arrive en rumeur, avec sa source.
- Les traits des enfants (qui ressemble à qui) attendent les traits hérités de V4-33.

### 23.5 Mesures (Anteau, 2 000 ans)

855 règnes, 99 crises, 54 régences, 86 mariages, 17 partages et 7 unions ; l'histoire complète prend 3 à 3,5 s. Le banc de cohérence (§12.8) passe de 21 à 19 écarts : les villes changent maintenant de maître assez souvent.

## 24. La violence des sociétés (V4-50, 28 décembre)

La violence d'une société a des formes, des causes et des suites. Le moteur en fait des faits ; ce que le récit en montre dépend des réglages de la partie. Code : `src/core/worldgen/violence.ts` (les marques), `violenceEnVille.ts` (le présent d'une ville), `history/sim/violences.ts` (la couche).

### 24.1 Cinq formes

| Forme | Ce qu'elle recouvre | Ce qui la fait monter | Ce qui la fait baisser |
|---|---|---|---|
| Privée | rixes, duels, vengeances de familles, coups dans les foyers | misère, faim, cohésion perdue, foule, goût des armes, un vieux sac | entraide, prospérité |
| Du crime | bandes, brigandage, enlèvements | criminalité, misère, faim, guerre et ses soldats perdus, vie de pillage | garde présente, prospérité |
| Du pouvoir | arrestations, supplices, purges, persécution | emprise, pouvoir sans partage, lois contre une minorité, tribunal de la foi, corruption | liberté, charte, conseil |
| La servitude | servitude pour dettes, travail forcé, captifs | servitude pour dettes, persécution, guerre | charte, remise des dettes |
| De guerre | batailles, sacs, massacres, fuites | guerre en cours, sac de moins de trente ans, réfugiés, serment de revanche | la paix |

`violenceDeLaVille` rend pour chaque forme un niveau (0 à 1, jamais montré), ses deux causes les plus lourdes en mots, et ce que la ville en fait : on l'**admet**, la loi la **punit** (V4-47), ou tout le monde sait et se **tait**. Rien n'est stocké (règle 16). Le commerce d'êtres humains et ses routes attendent V4-219 : ici, seule compte la place de la servitude dans une ville.

### 24.2 Dans la simulation : trois drames, toujours avec leur cause

La couche `violences` passe après les réponses aux crises. Chacun de ses faits (`violence:<année>:<ville>:<forme>`) cite un événement d'une autre couche.

| Drame | Quand | Chance | Ce qu'il fait |
|---|---|---|---|
| Sac | une ville est prise au siège | 0,3 × le goût des armes du vainqueur (jusqu'à ×1,7), ses rancunes (jusqu'à ×2,5), des murailles qui ont tenu (×1,4), un peuple étranger (×1,3), 0,85 au plus | 4 à 16 % de morts, 5 à 15 % de gens en fuite, la moitié de la richesse perdue ; une rancune de 2 pour l'État vaincu |
| Massacre | une famine, une épidémie, une sécheresse, des sauterelles ou un incendie touche une ville où une minorité est déjà persécutée ou accusée (§15) | 0,2 ou 0,07, plus dans une ville fermée ; une fois par génération | 5 à 25 % de morts dans la minorité la plus nombreuse ; la moitié des minorités part |
| Purge | un soulèvement, une sécession ou une crise de succession, sous un pouvoir sans partage ou dans une société d'autorité | 0,35 ou 0,12 ; une fois par génération | quelques morts pour mille dans la capitale |

Un sac s'écrit l'année du siège. L'identifiant de sa guerre ne se fixe qu'à la paix : `relierLesCauses` corrige le lien si un allié est tombé entre-temps. Même une rancune tenace ne rouvre pas une guerre l'année où l'on signe la paix.

### 24.3 Des marques qui durent

Chaque drame laisse une marque sur la ville : année, forme, force, qui l'a fait, le peuple visé. Elle perd 4 millièmes de force par an, moins vite chez un peuple qui vit longtemps (§22), et s'oublie sous 0,2 : un sac se lit encore un siècle plus tard. Quatre marques au plus. Une ville marquée se ferme un peu aux étrangers.

Le résumé garde les marques (`present.scars`), la page d'une ville aussi (`history_present.scars`). La frise les écrit au genre « traumatisme », toujours sobrement ; elles entrent dans la section « Histoire », dans ce que les témoins ont vu (§22.4) et dans les légendes. Les gens en fuite comptent parmi les réfugiés de la ville qui les reçoit.

### 24.4 En partie

- **La ville** : le récit reçoit, réservé au MJ, les formes marquées, leurs causes et ce que la ville en fait. Le bloc « Ville » les dit au MJ sur une ligne « Violence ».
- **Les gens** : une personne calculée peut porter sa part (`passeViolent`) : orpheline, veuve, estropiée, captive revenue, témoin, soldat, bourreau, dénonciatrice… Ce passé vient d'une marque de la ville qu'elle a l'âge d'avoir vécue, ou des formes où la ville baigne ; il est le même à chaque visite, et se donne au récit comme un secret, deux personnes par tour au plus. Une fiche écrite à la main n'en reçoit jamais : le wiki l'emporte.
- **Les événements** : six types de plus au catalogue de la vie en ville (duel, coups dans un foyer, châtiment public, travail forcé, vendetta, enlèvement), et une fréquence des événements violents réglée par l'histoire de la ville (`facteurDeViolence`), en plus de son régime.
- **Les suites** : ce que le personnage commet suit la loi du lieu et sa réputation (`specs/vie-du-monde.md` §18).

### 24.5 Sobre ou montré

Chaque fait existe en trois couches : la phrase sobre, toujours dite ; ce que montre la « violence crue » ; ce que nomment les « thèmes durs ». Réglages coupés, le moteur a les mêmes faits et n'en donne que la première.

Les violences sexuelles n'existent que dans la troisième couche : un fait du passé, dit en un mot, avec la consigne de ne jamais le mettre en scène, quel que soit le ton. Aucune ne vise un enfant : qui était enfant au moment d'un drame y a perdu les siens, l'a vu ou a fui, rien d'autre.

### 24.6 Mesures (Anteau, 2 000 ans)

968 guerres et 515 villes prises donnent 211 sacs, 63 massacres et 20 purges ; 15 villes sur 681 portent encore une marque au présent. La couche prend moins de 0,1 s. Les morts d'une ville comptent dans sa population : ses pertes restent dans les bornes du banc (§12.8).

## 25. Les courants religieux (V4-52, 28 décembre)

Une religion est une **famille de courants** qui naissent, vivent côte à côte et durent jusqu'au présent. Code : `src/core/worldgen/courants.ts` (les données et les phrases), `history/sim/religions.ts` (la vie des courants).

### 25.1 Un arbre

Chaque courant a une mère ; sa famille est la religion au bout de la chaîne (`racine`). Une ville a des parts de courants. Sa famille première est celle qui réunit le plus de fidèles, son courant premier le plus suivi de cette famille.

**La carte donne la famille d'une ville, jamais ses courants.** Dans la fenêtre de convergence (§12.5), la famille de la carte remonte à 60 % de la ville au moins, et ses courants gardent leurs proportions : aucun ne disparaît pour rejoindre le présent.

### 25.2 Ce qui fait naître un courant

La couche `courants` passe en fin d'année : elle lit ce que toutes les autres ont écrit. On répond à un schisme (§15) l'année suivante.

| Motif | Fait d'une autre couche | Chance | Qui suit |
|---|---|---|---|
| guerre | deux États de même courant en guerre depuis cinq ans | 0,06 par an | un des deux royaumes |
| chute | un État tombe | 0,3 | ses villes |
| pouvoir | un État naît, une succession se dispute | 0,05 | le royaume : il veut son propre clergé |
| peuple | une ville passe sous un maître d'un autre peuple | 0,12 | elle, et ses voisines du même peuple |
| crise | une réponse qui remue la foi (culte de pénitence, culte nouveau, tribunal, foi perdue, sacrifices) | 0,03 | la moitié des fidèles des villes touchées |
| exode | des gens arrivent en ville | 0,012 | la moitié des fidèles de leurs villes d'accueil |
| mœurs | deux cours de même courant s'écartent de 15 % ou plus (§14) | 0,004 par an | le royaume qui s'éloigne |

**Plus une foi est grande, plus elle se divise** (`chanceDeDivision`) : la chance monte avec sa part des fidèles, ses États et ses peuples (×4 au plus), et tombe à zéro quand la famille compte déjà trop de courants pour sa taille. Au plus 48 naissances par histoire, réparties sur les siècles.

Un courant né d'une crise, d'un exode ou des mœurs a une figure (« prophète », `figures.ts`) : quelqu'un a prêché.

### 25.3 Ce qui le distingue

Deux ou trois écarts avec sa mère, tirés d'une liste fermée de dix-neuf (`ECARTS`) : le rite, le clergé, le trône, la richesse, les armes, les étrangers, la magie, la langue des prières, le jeûne, le mariage des prêtres. Le motif et les mœurs du lieu pèsent sur le tirage ; deux écarts contraires ne vont jamais ensemble. Chacun pousse lentement les mœurs des villes où son courant est le premier. La liste ne s'allonge que par la fin : les données gardées la citent par rang.

### 25.4 Les rapports entre fois

Ce qu'un trône fait d'une autre foi (`rapportDesFois`) vient des mœurs de sa cour, de la parenté des deux courants, de leurs écarts contraires et de sa loi (paix des cultes, tribunal de la foi, lois d'exception).

| Rapport | Glissement vers la foi du trône | Elle s'arrête à |
|---|---|---|
| entente | ×0,3 | 60 % de la ville |
| mépris | ×1 | 85 % |
| persécution | ×3 | 97 % |

Un peuple qui n'est pas celui de la cour garde mieux ses prières : ×0,4, et 65 % au plus sans persécution. Une foi persécutée par le voisin est une cause de guerre (`foi`). Un courant jeune gagne pendant deux siècles sur les siens, jamais sur une autre foi. Une religion organisée convertit d'autant moins qu'elle est déjà grande ou divisée : c'est le frein à la boule de neige.

Tous les vingt-cinq ans, un courant peut **s'éteindre** (moins de 0,03 % des fidèles), **rentrer dans sa mère** (vieux, petit, sans trône et sans rien qui les oppose) ou **devenir une religion à part** (trois siècles, un trône, un quart de sa famille).

**Des guerres qui ne se rouvrent plus sans fin.** Depuis la dette (§18), un État au trésor sous −1 déclarait la guerre, puis demandait aussitôt la paix, chaque année. Il n'en déclare plus, et même une rancune tenace laisse passer cinq ans après une paix. Sur Anteau, les guerres reprises dans les trois ans passent de 1 408 à 1.

### 25.5 En jeu

- **La ville** : le résumé garde les courants vivants et ce que chaque ville pratique (`present.creeds`, `present.faiths`, quatre par ville). Le bloc « Ville » les dit au MJ, ligne « Foi » : le plus suivi, les admis, ceux qu'on pratique en cachette.
- **Les gens** : une personne calculée a sa foi (`foiDeLaPersonne`), la même à chaque visite. Le récit reçoit, réservé au MJ, les courants de la ville et la foi de trois présents au plus, quand elle n'est pas celle de tout le monde ; une foi persécutée ne se dit jamais d'elle-même. Une fiche écrite à la main n'en reçoit pas.
- **Les lieux** (V4-326, `lieuxOrdinaires.ts`, `lieuxDeCulte.ts`) : un temple pour la foi la plus suivie, une chapelle par foi admise ; une foi pourchassée n'a qu'un lieu caché, que seuls les siens indiquent.
- **L'accueil** (V4-326) : le clergé d'un lieu fait payer ses sorts un quart de moins aux siens, un quart de plus à une autre foi, et refuse une foi pourchassée ici. La foi du personnage se lit dans l'infobox de sa page (« Foi », « Religion »…). L'assistant de création l'y écrit, choisie parmi les fois pratiquées au grand jour, ou libre.
- **La frise** : le genre « Religion » (`faith`, signe « ∴ », violet), dans sa propre famille « croyances ».

### 25.6 Bornes et mesures

À 2 000 ans, **deux familles réunies ne dépassent pas 60 % des fidèles**, et une famille au moins compte trois courants vivants : le test le vérifie sur dix graines. Sur dix histoires d'Anteau : 22 à 39 % pour les deux premières, 29 à 39 courants vivants sur 40 à 48 nés, 17 à 92 guerres au nom de la foi. La couche `courants` prend 0,2 à 0,4 s ; le budget d'ensemble est l'affaire de V4-233.

### 25.7 Ce qu'une foi enseigne (V4-384)

Code : `doctrineFaits.ts`, `doctrine.ts`, `src/i18n/doctrineFr.ts`. Rien n'est écrit d'avance, et la doctrine elle-même n'est pas gardée : le présent garde des **faits** (`present.doctrines`, au même rang que `creeds`), et `doctrineDe` en déduit le reste à chaque lecture (règle 16).

| Ce qu'on en dit | D'où cela sort | Change avec l'histoire |
|---|---|---|
| la forme (douze) | la carte (`form`), sinon tirée selon le genre de la religion | non |
| les dieux et leur domaine | le dieu de la carte (son épithète dit son domaine), puis les formes du peuple, son climat, la forme de la foi ; les noms sont dans la langue du peuple | non : un courant garde ceux de sa mère |
| l'après, l'heure de la prière, l'offrande | tirés, pesés par la forme et le premier dieu | non |
| le signe, la naissance, la majorité, le deuil, les arts | la culture du peuple où elle est née (`culture/`) | peu |
| les valeurs et leurs dogmes | ce que tiennent ses fidèles, surtout ce qui les distingue du monde, puis ses écarts (§25.3) et ceux de sa lignée qu'elle n'a pas reniés | oui |
| ce qu'elle condamne et ce qu'elle admet | les pratiques jugées par ces valeurs (`specs/societes.md` §1), là où elle s'écarte du jugement commun | oui |

Une histoire d'avant V4-384 n'a pas ces faits : l'assistant de création les déduit de ce qu'elle garde (`doctrinesDAvant`), avec les mêmes dieux.

### 25.8 Une foi jugée à ses rites (V5-80)

Code : `foiJugee.ts`, `history/sim/religions.ts`, `core/rules/foiEnVue.ts`, `services/foiEnVue.ts`. Réglage du monde « Les fois » (`fois`) : « simple » par défaut, l'histoire reste alors identique à l'octet ; « vivantes », ce qui suit.

**Aucune foi n'est mauvaise en soi : seul l'écart avec le lieu compte.** Chaque foi honore ou condamne des actes (`avisDeLaFoi`, `specs/regles-sans-classes.md` §7.7). Un lieu la juge sur deux choses :

- **l'accord** : ce que les gens d'ici pensent de ces actes, avec leurs propres valeurs. Un peuple guerrier approuve une foi du sang et se méfie d'une foi sans armes ; un peuple paisible, l'inverse. L'accord que presque toutes les fois ont avec tout le monde (soigner est bien, tuer est mal) ne compte pas ;
- **les délits** : les actes qu'elle honore et que la loi d'ici punit, d'autant plus lourds que la peine l'est et que les gens les réprouvent.

La note, entre −0,7 et 0,7, s'ajoute au rapport du §25.4 ; les effets sont ceux qui existaient. **La foi de la cour n'est jamais jugée** : c'est la loi qui plie. La première fois qu'un État pourchasse une foi pour ses rites, et non pour ses querelles, l'histoire l'écrit (`faith`, forme `outlawed`) avec l'acte en cause ; l'extinction d'une foi cite la dernière de ces mises hors la loi.

**En jeu (solo)**, l'état vit dans la scène (`scene.foiEnVue`), donc « Annuler ce tour » le remet.

- **Il faut savoir.** Une personne apprend la foi du personnage en le voyant prier, en voyant le signe qu'il porte, en l'entendant le dire, ou par le bruit, qui part le lendemain et grandit avec les témoins et les jours (80 % de la ville au plus). Qui ne sait pas ne change pas d'attitude.
- **Ce que cela change**, une seule fois par personne, à l'amitié et à la confiance : accueillie +5, indifférente 0, méfiance −8, mépris −18, pourchassée −25 *(choix maison)*. Qui suit la même foi y gagne toujours 10 ; si cette foi se cache ici, rien ne le dit à qui joue.
- **Un rite vu d'une foi pourchassée** est un sacrilège, et la garde le juge comme tel. Les autres actes (tuer, voler) étaient déjà des délits.
- **Cacher sa foi** : ne rien dire, ranger le signe, ou prier en cachette, un jet de Discrétion contre 10, plus un par personne au-delà de la première, 15 au plus.
- **Où cela se voit** : une ligne dans la carte « Ta tenue et l'usage » du volet Réputation (ce qu'on pense de sa foi n'y est dit qu'une fois qu'elle est connue ici), et pour le MJ, ce qu'on pense de chaque foi de la ville.

**Mesures**, dix histoires d'Anteau de 1 000 ans : voir le ticket V5-80.

## 26. Les puissances et la magie (V4-42, 28 décembre)

Un dragon, un archimage, une terre hantée ne sont ni un État ni un peuple, et pèsent sur les deux. Code : `src/core/worldgen/puissances.ts` (les données et les phrases), `history/sim/puissances.ts` (la couche).

### 26.1 Cinq genres, quatre conduites

Une **puissance** est une créature ou une personne hors du commun qui s'installe près d'une ville et tient sa région. La liste est fermée ; elle ne s'allonge que par la fin.

| Genre | Ce qui l'attire | Conduites possibles | Ce qu'elle laisse |
|---|---|---|---|
| Dragon (`dragon`) | un âge d'or (la ville la plus riche du royaume), une ville morte, un sac | rançonne, dépeuple, protège | un antre |
| Archimage (`archmage`) | un âge d'or ou une paix, dans une ville où la magie est connue | règne, protège, rançonne | une tour |
| Seigneur des morts (`undead_lord`) | une ville morte, un sac, un massacre, une grande épidémie | dépeuple, règne | une terre maudite |
| Fiélon (`fiend`) | un sortilège qui a mal tourné, un massacre | dépeuple, rançonne, règne | une terre maudite |
| Gardien (`guardian`) | une catastrophe, une terre à bout | protège | une terre sacrée |

| Conduite | Ce que vit la région, chaque année |
|---|---|
| Dépeuple | 1,4 % des gens meurent ou s'en vont ; les routes ne portent plus que la moitié de leur commerce |
| Rançonne | 0,5 % des gens ; le commerce tombe à 60 %, la richesse s'use de 2 % |
| Règne | rien ne se perd, mais le commerce tombe à 85 % : c'est elle qu'on paie |
| Protège | les morts d'une catastrophe et d'un sac sont de moitié |

La ville du siège prend l'effet entier, le reste de la région 70 %. Aucun chiffre de règle ici (règle 8) : une puissance ne se rencontre en jeu que par la menace qu'elle envoie (§26.6), dont les créatures viennent du ruleset de la partie.

### 26.2 Une vie : une cause, une durée, une fin

La couche `puissances` passe après les mœurs et avant les réponses : ce qu'elle écrit peut appeler une réponse la même année.

- **Elle s'installe** (`power_rise`) quand un fait du journal l'attire ; ce fait est sa cause. Une région n'en a qu'une à la fois, et souffle un siècle après son départ. Le monde en porte au plus une pour soixante villes : plus il y en a, moins il en vient.
- **Elle dure** dix ans au moins, puis chaque année peut être la dernière : une cinquantaine d'années en moyenne pour une puissance hostile, un bon siècle pour les autres ; cinq fois plus pour qui creuse un grand donjon (§32.9).
- **Elle finit** (`power_end`) tuée, endormie ou partie. On tue d'autant mieux une puissance hostile que le royaume a le goût des armes et que la magie y est connue. Une région sans plus personne la fait partir.

### 26.3 La magie dans la société

Chaque ville a sa **magie**, de 0 à 1 : la place qu'elle y tient, d'où l'on tire la part des gens qui la pratiquent (deux pour cent au plus). Elle se relit tous les dix ans et tend lentement vers ce que la ville est : ses mœurs (le goût du nouveau et l'ouverture la font monter, la piété la freine), une source naturelle sur place (`sourcesMagiques.ts`), une école de magie ou un interdit (§15), une foi première qui tient la magie pour un don ou pour une faute (§25), un archimage qui règne. L'école et le tribunal de la foi (§27.2) y comptent pour moitié d'une école de magie et d'un interdit.

Elle ouvre des réponses à une crise, d'autant plus probables que la ville est magique, jamais sans magie :

| Trace | Après | Effet |
|---|---|---|
| Cercle de guérison | une épidémie | la moitié des malades survit de plus |
| Pain de magie | une famine | la moitié des morts de faim en moins |
| Pluies appelées | une sécheresse | une année sèche coûte moitié moins |
| École de magie | une catastrophe, une défaite, un sortilège qui a mal tourné | la magie monte, la richesse aussi |
| Interdit de la magie | un sortilège qui a mal tourné | la magie tombe |

Et elle en cause une : dans une ville magique qu'une crise vient de frapper, quelqu'un peut tenter trop grand. Le **sortilège qui tourne mal** (`magic_disaster`) tue 3 à 12 % des gens et maudit la terre. C'est une crise à part entière (§15).

### 26.4 Les terres marquées

Une ville, vivante ou morte, peut porter une marque, une seule : **maudite** (le départ d'un seigneur des morts ou d'un fiélon, un sortilège qui a mal tourné, parfois un massacre) ou **sacrée** (le départ d'un gardien, le lieu où est né un courant).

- Une terre maudite nourrit jusqu'à 45 % de gens en moins et se vide un peu chaque année ; morte, personne ne la refonde tant que la marque est vive. Elle s'oublie en trois siècles au plus.
- Une terre sacrée attire : jusqu'à 12 % de gens en plus. Elle s'oublie en quatre à cinq siècles.

**La carte l'emporte.** Dans la fenêtre de convergence (§12.5), puissances et terres marquées cessent de peser sur le nombre de gens : la population de la carte les compte déjà. Celles nées après le présent pèsent de nouveau.

### 26.5 L'empreinte magique

La couche garde les faits que lit `faitsMagiques` (V4-98) : une guerre entre deux cours où la magie est connue marque la ville où elle s'est jouée (`mage_war`) ; un sortilège qui a mal tourné (`magic_disaster`), une puissance (`power`) et une terre marquée (`marked_place`) marquent la leur. Leurs forces, leur montée et leur effacement restent dans `empreinte.ts`.

### 26.6 En jeu

- **La page d'une ville** dit la puissance qui la tient (son nom, ce qu'elle est, ce qu'elle fait, depuis quand, et si son repaire est là), la place de la magie en une phrase, et la marque de la terre. Rien à dire, aucune ligne. Le régime de la ville (§ `regime.ts`) en tient compte : une puissance hostile lui ôte de la prospérité et de la stabilité, une puissance qui règne raffermit la poigne.
- **Le récit** reçoit les trois comme un secret du MJ (`secretDesPuissances`) : les gestes et les silences, jamais la leçon.
- **Les menaces** (`threats.ts`) : une puissance hostile de la région et une terre maudite sont des causes, et choisissent le genre de menace. Une puissance qui protège n'en est jamais une.
- **Les lieux d'aventure** (§19) : la fin d'une puissance laisse un **antre** à son nom ; un sortilège qui a mal tourné vide un village.
- **Les artefacts** (§21) : qui pratiquait la magie se tire désormais d'après la magie du lieu où cette vie s'est jouée. La liste est gardée dans le résumé (`mages`), pour que la nature d'un artefact ne change pas quand les années passent.

Une histoire simulée avant ce ticket n'a rien de tout cela : aucune ligne, aucun effet ; si l'on y joue des années de plus, la magie s'y pose à la première.

### 26.7 Mesures

Anteau (681 villes), 2 000 ans, dix graines au banc de cohérence : toutes les fourchettes du §12.8 tiennent. Sur deux graines suivies de près : 36 et 47 puissances venues, 32 et 43 finies, 4 en place au présent ; 8 et 23 sortilèges qui ont mal tourné ; 18 et 32 terres marquées. La couche coûte environ 160 ms dans le conteneur, code compilé, pour un budget de 150 (V4-233 mesure sur le poste de l'auteur) ; le temps de toute l'histoire n'a pas bougé.

Le banc a montré au passage un défaut plus ancien : quand deux États étaient liés par deux guerres nées la même année, la paix de l'une refermait la période de l'autre, et une ville pouvait s'enrichir pendant que sa guerre durait encore. Corrigé dans `guerres.ts` (`faireLaPaix`).

## 27. La société : classes et institutions (V4-39, 28 décembre)

Ce qui structure une ville de l'intérieur. Code : `src/core/worldgen/societe.ts` (les données), `history/sim/societe.ts` (la couche), `src/core/worldgen/societeEnVille.ts` (vue de près). Le §26 est celui des monstres et de la magie (V4-42).

### 27.1 Les classes ne se gardent pas

Cinq parts, de somme 1 : qui possède, qui travaille, qui prie, qui porte les armes, qu'on tient à l'écart. `classesDe` les recalcule (règle 16) de ce qui les fait : richesse, `misere` (§13.1), piété et goût de la guerre (§14), commerce (liens ouverts et port), garnison (guerre en cours, armée de métier, ordre militaire), force des guildes et du temple, part asservie (§13.6). Le travail est ce qui reste, et il en reste toujours 5 % au moins.

`tensionDesClasses` monte quand beaucoup de gens sont à l'écart et que peu possèdent beaucoup ; des soldats la font baisser. Elle multiplie la chance d'une révolte, jusqu'à ×1,8.

### 27.2 Les institutions ont une vie

Dix, dans une liste fermée (`INSTITUTIONS`, on ajoute à la fin) : guilde marchande, corps de métiers, ordre du temple, ordre militaire, école, conseil de la ville, maison de secours, tribunal de la foi, confrérie de pénitence, compagnie de l'ombre. Une ville en tient quatre au plus.

- **Elles naissent** d'une réponse à une crise (§15) qui les appelle, deux fois sur trois ; ou d'un terreau (taille, richesse, commerce, mœurs), quatre chances sur mille par an.
- **Elles pèsent** de 0 à 1 : +0,01 par an tant qu'une trace ou un terreau les porte, −0,0065 sinon, trois fois plus vite dans la misère.
- **Elles finissent** pour une cause écrite au journal : le prince (une loi contraire du royaume, 2 % par an, et la loi est nommée), la misère, une conquête (chaque prise coûte 0,35), l'oubli, la mort de la ville.
- **Elles agissent** : richesse de la ville, crédit de l'État (§18), révoltes (§13), et **savoirs**. Un savoir est une trace de V4-36 (médecine, assolement, construction solide…) : il s'use, il se perd, et une école divise cette usure par trois. Il n'y a pas de second état des savoirs.

La couche passe après la servitude. Tout ce qui est lent y passe tous les cinq ans.

### 27.3 De près

Rien n'est stocké : une personne est d'une institution d'après sa graine, son métier (`membres`) et le poids de l'institution. Jamais un enfant, une personne asservie, ni quelqu'un de passage.

- **Sa classe** est celle de son métier, puis de ce qu'elle a. Une institution ne laisse pas un des siens dans la misère, sauf si une intrigue l'y a mis ; et l'on ne doit à une guilde que là où il y en a une (`specs/vie-du-monde.md` §16).
- **Au récit** (réservé au MJ) : ce qui frappe dans les classes, chaque institution avec ce qu'elle fait et ce qu'elle veut, et deux présents au plus qui en sont.
- **Au wiki** : la première personne découverte qui en est membre fait naître la page de l'institution (une faction, `located_in` vers la ville avec `metadata.institution`), et la rejoint (`member_of`). La réputation auprès d'une faction s'y applique donc. La compagnie de l'ombre se cache : ni page, ni lien, seul le MJ la connaît.
- **Dans les intrigues** : la condition de rôle `institution`, et le gabarit « La mainmise » (`specs/intrigues.md`).

### 27.4 Bornes et mesures

Sur dix graines d'Anteau, 2 000 ans : 1,7 institution par ville, 57 % ont plus de deux siècles, 136 ms pour la couche. Le banc vérifie `institutions_par_ville` (1 à 3) et `institutions_seculaires` (10 à 60 %).

## 28. Les États règlent le commerce (V4-87, 28 décembre)

La couche `edits` (`sim/edits.ts`) passe après la monnaie, dont elle lit la dette, et avant la politique. **Aucun dé ne décide d'un édit** : une crise l'ouvre, la poigne de l'État choisit la politique, sa terre la denrée. La graine ne départage que des denrées équivalentes.

### 28.1 Quand et quoi

La **poigne** (0 à 1) vient du goût de l'autorité dans les mœurs de la capitale et, pour un quart, de la stabilité : ferme dès 0,58, lâche sous 0,42.

| Crise | Ferme | Mesuré | Lâche |
|---|---|---|---|
| Famine : un quart des villes de l'État ont faim | prix fixé sur le grain | interdit sur les boissons (le grain va au pain), si la société est pieuse | rien |
| Guerre, moins d'une demi-année de recette d'avance | réquisition | réquisition | rien |
| Dette de deux ans, ou guerre avec un trésor vide | monopole ; régie au-delà de 0,72 | taxe | permis |

Un monopole ou une régie porte d'abord sur ce que donne la terre (sel, métal, métaux précieux). Trois édits au plus par État, un par famille de denrées, dix ans entre deux.

### 28.2 Ce que fait un édit, et comment il finit

Chaque année, il rapporte au trésor (de 0,02 à 0,06 année de recette, `RECETTE_DANS_L_HISTOIRE`). Depuis V4-277, il ne coûte plus par nature ni stabilité ni richesse : ce qu'il fait, il le fait à des groupes (`worldgen/lois.ts`, `specs/societes.md` §2.7). Chaque taxe compte pour un dixième de plus dans les prix qui font éclater la révolte de l'impôt (§18.1).

Il est levé après quelques années sans sa crise : une pour une réquisition, trois pour un prix fixé, cinq pour un interdit, quinze à quarante-cinq pour une recette. Au bout de 120 ans, il tombe en désuétude.

Le journal garde l'édit et sa levée (`edict`). L'édit cite sa famine, sa guerre ou sa dette ; la levée cite l'édit. L'identifiant de la famine est connu dès l'édit, celui de la guerre se fixe à la paix (`relierLesCauses`).

### 28.3 Au présent

`present.edicts` garde les édits en vigueur (État, politique, famille, année), `presentDe` les rend par ville, la section « Histoire » de l'État les liste. Leurs effets sur les prix sont dans `specs/economie-des-denrees.md` §6. Un monde plus ancien commence sans édit et en prend à ses prochaines années simulées. Aucune migration.

### 28.4 Mesures (Anteau, 2 000 ans)

Sur la graine de la carte : 307 édits, 253 levées, 76 révoltes de l'impôt, aucun édit sans cause ; 6 édits en vigueur au présent pour 9 États. Sur cinq autres graines : 6 à 11 au présent, et un État en a au moins un 16 à 22 % du temps. La couche coûte 0,09 s, sous les 150 ms du §12.9 (`temps_edits`). Toute l'histoire prend 3,9 à 4,2 s sur la machine de mesure ; la couche en est 2 %.

Le banc de cohérence (cinq graines d'Anteau) garde toutes ses fourchettes du §12.8, avec et sans les édits. Les couches qui dépassaient déjà leur temps dans le conteneur le dépassent encore, au même niveau (4,8 s pour toute l'histoire, dans les deux cas) : V4-233 attend la mesure sur le portable.

## 29. L'intime dans les sociétés (V4-49, 28 décembre)

*Écrit avec le code, à relire par Fable.*

Chaque ville a ses usages du couple, de l'union et du désir ; ils ont une histoire, et les gens vivent avec eux ou contre eux. L'intime ne concerne que des adultes (§29.4). Le moteur produit des faits sobres ; ce que le récit en montre suit le réglage « scènes intimes » de la partie.

### 29.1 Quatre axes, huit usages

Quatre axes s'ajoutent à côté des six des mœurs (§14), sans s'y mêler : `MORES_AXES` ne change pas.

| Axe | De | À |
|---|---|---|
| `couple` | un seul lien | plusieurs liens, ou des unions libres |
| `union_choice` | des unions arrangées | des unions choisies |
| `acceptance` | les amours entre personnes de même genre réprimées | ordinaires |
| `pleasure` | le plaisir suspect | célébré |

`usagesDeLIntime` en déduit, avec les mœurs et les traces de la ville, huit usages en mots : le couple, qui arrange les unions (les personnes, les familles, le temple, le pouvoir), l'accueil des amours de même genre (ordinaire, toléré, tu, réprimé), la pudeur, la place du plaisir, la séparation, le statut des enfants nés hors union, le travail du sexe. Rien de cela n'est stocké (règle 16), et aucun nombre ne se montre.

### 29.2 Dans la simulation

- **Au départ** : 60 % d'un tirage du peuple, 40 % de ce que les mœurs de la ville font attendre, et un petit écart propre à la ville. Une société pieuse se méfie plutôt du plaisir, une société libre laisse plutôt choisir : un penchant, jamais une règle.
- **Chaque année**, ils suivent les chemins des mœurs (voisinage, capitale, courants, inflexions, migrants au prorata), avec leurs propres tirages, et les mœurs les attirent de 0,2 % par an. La religion y pèse donc par la piété.
- **Un instantané plus ancien** les reçoit au premier passage, d'après ses mœurs et ses peuples. Le présent d'une histoire déjà résumée n'en a pas : il ne dit rien, et rien ne se tire.

| Ce qu'ils touchent | Comment |
|---|---|
| Naissances | ±4 % au plus : des unions arrangées se font plus tôt, un plaisir suspect en fait un peu moins |
| Alliances entre trônes | ×0,7 à ×1,3 selon que les unions se choisissent ou s'arrangent |
| Réponses aux crises (§15) | trois traces de plus : « Unions imposées », « Ordres chastes », « Unions libres » ; les unions libres chassent les deux autres, et inversement |
| Loi (`vie-du-monde.md` §18) | un délit de plus, l'union hors de l'usage ; toléré presque partout, puni là où l'on réprime, jamais plus que le bannissement |

### 29.3 Les unions admises et leurs suites

`accueilDeLUnion` rend `wed` (on la célèbre), `together` (on vit ensemble, sans noces) ou `refused`. `suiteDUneLiaison` rend ce qui arrive quand une liaison se sait : rien, des bavardages, un scandale, ou la peine, si la loi de la ville en a une. La même liaison n'a donc pas la même suite partout.

### 29.4 Une personne dans sa ville

`situationIntimeDe` tire, à graine fixe, la situation d'une personne : seule, en couple, mariée, veuve ; une union qu'on lui a imposée ; une liaison cachée ; l'envie de partir. Elle suit son orientation, son âge, son métier et les usages de sa ville. Une union écrite au wiki l'emporte toujours.

**Est adulte** qui a atteint la maturité de son espèce (§22) **et** dix-huit ans. En dessous, ou quand l'âge n'est pas connu, il n'y a aucun tirage, aucun secret, aucun rôle d'intrigue et aucune demande possible.

Un écart qui coûterait cher devient un secret du MJ et ouvre le gabarit `secret_d_amour` (condition `hidden_love`, `specs/intrigues.md`). Qui a été pris pour ce secret le garde en devenant une page.

### 29.5 En partie

- **Le récit** reçoit, réservés au MJ, les quatre usages qui frappent le plus dans la ville et ce que cachent deux présents au plus. Réglage coupé : les mêmes faits, avec la consigne de les dire sobrement.
- **Les événements** : noces, couple au grand jour, liaison découverte, union punie, à une fréquence que règlent les usages.
- **Demander les coutumes** les apprend toutes. **Une demande en mariage** reçoit une réponse du moteur : l'orientation, ce que la personne ressent (34 d'amitié et d'attirance), les usages, puis un jet pour l'accord de qui arrange les unions, que l'aisance du personnage aide. Un oui écrit le lien au wiki ; les noces se célèbrent ensuite, si l'usage les admet. « Annuler ce tour » défait le lien.
- **La page de la ville** ne montre à la personne qui joue que les usages appris (`custom:<usage>`, comme `law:<délit>`). Le bloc « Ville » les dit tous au MJ.
- **La maison close** : l'usage `sex_work` dit ce que la ville en pense, et la loi des commerces de l'ombre (§13.5) l'emporte : interdite, elle l'est ; encadrée, taxée ou tenue par l'État, elle est reconnue.

Limites connues : une personne dont l'âge n'est pas écrit écarte toute demande, et le vœu d'une société ne change pas l'orientation de qui y vit.

## 30. Le physique des peuples (V4-32, 28 décembre)

Une ville née d'une migration ressemble à ceux qui l'ont peuplée. Code : `sim/lignees.ts` (ce qui voyage), `src/core/worldgen/traits.ts` (les répartitions et le tirage, V4-31).

### 30.1 Les traits retenus

Les cinq qui se transmettent : stature, carrure, teint, couleur des cheveux, couleur des yeux. La coiffure, le signe particulier et l'allure sont propres à chaque personne. Aucun trait n'a d'effet en jeu.

### 30.2 La répartition de départ d'un peuple

Pour chaque trait, un poids par valeur de la liste fermée. Il part d'une répartition commune, que quatre choses déplacent :

- **la graine du monde et le nom du peuple** : chaque poids se multiplie ou se divise par 4,5 au plus. Le teint suit un seul penchant, clair ou foncé ;
- **le climat de son pays** (la moyenne de ses villes sur la carte) : plus foncé sous un pays chaud, plus clair sous un pays froid. Le hasard du peuple peut le contredire ;
- **son espèce**, celle que la carte lui donne (V4-41, `species` dans ses lignées), sinon quand son nom la dit. Une personne d'une autre espèce connue, humaine comprise, ne se tire pas dans ce peuple ;
- **l'espèce, l'âge et le métier de la personne**, au tirage (V4-31).

### 30.3 Ce qui voyage : les lignées

La simulation ne suit pas les traits, mais **de quels peuples descendent les gens** de chaque ville : une part par peuple, somme 1. Ces lignées suivent les mêmes voyages que les parts de peuples (§5.4) : colons, échanges, exodes, villes désertées, 10 % de gens du pays dans une colonie.

**Une lignée ne s'assimile pas.** C'est la seule différence avec les parts de peuples. Une ville peut ne plus se dire que d'un peuple et garder le visage des autres. La carte ne dit rien des lignées : la convergence (§6) n'y touche pas.

La répartition d'une ville est la somme de celles de ses lignées, au prorata. Une personne tire d'abord sa lignée, puis ses cinq traits dans celle-là : on naît d'un peuple, pas d'une moyenne.

### 30.4 Ce que le jeu en garde

- **Le résumé** (`present.ancestry`, facultatif) : la graine, le climat du pays de chaque peuple, et par ville ses lignées en pour cent, dès 3 %. Le bloc Ville reçoit les siennes (`history_present.ancestry`), avec la graine : la copie d'un monde garde les mêmes visages.
- **Une personne tire ses traits dans la ville où elle a sa place** (`located_in`, sinon `works_at`), pas dans celle où on la rencontre.
- **Un monde déjà créé** n'a pas de lignées : il garde les répartitions de V4-31, d'après les peuples de ses villes. Si des années y passent, la simulation les fait partir des peuples du jour.

### 30.5 L'air de famille (V4-33, 28 décembre)

Une personne dont un parent est connu tire chacun des traits qui se transmettent ainsi, avec les mêmes poids pour tous :

| Part | D'où vient le trait |
|---|---|
| 80 % | d'un des deux parents, tiré à pile ou face |
| 12 % | d'un grand-parent connu, tiré parmi ceux de ce côté (V5-82) ; à défaut, d'une valeur voisine de la sienne (bruns et noisette, clair et hâlé), si les siens la portent |
| 8 % | de la répartition du lieu |

Un parent inconnu compte comme le lieu. Ni dominance, ni gène caché. L'âge ne se transmet pas : un parent aux cheveux blancs donne ceux de sa jeunesse.

- **Les parents** sont les liens `parent_of` du wiki, sur toute l'ascendance écrite. Leur page l'emporte (l'encadré « Traits physiques », puis une couleur que leurs textes nomment) ; le reste est le tirage qu'ils auront le jour où on les rencontrera. Le portrait écrit par l'IA n'est jamais relu (ADR 0148).
- **Une maison de l'histoire** est une lignée à graine fixe (`traitsDeLaMaison`), une génération tous les 28 ans, où l'on se marie entre cousins et cousines. Une figure de cette maison naît du membre de sa génération.
- **La ressemblance se dit** (« les yeux d'Anselma ») si le lien est su, le proche rencontré, et le trait écrit des deux côtés.

**Le visage (V5-82, 2 janvier).** Douze traits se transmettent : les cinq d'avant (stature, carrure, teint, cheveux, yeux), et sept du visage (forme, nez, menton, sourcils, bouche, texture des cheveux, et une marque de famille que sept personnes sur dix n'ont pas : taches de rousseur, mèche blanche, oreilles décollées…). Chaque liste a une valeur ordinaire fréquente et des valeurs rares : c'est le rare qui se reconnaît. Les peuples et les espèces les font varier comme les autres ; un museau n'a ni sourcils ni lèvres. Sur 1 500 familles d'une ville de deux peuples, on désigne l'enfant parmi dix personnes plus de sept fois sur dix, un frère ou une sœur plus de 55 fois sur cent (test).

- **Le récit d'un tour** ne reçoit que les trois traits de visage les plus rares ; le portrait les reçoit tous.
- **Une page d'avant** garde ses lignes et reçoit ce qui lui manque à la prochaine rencontre, sans contredire son portrait.

**Dans tous les sens (V5-83, 2 janvier).** L'ordre des rencontres ne change pas la ressemblance.

- **Une fratrie** a les mêmes parents : ceux qu'une page nomme, sinon deux parents supposés, sans page, les mêmes vus de chacun. Une demi-fratrie en partage un. Une adoption ne transmet rien.
- **Un parent rencontré après son enfant** se tire pour l'expliquer : chaque valeur pèse ses chances d'avant, fois celles d'avoir donné ces enfants-là. De même pour un grand-parent. Ce qui est écrit ne change jamais.
- **Un lien est su** si le wiki le montre, si le nom d'une des deux pages le dit (« Enfant de Bran »), ou si un témoignage lisible l'a appris. Sinon le jeu se tait, même entre les enfants d'un même parent secret. Code : `core/family/filiation.ts`, `airsDeFamille`.

**Le genre (V5-82)** est une ligne du même encadré. Dans l'ordre : les pronoms de la fiche, ce que le nom ou les textes de la page disent, la place dans une famille calculée, sinon un tirage (neutre pour dix personnes sur cent). La page d'un notable le porte dès sa naissance, réservé au MJ. Une seule fonction le lit, `genreDeLaPage.ts` : le récit, la famille, l'héritage et l'attirance voient le même. Un genre neutre ne dit rien au calcul des familles, qui garde son tirage.

### 30.6 De deux espèces (V4-34, 28 décembre)

Pas d'espèce intermédiaire : l'enfant a les règles d'un de ses parents, tiré à graine fixe, et l'espèce de l'autre comme ascendance (`character.ancestries`), sans effet de jeu. Son physique mêle les deux : chaque trait vient de l'un ou de l'autre, et l'autre espèce laisse une marque visible (oreilles, canines, amorces de cornes). Une population mêlée reste comptée par peuple. Code : `especes.ts`.

### 30.7 Hors champ

Ni sélection, ni mutation.

### 30.8 Mesures et budget

Anteau, 2 000 ans, 681 villes, le 28 décembre. L'écart va de 0 (les mêmes gens) à 1 (aucun trait commun) :

| Villes | Écart moyen |
|---|---|
| reliées par une route | 0,013 |
| deux villes au hasard | 0,22 (0,41 pour une paire sur dix) |

La lignée la plus nombreuse d'une ville compte en moyenne 63 % de ses gens. L'histoire entière passe de 1,95 s à 1,99 s sur la même machine ; ses événements ne changent pas, un par un. Le résumé gagne 18 Ko, l'instantané compressé 11 Ko (de 96 à 107). `npm run apercu:histoire` affiche ces écarts.

## 31. La table des couches : ce qu'on en voit en jeu (V4-263, 30 décembre)

*Écrit par Fable d'après la lecture du code et une recherche des lecteurs de chaque champ du présent, le 30 décembre. Le relevé du banc de partie entière (V4-262) est reporté au §31.6 : les verdicts du §31.2 sont ceux de la lecture, le §31.6 dit ce que la mesure en confirme.*

Une couche qui ne change rien de perceptible coûte du réglage et du poids sans rendre le monde plus vrai pour qui joue (`docs/audit/2026-12-30-moteur-de-simulation.md` §5.1). Cette table dit, pour chacune des vingt-cinq couches de `COUCHES`, ce qu'elle laisse au présent, qui le lit, et ce que la personne qui joue en perçoit.

### 31.1 Trois verdicts

- **Se voit** : une décision du moteur ou un écran le montre sans modèle d'IA (un prix, une rencontre, une loi, un lieu, un événement de la ville, une ligne de la page).
- **Par le récit seulement** : la couche n'arrive au jeu que comme une phrase réservée au MJ, donnée au modèle (ADR 0117). Avec un petit modèle, ou au cran « sans récit », elle est muette. Elle est **à brancher**.
- **Muette** : aucun lecteur hors de la simulation.

### 31.2 La table

| # | Couche | Ce qu'elle laisse au présent | Qui le lit, hors de la simulation | Ce que la personne qui joue en voit | Verdict |
|---|---|---|---|---|---|
| 1 | `climat` | l'écart de température de la région, la sécheresse en cours | `weather/climate.ts`, `weather/weather.ts`, `nature/reserve.ts` | la météo du jour ; une réserve de cueillette plus maigre | se voit |
| 2 | `terres` | la terre qui a cédé (`land`), les ressources de la ville | `rules/sceneLife.ts` (secret du lieu) ; la page de la ville ; V4-327 : `nature/reserve.ts` (`CE_QUE_LAISSE_LA_TERRE`), `economie/abondance.ts` (`CE_QUE_RETIENT_LA_TERRE`) et `prix.ts` (raison `terre`) | une ligne de la page, une phrase au récit ; la cueillette et la chasse du pays baissent, la ressource perdue n'abonde plus à l'étal, et la raison est dite | en partie, sans modèle (V4-327) |
| 3 | `catastrophes` | l'épidémie en cours, les faits de l'année | `worldgen/events.ts`, `worldgen/cityWeeks.ts`, `worldgen/nouvelles.ts` | des événements de la ville, des nouvelles, le rattrapage à l'arrivée | se voit |
| 4 | `recoltes` | la famine (début, force, cause), les réserves | `events.ts`, `worldgen/condition.ts`, `economie/abondance.ts`, `economie/prix.ts` | les prix, l'étal vide et sa raison, la misère des gens | se voit |
| 5 | `population` | la population, les peuples, les réfugiés, les lignées | `worldgen/occupants.ts`, `worldgen/traits.ts`, `events.ts`, `worldgen/passages.ts` | qui est présent, de quel peuple, avec quels traits ; les réfugiés dans la ville | se voit |
| 6 | `nature` | le gibier et les prédateurs autour de la ville | `nature/pays.ts`, `nature/reserve.ts` | les bêtes de la route, la traque, la viande sur l'ardoise | se voit |
| 7 | `economie` | la richesse, le commerce entre villes | `economie/abondance.ts`, `economie/prix.ts`, `worldgen/regime.ts` | les prix, ce qui se vend, le rang de la ville | se voit |
| 8 | `routes` | l'usage et le genre de chaque lien, les foires | `voyage/imprevus.ts`, `worldgen/passages.ts`, `economie/passages.ts` | les rencontres de la route, les relais, la foire et ses marchands | se voit |
| 9 | `bandes` | les bandes vivantes et leurs liens | `worldgen/occupants.ts`, `worldgen/condition.ts`, `services/intrigues.ts`, `voyage/imprevus.ts` | des brigands qui ont un nom, un chef et un repaire ; elles renchérissent ou vident l'étal des villes que leurs routes nourrissent, et le marché les nomme (V4-289) | se voit |
| 10 | `monnaie` | le niveau des prix d'un État dont la monnaie a faibli | `economie/prix.ts`, `services/turnContext.ts` | les prix, et leur raison | se voit |
| 11 | `edits` | les édits en vigueur | `economie/comptoir.ts`, `services/marche.ts`, `services/voyage.ts` | les prix, le péage, la denrée interdite | se voit |
| 12 | `vice` | les parts de consommateurs, la loi des quatre commerces | `worldgen/lieuxDuVice.ts`, `worldgen/occupants.ts`, `services/comptoir.ts`, `services/voyage.ts` | les lieux du vice, ce qui s'y vend, la contrebande | se voit |
| 13 | `politique` | les États, leur stabilité, le maître de chaque ville, les relations | `worldgen/regime.ts`, `events.ts`, `threats/threats.ts`, `voyage/imprevus.ts`, les intrigues | la fréquence des événements, les menaces, les intrigues ; jamais dit tel quel | se voit, de loin |
| 14 | `regnes` | le trône (loi de succession, trouble en cours), qui règne | `rules/sceneLife.ts` (récit) ; `worldgen/nouvelles.ts` ; `worldgen/troneEnVille.ts` (V4-325 : la garde, `loi.ts`, et deux événements, `events.ts`) ; « demander les nouvelles » ; la frise | une nouvelle quand le trône change ; « demander les nouvelles » dit qui gouverne, depuis quand et la loi, et l'écrit sur la page de l'État ; un trouble se voit en ville (garde plus zélée, portes closes la nuit, recrutement) | sans modèle depuis V4-325 |
| 15 | `guerres` | les guerres en cours, les villes au front | `economie/abondance.ts`, `worldgen/violenceEnVille.ts`, `events.ts`, `nouvelles.ts` | les routes fermées, l'étal vide, les réfugiés, les nouvelles | se voit |
| 16 | `religions` | ce que chaque ville pratique, les pèlerinages | `worldgen/passages.ts` (pèlerins) ; `worldgen/lieuxOrdinaires.ts`, `worldgen/lieuxDeCulte.ts`, `services/servicesDuLieu.ts` ; `rules/sceneLife.ts` (la foi des présents, au récit) | des pèlerins de passage ; un lieu par foi pratiquée, le prix des soins selon la foi (V4-326) | se voit |
| 17 | `moeurs` | les mœurs et les usages de l'intime | `worldgen/loi.ts`, `worldgen/moeurs.ts`, `worldgen/intime.ts`, `intimeEnVille.ts`, `intrigues/notables.ts`, `family/links.ts` | la loi, le premier abord, la réponse à une demande en mariage, « demander les coutumes » | se voit |
| 18 | `puissances` | la puissance qui tient la ville, la place de la magie, la terre marquée, les prodiges | `threats/threats.ts`, `nature/empreinte.ts`, `worldgen/regime.ts`, `rules/sceneLife.ts` | les menaces, les plantes et les bêtes altérées, une ligne de la page | se voit |
| 19 | `reponses` | les traces de chaque ville | `worldgen/loi.ts`, `violenceEnVille.ts`, `rules/sceneLife.ts` | la loi et ses peines ; le reste au récit | se voit |
| 20 | `violences` | les marques de violence d'une ville | `worldgen/violenceEnVille.ts`, `events.ts`, `rules/sceneLife.ts` | des événements violents plus ou moins fréquents ; le passé d'une personne, au récit | se voit |
| 21 | `servitude` | la loi de servitude de l'État, la part asservie de la ville | `worldgen/servitudeEnVille.ts`, `worldgen/condition.ts`, `violenceEnVille.ts` | la condition des gens rencontrés, le marché, les événements | se voit |
| 22 | `societe` | les parts des classes, les institutions | `worldgen/societeEnVille.ts`, `worldgen/condition.ts`, `intrigues/appartenances.ts` | les factions qui naissent au wiki, la réputation auprès d'elles, les intrigues | se voit |
| 23 | `courants` | les courants religieux vivants | `worldgen/lieuxOrdinaires.ts`, `worldgen/lieuxDeCulte.ts` ; `rules/sceneLife.ts` (récit) ; le bloc « Ville » du MJ ; la frise | une chapelle ou un lieu caché par courant pratiqué, l'accueil selon leurs écarts (V4-326) | se voit |
| 24 | `langues` (au seul réglage `langues` « nées du monde ») | ce qu'on parle dans chaque ville, la langue de commerce de chaque région, celle de cour de chaque État, la force de chaque langue | `worldgen/parlers.ts`, `rules/langues.ts`, `worldgen/voix.ts`, `rules/etudes.ts` ; la frise | qui le personnage comprend, ce qu'il peut marchander, les voix qu'il entend, la langue d'un livre | se voit (V4-380) |
| 25 | `convergence` | rien : elle plie le passé vers la carte et ne tourne pas après le présent (§8) | aucun | rien, par construction | sans objet (V4-265) |

### 31.3 Ce que la lecture apprend

- **Aucune couche n'est muette.** Toutes ont un lecteur hors de la simulation. La recommandation est donc de **n'en sortir aucune** du pas d'après le présent : il n'y a pas de carte à poser pour ce choix. Le relevé de V4-262 ne le contredit pas (§31.6).
- **Quatre couches n'arrivaient que par le récit** au relevé de V4-263 : `terres` (branchée, V4-327), `regnes` (branchée, V4-325), `religions` (hors pèlerins) et `courants` (branchées, V4-326). Elles pèsent sur l'histoire, mais en partie elles dépendent d'un modèle. C'est là qu'est le travail.
- **Le bloc « Ville » du MJ et la frise ne comptent pas** comme « se voit » en solo : la personne qui joue n'a pas le bloc du MJ, et la frise dit le passé. Ils comptent à la table d'un MJ humain.
- **Beaucoup de « se voit » sont indirects** (`politique`, `violences`, `reponses`) : la couche déplace une fréquence ou un seuil, et rien ne dit à la personne qui joue pourquoi. La raison donnée avec un prix (`prix.ts`) est le bon modèle : un effet, et sa cause en une phrase. La plume du moteur (thème 15) généralise ce canal.

### 31.4 Ce qu'on branche

Un ticket par couche à brancher, à la suite du thème 14 ; chacun branche une couche qui existe (permis par le gel de V4-261) et prend une forme de `specs/grammaire-des-mecaniques.md`.

| Couche | L'effet visible proposé | Forme | Ticket |
|---|---|---|---|
| `terres` | la terre à bout se voit : la réserve de cueillette et de chasse du pays baisse, la ressource épuisée n'est plus sur l'étal, et la raison est dite | rien de propre : le moteur applique, la ligne de résultat le dit | V4-327 |
| `regnes` | « demander les nouvelles » dit qui règne et depuis quand ; un trône en trouble se voit en ville : garde plus nerveuse, portes fermées la nuit, un événement de la ville | rien de propre ; une ligne de la page de l'État | V4-325 |
| `religions`, `courants` (fait, V4-326) | chaque foi pratiquée a son lieu dans la ville (un temple, une chapelle, un lieu caché pour une foi persécutée) ; les soins et les sorts payants (V4-97) dépendent de la foi du lieu ; une foi persécutée se pratique en cachette et se découvre | les lieux se matérialisent comme ceux du vice ; aucun écran nouveau | V4-326 |

Les fêtes de la foi (`specs/societes.md` §1.9) donneront aux religions un second canal, avec V4-271.

### 31.5 La règle pour la suite

Toute conception du thème 14 dit, pour chaque fait nouveau, lequel de ces canaux le porte : **une décision du moteur**, **un écran**, **un événement de la ville**, **une nouvelle**, **un fait pour la plume**, ou **le récit seul**. Un fait qui n'a que le récit seul est signalé comme tel, et ne se code pas avant d'avoir un autre canal.

### 31.6 Ce que le relevé des cent jours en dit (31 décembre)

Le banc a joué cent jours sur Anteau (`docs/historique/2026-12-30-banc-de-partie.md`) : une graine, un guerrier, une petite ville, au cran « sans récit ». Il compte les phrases qui **nomment** une couche ; une couche qui déplace un tirage sans se nommer compte zéro. Il date d'avant V4-325 à V4-327, V4-363 et les branchements en jeu du thème 14.

| Couche | Phrases en cent jours | Dès le jour | Ce que cela dit |
|---|---|---|---|
| `economie` | 69 | 1 | confirmé |
| `routes` | 17 | 9 | confirmé |
| `edits` | 10, toujours la même | 9 | confirmé ; peu varié |
| `nature` | 9 | 45 | confirmé |
| `guerres` | 8 | 13 | confirmé |
| `regnes` | 8 | 13 | confirmé, avant même V4-325 |
| `politique` | 6, toujours la même | 13 | confirmé, de loin |
| `religions` | 5, toujours la même | 16 | confirmé, avant V4-326 |
| `population` | 3 | 1 | sous-compté : les présents en viennent, rangés sous « la ville au présent » |
| `societe`, `catastrophes`, `bandes` | 1 chacune | 20, 24, 74 | rare |
| `climat` | 0 | — | agit sans se nommer : la météo du jour, rangée sous « les mots eux-mêmes » |
| `violences`, `reponses` | 0 | — | agissent sans se nommer : la fréquence des événements, les peines. Se lisent en demandant les lois, ce que le script ne fait pas |
| `recoltes`, `monnaie` | 0 | — | attendent leur occasion : une disette, une monnaie affaiblie. La ville du script n'en avait pas |
| `vice`, `servitude`, `puissances` | 0 | — | attendent qu'on aille les voir : un lieu du vice, un marché, une terre marquée. Le script n'y va pas |
| `moeurs` | 0 | — | ne se disait que si l'on demandait ; depuis V4-271, la tenue, les regards et les fêtes la montrent sans qu'on demande, là où les coutumes vivent |
| `terres`, `courants` | 0 | — | le relevé date d'avant leur branchement (V4-327, V4-326) |
| `convergence` | 0 | — | par construction |

**Verdict.** Aucune couche n'est à sortir du pas d'après le présent : les onze qui n'ont rien montré (hors `convergence`) ont toutes un canal sans modèle, et le relevé dit pourquoi il n'a pas servi. Mais les couches nommées font moins de 2 % des phrases : **le monde pèse plus qu'il ne se dit**. La suite est de dire la cause avec l'effet, comme un prix dit sa raison ; c'est le travail de la plume (thème 15), pas d'une couche de plus.

**À refaire.** Au prochain passage du banc : plusieurs graines, une ville plus grande, et un script qui demande les lois et les coutumes, entre dans un lieu du vice et change de pays. Une couche encore à zéro alors qu'on est allé la chercher sera rouverte.

---

## 32. Les donjons profonds (V4-291, 30 décembre)

Question de l'auteur : simule-t-on bien les donjons ? Réponse du contrôle : on a le **lieu d'aventure** (§19), quelques pièces fixes, un piège, un occupant. On n'a pas le **donjon** : des niveaux qu'on descend, des salles qu'on ne connaît pas d'avance, des énigmes, un fond. Cette section dit comment un lieu du §19 devient profond **sans cesser d'être ce qu'il est** : même naissance, même fait, mêmes artefacts.

### 32.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Le lieu | neuf genres, un ou deux par région, nés d'un fait de la frise ; sept valeurs gardées par lieu (`history/lieuxAventure.ts`) | une profondeur |
| Son contenu | `contenuDuLieu` redéduit à graine fixe : bâtisseurs, langue des inscriptions, un occupant parmi sept, **une liste courte et fixe de pièces**, des restes, un piège, des artefacts (`pagesDesLieux.ts`) | plus d'un niveau ; plusieurs occupants ; un fond |
| Les pièges | remarquer, désamorcer, subir (V4-96) | rien |
| Ce qui est caché | passages et paragraphes dissimulés, avec leur DD (V3.2-81) | rien |
| Le plan | tiré à la demande, lumière, murs, terrain, brouillard de guerre (ADR 0130) ; quatre gabarits de ruine | un plan par niveau ; des escaliers |
| Le danger | fiches du ruleset au budget de rencontre, **jamais au-dessus du niveau du personnage** (§19.2) | un monde qui ne s'adapte pas, pour qui le veut |
| Les énigmes | rien que le moteur vérifie | tout |
| Le temps | rien : un lieu vidé reste vide, une créature fuie est oubliée | le repeuplement, la mémoire, les traces des autres |

### 32.2 La profondeur

**Combien de niveaux** se déduit du genre et de l'histoire du lieu. Rien n'est gardé de plus que les sept valeurs du §19.

| Genre | Niveaux | Ce qui en ajoute |
|---|---|---|
| camp, village | 1 | rien : on n'y descend pas |
| lazaret | 1 à 2 | une fosse, si l'épidémie compte parmi les pires fléaux gardés de la ville (le résumé ne garde pas le nombre de morts) |
| forteresse | 1 à 3 | des caves et des geôles, un niveau par siècle tenu |
| temple | 1 à 3 | une crypte, si la foi a régné sur l'État ; un niveau scellé après un schisme |
| tombeau | 2 à 4 | un niveau par siècle de règne de l'État tombé, quatre au plus |
| ville morte | 2 à 4 | les rues, les caves, les égouts ou les citernes ; quatre pour une ancienne capitale |
| mine | 2 à 6 | un niveau par demi-siècle d'exploitation, lu entre la fondation de la ville et la crise qui l'a fermée |
| antre | 2 à 5 | d'après la puissance qui l'a tenu (§26) |

Le réglage `profondeur` (§32.10) plafonne ces nombres ; à son défaut, tout lieu a **un** niveau, et ce niveau est la liste de pièces d'aujourd'hui.

**Un niveau est un petit graphe de salles**, de cinq à neuf, tiré à graine fixe **quand on y entre**, jamais avant. La graine est celle du lieu et le rang du niveau : deux visites donnent le même niveau. Le premier niveau garde les pièces fixes du §19, auxquelles s'ajoutent des salles tirées quand le lieu est profond.

**Seuls les écarts sont gardés**, avec la partie : une porte forcée, un coffre vidé, un occupant tué ou parti, une énigme résolue, un piège déclenché, un passage trouvé, une chose déposée. Quelques dizaines d'octets par écart.

**C'est la règle des paliers de la carte** (V5-10 : Monde, Contrée, Ville, Lieu, Pièce ; tirage à la demande depuis le palier du dessus, seules les retouches gardées, le wiki l'emporte). Un niveau n'est pas un sixième palier : c'est un **Lieu** de plus, relié au précédent par un escalier comme deux lieux d'une ville le sont par une rue, et ses salles sont des **Pièces**. V5-10 devra le lire ainsi ; ce point est noté dans son ticket.

**La forme du graphe.** Trois règles, pour qu'un niveau se joue :
- une entrée (d'où l'on vient) et au moins une descente, sauf au fond ;
- **une boucle au moins** dès six salles : on peut contourner ;
- sur les niveaux de sept salles et plus, une seconde descente, cachée ou gardée.

### 32.3 Bâtir une salle

Vingt bâtisseurs, fermés. Chacun dit sa forme, ce qu'il meuble, et les genres qui le prennent.

| Bâtisseur | Genres | Bâtisseur | Genres |
|---|---|---|---|
| `corridor` le couloir | tous | `cell` la geôle | forteresse, temple |
| `stair` l'escalier, le puits d'échelle | tous les lieux profonds | `barracks` le dortoir | forteresse, lazaret, mine |
| `guard_room` la salle de garde | forteresse, tombeau, temple | `forge` la forge, l'atelier | forteresse, mine, ville morte |
| `store` la réserve | tous | `archive` les archives | temple, forteresse, ville morte |
| `chapel` la chapelle | temple, tombeau, lazaret, forteresse | `kitchen` la cuisine | forteresse, lazaret, temple |
| `crypt` le caveau | tombeau, temple | `great_hall` la grande salle | forteresse, ville morte, antre |
| `well` le puits, la citerne | forteresse, ville morte, mine | `vault` la chambre forte | forteresse, tombeau, ville morte |
| `collapse` l'effondrement | mine, ville morte, antre | `shaft` le puits de mine | mine |
| `flooded` la galerie noyée | mine, ville morte | `gallery` la galerie de taille | mine |
| `nest` le nid, la tanière | antre, et tout lieu occupé par des monstres | `sanctum` le fond | un par lieu profond |

**Ce qu'on y trouve se déduit de trois questions**, dans cet ordre, sans tirage libre :

| Question | D'où vient la réponse | Ce qu'elle pose |
|---|---|---|
| Qui a bâti ? | les bâtisseurs du §19, leur peuple, leurs coutumes (`specs/societes.md` §1) | la taille des portes et des meubles (V4-32), les inscriptions et leur langue, les motifs aux murs, la manière des morts dans un caveau |
| Pourquoi le lieu est-il tombé ? | le fait de naissance | une épidémie : des lits et des corps ; un siège : des barricades, des réserves vides ; une crise de mine : des outils laissés, une galerie étayée à la hâte ; un schisme : des images martelées |
| Qui s'y est installé depuis ? | l'occupant du §19, puis l'écologie (§32.4) | des feux, des couches, des pièges neufs, des portes bloquées de l'intérieur |

**Chaque niveau tient cinq rôles**, que le moteur pose sur les salles du graphe (la méthode du « donjon en cinq salles », de mémoire) : un **seuil** gardé, une **épreuve** qui n'est pas un combat (énigme, parole, passage), un **revers** (piège, détour, perte), un **sommet** (le plus grand danger du niveau), une **prise** (ce qu'on gagne, et la descente). Les autres salles sont de passage.

### 32.4 Le danger, et qui vit là

**Deux façons de régler le danger**, selon le réglage `letalite` :

| Cran | La règle |
|---|---|
| `mesuree` (défaut : la règle d'aujourd'hui) | le budget de rencontre des règles, au niveau du personnage et de sa compagnie : faible au premier niveau, modéré ensuite, élevé au fond ; jamais au-dessus |
| `monde` | le danger est celui **du lieu** et ne regarde pas qui entre : un indice par niveau, d'après le genre, l'histoire et la profondeur. Il se lit en rang de guilde (`specs/societes.md` §11.5) : le niveau 1 d'une mine ordinaire est de rang E, son fond de rang B ou plus. Il faut savoir fuir |

En `monde`, le lieu **prévient** toujours : des traces à l'entrée de chaque niveau (ossements, griffures, une plaque de guilde, un avertissement gravé), dites par le récit, à la mesure de ce qui attend. Aucune mort sans signe.

**Le premier niveau est ce qui s'y est installé ; le fond est ce pour quoi le lieu a été scellé.**

| Genre | Le fond |
|---|---|
| tombeau | la personne enterrée et sa garde ; l'artefact de son règne (V4-51), s'il y en a un |
| mine | ce que l'on a mis au jour : une veine noyée et intacte, ou la cause d'une menace (`artefact`, `cursed_land`, V4-240) |
| lazaret | la fosse : les morts de l'épidémie, relevés ou non selon ce qui rôde |
| forteresse | la paie de la garnison, les geôles et qui y est resté |
| temple | le sanctuaire scellé au schisme : ce que l'autre parti voulait cacher |
| ville morte | la citerne ou le trésor de la ville, et ce qui l'a vidée |
| antre | la couche de la puissance, et son amas |

**L'écologie.** Un niveau porte un à trois groupes d'occupants, pris dans les sept qui existent (`personne`, `morts`, `monstres`, `vases`, `gardiens`, `brigands`, `adeptes`). Leurs rapports sont cinq, fermés, lus dans une table et non tirés :

| Rapport | Exemple | Ce que le personnage peut en faire |
|---|---|---|
| `preys_on` mange | des monstres et des brigands | attirer l'un sur l'autre ; passer pendant la chasse |
| `serves` sert | des adeptes et des morts qu'ils ont relevés | abattre qui commande défait qui sert |
| `avoids` évite | des brigands et des vases | les salles de l'un sont sûres de l'autre |
| `wars` se bat | des adeptes et des gardiens | s'allier à l'un, payer l'autre |
| `ignores` ignore | des gardiens et des vases | rien |

Les groupes qui pensent (`brigands`, `adeptes`, certains `gardiens`, certains `monstres` selon leur fiche) ont **un besoin**, parmi cinq : des vivres, un passage, la mort du voisin, qu'on les laisse, une chose du fond. On peut parler, payer, tromper, pas seulement tuer : les attitudes, les buts de combat et le moral existent (décision du 28 novembre) et s'appliquent tels quels.

### 32.5 Les énigmes, sans modèle pour juge

Huit mécanismes, fermés. Chacun a un **état** que le moteur tient, une **vérification** qui ne lit que cet état, et une forme à l'écran (`specs/grammaire-des-mecaniques.md`).

| Mécanisme | L'état | Résolu quand | Forme |
|---|---|---|---|
| `key_lock` clé et serrure | qui porte la clé | la clé est dans le sac de qui ouvre | la demande |
| `lever_order` des leviers dans un ordre | la suite tirée | la suite égale la solution | le geste sur le plan |
| `weight_plate` un poids sur une dalle | le poids posé | le poids est dans la fourchette (les objets ont un poids) | le geste sur le plan |
| `symbol_match` des symboles à assortir | le symbole de chaque roue | chaque roue montre le bon | la demande |
| `light_beam` une lumière à mener | les sources allumées, les miroirs tournés | la cible est éclairée (la lumière est déjà simulée) | le geste sur le plan |
| `water_level` une eau à faire monter ou baisser | les vannes ouvertes | le niveau d'eau découvre ou noie le passage | le geste sur le plan |
| `password` un mot à dire | le mot dit | le mot dit, sans accents ni casse, est la solution | la demande (un mot tapé) |
| `offering` une offrande | l'objet déposé | l'objet est de la famille voulue | la demande |

**La solution sort d'un fait du monde**, à graine fixe, et **l'indice est ce fait** :

| Source de l'indice | Ce qu'elle donne | Exemple |
|---|---|---|
| une inscription dans la langue des bâtisseurs | l'énoncé, à qui lit la langue (ou par le sort qui la fait comprendre) | « dans l'ordre où ils régnèrent » |
| la frise | une date, un ordre | l'ordre des leviers : les trois derniers règnes de l'État tombé |
| un nom de la généalogie | un mot de passe | le nom de la personne qui fonda la maison |
| un motif du peuple (`specs/societes.md` §1.6) | un symbole, une offrande | la bête sacrée ; ce qu'on dépose pour les morts |
| une fête du calendrier (`specs/societes.md` §1.9) | une heure, une saison | la lumière qui n'entre que ce jour-là ; la dalle qui veut le poids d'une gerbe |
| le récit d'un conteur, une légende (§5.8) | le même fait, **déformé** | une date décalée : l'indice est faux d'un cran, et le lieu le dément par une inscription |

**Qui connaît l'histoire du lieu résout l'énigme** : ce que le personnage sait est sa page du wiki, et la réponse y est s'il a lu, écouté, demandé. Le moteur ne résout jamais à sa place.

**Un jet donne un indice de plus, jamais la réponse.** Investigation (sur le mécanisme) ou Histoire (sur les bâtisseurs) : une réussite ouvre un indice de plus, deux au plus par énigme. Le second réduit les réponses possibles à deux. La réussite automatique des gestes triviaux ne s'applique pas à une énigme.

**Une porte a toujours un autre chemin**, plus coûteux, dit avant :

| Autre chemin | Coût |
|---|---|
| forcer (un jet de Force, ou des dégâts à la porte) | du bruit : le niveau est alerté |
| crocheter, démonter (outils de voleur) | du temps ; un échec déclenche le piège |
| le détour | une salle de plus, la plus dangereuse du niveau |
| la magie | un emplacement de sort (les sorts qui ouvrent, traversent ou traduisent existent dans les règles) |
| quelqu'un qui sait | un occupant qui pense connaît le passage : son prix est son besoin (§32.4) |

Se tromper n'enferme jamais : une erreur déclenche un piège des règles (V4-96) ou remet le mécanisme à zéro.

**Dans le code** (V4-358) : l'énigme est dans la salle de l'épreuve et ouvre la porte de ce qu'on gagne ; un lieu d'un seul niveau n'en a pas. Forcer, crocheter et la magie valent partout ; le détour, quand le niveau en a un. Les feux sont les quatre fêtes de saison du peuple ; le miroir se tourne vers son signe. Un jet raté se retente le lendemain.

### 32.6 Les trésors

Aucun chiffre n'est écrit ici, comme au §19.2 : un trésor est fait de fiches des règles et de leurs prix. Ce qui change est **où** il est et **combien**.

| Ce que l'histoire a laissé | Où | Sa mesure |
|---|---|---|
| la paie d'une garnison | la chambre forte d'une forteresse | des mois de gage (`specs/societes.md` §10.3) pour la garnison de la ville au jour de sa chute |
| le mobilier d'un tombeau | le caveau et le fond | d'après la richesse de l'État à sa chute |
| le trésor d'un temple | le sanctuaire | d'après la force de l'ordre religieux |
| la cache d'une bande | une salle à passage dissimulé | une part du butin de la bande (V4-216), si elle a tenu le lieu |
| ce qu'une ville a enterré en fuyant | les caves d'une ville morte | d'après sa richesse au jour de la ruine |
| l'amas d'une puissance | le fond d'un antre | ce qu'elle a rançonné (§26) |
| ce qu'une compagnie y a perdu | là où elle est tombée | son équipement, ses plaques |

La valeur totale est bornée par la tranche du niveau le plus dangereux du lieu, en données : cinq primes de guilde de son rang (`RANGS`, V4-353). Le ruleset ne porte pas de table de trésor (vérifié par V4-357). Les trésors cachés passent par les passages dissimulés (V3.2-81). Les artefacts sont ceux de V4-51, à la place que le §19.2 leur donne, et nul autre.

### 32.7 Le temps

- **Un niveau vidé** reste vide une saison. Ensuite, au retour, le moteur regarde ce qui rôde alentour au jour dit : une menace active, une bande, la faune du biome. S'il y a de quoi (une menace ou une bande : toujours ; la faune seule : une fois sur deux), un nouvel occupant s'y est installé, tiré à graine fixe d'après le lieu, le niveau et la saison : rien n'est gardé, le même retour donne le même occupant. Le réglage `repeuplement` règle le délai.
- **Un niveau scellé** (une porte que personne n'a ouverte, une énigme non résolue) ne se repeuple pas.
- **D'autres compagnies y descendent** (`specs/societes.md` §11.8). L'issue de leur quête est un fait gardé ; à l'entrée, le moteur en déduit les traces : des portes déjà forcées jusqu'au niveau que leur rang permettait, leurs morts avec leurs plaques, parfois des personnes en vie, à bout.
- **Une créature fuie garde le lieu.** L'écart gardé est « alertée par le personnage, tel jour » : elle ne dort plus au même endroit, tend une embuscade au passage le plus étroit, et sa mémoire du personnage est celle de tout PNJ. Une créature qui pense peut aussi partir en emportant ce qu'elle gardait.

### 32.8 Descendre et remonter

Tout ce qui suit **existe déjà** et prend seulement plus de poids en profondeur.

| Ce qui s'use | La règle reprise |
|---|---|
| la lumière | les sources et leur durée (ADR 0130) ; sans lumière, le plan ne se dévoile pas et l'on peut se perdre |
| les vivres et l'eau | l'option faim et soif de la partie ; une citerne ou une réserve du lieu en redonne |
| le repos | le sommeil interrompu (ADR 0139) : la chance d'interruption suit les occupants en vie du niveau et son état d'alerte ; une salle dont on a bloqué la porte la divise par deux |
| le sac | le poids porté des règles ; ce qu'on laisse est un écart, et on le retrouve |
| le chemin | le brouillard de guerre est la carte qu'on dessine ; elle reste à la partie |

**Se perdre** n'arrive que sans lumière ou dans une galerie de mine sans repère : cela coûte du temps (un jet de Survie, une heure par échec), jamais la partie. **Fuir** : on remonte par les salles connues ; ce qui poursuit s'arrête au niveau où il vit, sauf s'il chasse (`preys_on`).

### 32.9 Le grand donjon

Un lieu à dizaines de niveaux, dont une ville entière vit. Il est **possible, rare, et né d'une cause** : jamais par défaut.

- **Ce qui le rend plausible** : une puissance encore active (§26) ou une source de magie tient le lieu, et c'est elle qui le repeuple et le creuse. Sans cette cause, un lieu vidé reste vide et personne n'en vit. Il n'y a pas de dixième genre : c'est une mine, une ville morte ou un antre, dont la cause plafonne la profondeur à dix, vingt ou trente au lieu de six.
- **Ce qu'il fait à la ville voisine** : elle répond par la prime de façon continue ; sa maison d'aventure naît et reste forte si le réglage `guilde` le permet (`specs/societes.md` §11.2) ; des denrées rares en sortent (pièces de bêtes, minerais), qui sont des marchandises comme les autres. Les rangs se calent sur le niveau atteint par la règle du danger (`monde`), sans table de plus.
- **Ce qu'il coûte** : rien tant qu'on n'y entre pas. Chaque niveau visité tient en quelques centaines d'octets d'écarts : trente niveaux fouillés, moins de vingt kilo-octets avec la partie. L'effet sur la ville voisine change l'histoire simulée : il attend le banc V4-262.
- **Sa fin** est possible : la puissance vaincue, le lieu cesse de se repeupler, et la ville qui en vivait décline par les règles qui existent.

**Dans le code** (V4-360, `history/grandDonjon.ts` et `sim/grandsDonjons.ts`). La cause est toujours une puissance encore en place : une source de magie seule ne creuse pas. Dix niveaux pour un mage, vingt pour un dragon ou un fiélon, trente pour un seigneur des morts ; un gardien ne creuse pas. La plus ancienne puissance prend la place libre, sans aucun tirage ; elle finit cinq fois plus lentement et cesse de vider son pays. Un niveau vidé se repeuple en un mois, quel que soit `repeuplement` ; le fond, où elle se tient sous son nom, jamais. La tuer est un fait qui pèse sur l'année suivante (V4-220). Sur Anteau, la ville qui en vit a 3 % d'habitants et 11 % de richesse de plus que sans lui, et une maison d'aventure 80 années sur cent. Un « grand donjon » naît avec la venue de la puissance (`power_rise`) : la frise et les nouvelles la disent déjà, il n'y a pas d'événement de plus.

### 32.10 Les réglages du monde

Six réglages. Chacun a pour défaut le comportement d'aujourd'hui.

| Réglage | Crans | Défaut |
|---|---|---|
| `profondeur` | `plats` (un niveau) · `ordinaires` (trois au plus) · `profonds` (la table du §32.2 entière) | `plats` |
| `lieuxProfonds`, leur fréquence | `rares` (un lieu sur quatre prend sa profondeur) · `ordinaires` (un sur deux) · `nombreux` (tous) | sans objet tant que `profondeur` vaut `plats` |
| `grandDonjon` | `aucun` · `un` par monde · `plusieurs` (un par grande terre, trois au plus) | `aucun` |
| `letalite` | `mesuree` · `monde` | `mesuree` |
| `enigmes` | `aucune` · `quelques` (un niveau sur trois) · `nombreuses` (une par niveau) | `aucune` |
| `repeuplement` | `jamais` · `lent` (une année) · `vif` (une saison) | `jamais` |

L'écran « Nouvelle partie » les range sous **un seul choix** à trois préréglages, dépliable : « comme aujourd'hui » (les défauts), « classiques » (`ordinaires`, `ordinaires`, `aucun`, `mesuree`, `quelques`, `lent`), « profonds et sans pitié » (`profonds`, `nombreux`, `un`, `monde`, `nombreuses`, `vif`). Tous se changent en cours de partie : un niveau déjà visité garde ses écarts, un niveau jamais vu se tire avec le réglage du jour.

### 32.11 À l'écran

Aucun écran nouveau : le plan d'un espace existe. Trois esquisses pour ce qui s'y ajoute.

**A. Une réglette de niveaux au bord du plan** (recommandée) : les niveaux visités, celui où l'on est, les escaliers connus. Jamais le nombre total.

```
┌ La mine d'Orsène ─────────────────────┐
│ niv. 1  ░░ vu                          │
│ niv. 2  ▓▓ ici   · escalier nord       │
│ niv. 3  ?  un puits descend            │
├────────────────────────────────────────┤
│  (le plan du niveau 2, brouillard)     │
│  torche : 40 min · vivres : 2 jours    │
└────────────────────────────────────────┘
```

**B. Un plan en coupe**, les niveaux empilés et reliés : plus lisible pour un grand donjon, mais un dessin de plus à tenir.

**C. Rien de plus** : l'escalier est une sortie comme une autre, et le niveau se dit dans le titre. Le plus sobre ; on perd la vue d'ensemble.

Une énigme n'a pas d'écran à elle : ses éléments sont sur le plan (leviers, dalles, miroirs, vannes) ou dans une demande (mot, symbole, offrande). Les indices trouvés se rangent dans la page du lieu, avec ce qu'on en sait.

**Le canal de chaque fait** (§31.5) : la profondeur et le fond, la page du lieu réservée au MJ et le récit ; les signes de danger, un fait de la plume ; une énigme et ses indices, le plan et la page ; le repeuplement et les traces d'une autre compagnie, le récit à l'entrée ; un grand donjon, un événement de ville et une nouvelle.

**La main du MJ.** Le bloc des pièces d'un lieu existe : des pièces écrites par le MJ l'emportent sur les salles tirées, niveau par niveau. Un champ optionnel de la page du lieu fixe sa profondeur, son fond, et l'énigme d'une porte avec sa solution.

**Dans le code** (V4-359) : l'esquisse A, dans l'onglet Plan (`PanneauDuDonjon.tsx`). Un niveau est une page de lieu reliée à celle du dessus, qui naît à la première descente ; ses salles n'y entrent qu'une fois vues. Les éléments d'une énigme se touchent sous la réglette, pas sur le dessin du plan ; un essai entier s'écrit en une phrase, donc en un tour. Le champ du MJ est le bloc « Donjon ». Se perdre sans lumière et la porte bloquée qui protège le sommeil (§32.8) ne sont pas codés : ce seraient des règles nouvelles.

### 32.12 Un exemple, de bout en bout

La mine d'Orsène, fermée il y a quatre-vingts ans par une crise après deux siècles et demi d'exploitation. Réglages « classiques ». Table du §32.2 : cinq niveaux, plafonnés à trois.

1. **Le niveau 1** est celui d'aujourd'hui : l'entrée, le dortoir, la réserve, plus deux galeries tirées. Des brigands y campent (l'occupant du §19) ; leur besoin : qu'on les laisse. On peut payer le passage.
2. **Le niveau 2** se tire à l'entrée : sept salles, une boucle, deux descentes. Des vases dans la galerie noyée, que les brigands évitent (`avoids`) : ils n'y descendent pas, et le disent. L'épreuve est une vanne (`water_level`) : l'inscription, dans la langue du peuple qui a creusé, dit « quand la rivière dort ». Le calendrier de ce peuple a une fête des basses eaux ; qui l'a lu dans le wiki ouvre la vanne d'amont d'abord. Sinon : un jet d'Histoire pour l'indice, ou le détour par l'effondrement.
3. **Le fond**, niveau 3 : ce que la crise a fait sceller. Ici, une veine intacte et la paie jamais remontée, derrière une porte étayée de l'intérieur. Les mineurs morts y sont restés.
4. **Le retour, une année plus tard** : les brigands tués n'y sont plus ; une menace rôde dans la région, le niveau 1 est repeuplé par ses morts. Au niveau 2, une porte forcée et deux plaques de rang D : une compagnie est passée, et n'a pas trouvé la vanne.

### 32.13 Ce qu'on prend aux jeux, le poids, le code, les sources

**Aux jeux** (de mémoire, pour la méthode) : à Dwarf Fortress, un lieu tombé dont l'histoire se lit sur les murs ; à Caves of Qud, des bâtisseurs de salles par genre et des ruines nées de l'histoire ; à NetHack et à Brogue, des étages tirés, des occupants qui ont des rapports entre eux, et l'art de fuir ; à Darkest Dungeon, la lumière et l'usure ; aux vieux modules, la boucle, la seconde descente et le « donjon en cinq salles » ; à Legend of Grimrock et à The Witness, des énigmes dont l'état se vérifie sans juge. On laisse le donjon sans fin tiré sans cause, le butin qui tombe des monstres, et l'énigme dont la réponse est dans la tête de qui l'a écrite.

- **Le poids.** Dans l'histoire et l'instantané : **rien de plus** (la profondeur se déduit). Avec la partie : les écarts des niveaux visités, quelques centaines d'octets par niveau. Un niveau se tire à l'entrée ; son tirage prend 0,06 ms en médiane, 2,1 ms au pire (V4-356, Anteau, 950 niveaux).
- **Aucune couche nouvelle** (V4-261). Rien de gardé qui se recalcule (règle 16).
- **Le code** : V4-356 (les niveaux et les salles tirés à l'entrée, les écarts), V4-357 (le danger, l'écologie, le temps), V4-358 (les énigmes), V4-359 (le donjon en jeu : descendre, la réglette, les réglages), V4-360 (le grand donjon).

**Les sources.** Le budget de rencontre, les pièges, les sorts et le poids porté sont ceux des règles (SRD 5.2.1) ; le ruleset n'a pas de table de trésor (V4-357). Les jeux et la méthode des cinq salles sont cités de mémoire. Les nombres de niveaux, de salles et les délais de repeuplement sont des **choix maison**, non mesurés.

---

## 33. Les personnes qui pèsent (V4-267, 30 décembre)

Constat de l'audit du 30 décembre (§5.5) : les figures de l'histoire sont tirées **après** la simulation, d'après les événements. Personne n'a rien causé ; l'histoire est faite par des taux. Cette section dit comment quelques centaines de personnes peuvent peser, sans simuler chaque habitant et sans couche nouvelle. **Elle change les histoires simulées : elle attend le oui de l'auteur et le banc V4-262.** Décision : ADR 0212. Code : V4-362 puis V4-268.

### 33.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Les figures | `figuresOf` les tire du journal après coup, avec un rôle, un genre, des entrées de frise ; leurs pages (`pagesDesFigures.ts`) ; leurs légendes (§5.8) | qu'elles aient décidé quelque chose |
| Les trônes | une loi de succession, des éligibles, un trouble (régence, crise), un mariage avec une maison voisine (`sim/trones.ts`, `successions.ts`) ; les règnes numérotés | le caractère de qui règne |
| Les bandes | qui mène se **déduit** : une graine par bande, un rang par génération de vingt-cinq ans, plus les chefs tués par le personnage (`sim/chefs.ts`) | qu'un chef ne vaille pas un autre |
| Les grandes maisons, les institutions, les corps, les fois | leur force, leur siège, leur histoire | une personne à leur tête |
| La psyché | des pôles de personnalité et de convictions pour toute personne (`src/core/psyche/`), les six mœurs d'une ville | des pôles pour quelqu'un du passé |
| Les torts | des rancunes entre personnes au présent (`intrigues/wrongs.ts`, V4-235), la famille calculée (V4-238) | des rancunes qui viennent de l'histoire |

`sim/chefs.ts` donne la méthode : **une personne est un siège, une graine et un rang**. Rien d'elle n'est gardé ; la même graine redonne la même personne, dans la frise comme sur la route.

### 33.2 Deux voies, et celle qu'on recommande

| | **A. La personne décide** (Dwarf Fortress) | **B. Le mobile après coup** (Caves of Qud ; Grinblat et Bucklew, 2017) | **C. La voie mêlée** (recommandée) |
|---|---|---|---|
| Comment | une personne en place agit ; le fait sort de son choix | le fait est tiré comme aujourd'hui ; on lui trouve ensuite une raison dans ce qu'on sait de la personne | huit décisions penchent selon la personne en place ; tout le reste reçoit un mobile après coup |
| Ce que cela donne | une cause | un mobile, et plusieurs versions | une cause pour ce qui compte, un mobile pour le reste |
| Ce que cela change | toutes les histoires ; tous les réglages du banc à refaire | aucune histoire | huit taux, bornés ; les moyennes tiennent par construction (§33.5) |
| Coût | une simulation de personnes : un état, un pas, une couche | presque rien : un calcul à la lecture | un service sans état propre ; quelques octets par siège |

**On recommande C, en deux temps.** D'abord B seule (V4-362) : elle ne change aucune histoire, n'attend pas le banc, et donne tout de suite des noms et des raisons aux faits. Ensuite les huit décisions (V4-268), après le banc et le oui de l'auteur. La voie A entière est écartée : elle demande une couche, que le gel interdit (V4-261), et défait trois semaines de réglages.

### 33.2 bis La voie de l'auteur : le passé remonté, le présent décidé (30 décembre)

Proposition de l'auteur après lecture des trois voies, **retenue par lui le 31 décembre** : ne pas choisir entre C et A, mais les poser chacune là où elle coûte le moins. Le passé et le présent n'ont pas les mêmes contraintes.

| | **Le passé** (des siècles, réglés au banc) | **Le présent** (quelques années de jeu) |
|---|---|---|
| Ce qui s'y passe | la voie C : huit décisions penchent, le reste reçoit un mobile | la voie A, bornée : les personnes qui pèsent **décident** pour de bon |
| La vie des personnes | **remontée à rebours** depuis les faits : jamais simulée, jamais gardée | **suivie** : le fil de vie, saison après saison |
| Pourquoi là | simuler des vies sur deux mille ans coûte cher et défait le banc | une partie ne passe pas par le banc de deux mille ans, et c'est là que la personne qui joue regarde |

**La vie remontée à rebours.** On part d'un fait du journal qui cite un siège (« Aldène III déclare la guerre ») et l'on remonte, à graine fixe, une biographie **contrainte par les faits déjà écrits** :

| Étape de vie | Contrainte par |
|---|---|
| la naissance | l'âge à la prise du siège (§33.4), la longévité de l'espèce |
| les parents, la fratrie | le titulaire précédent s'il est de la même maison ; la loi de succession ; la parenté du lieu (`specs/societes.md` §4) |
| la jeunesse | les faits de sa ville dans ces années-là : une famine, une guerre perdue, une épidémie, une persécution. C'est d'eux que sortent ses pôles quand ils s'écartent des mœurs, et ses rancunes |
| l'union, les enfants | l'union du trône au journal ; l'héritier ; les usages du lieu |
| la prise du siège | le fait qui l'ouvre : une mort, une élection, une usurpation, une fondation |
| la fin | le fait qui ferme son rang, ou la longévité |

Rien n'est gardé : `vieDe(siège, rang)` se recalcule quand on ouvre la page de la figure, et rend toujours la même vie. Elle ne contredit jamais le journal, puisqu'elle n'en lit que les faits. **Limite dite** : c'est une explication, pas une cause. Elle rend le fait plausible ; elle ne l'a pas produit. Les vraies causes du passé restent les huit décisions qui penchent (§33.5), et les deux se cumulent : la décision dit *qui*, la vie remontée dit *d'où cela venait*.

**Le présent décidé.** À partir du jour où la partie commence, pour les personnes qui pèsent **près du personnage**, le tirage penché est remplacé par un vrai choix :

- **Qui** : les titulaires de siège de l'État où est le personnage et de ses voisins, leurs héritiers, les chefs des grandes maisons de ces États. Soixante personnes au plus à la fois (choix maison) ; les autres sièges du monde continuent à pencher un tirage, comme dans le passé.
- **Comment** : le choix calculé de `specs/societes.md` §12.9, à la saison, sur les leviers de leur fonction (§12.2 là-bas), d'après leurs pôles, leur ambition, leurs rancunes et leur situation. Jamais un appel de modèle.
- **Leur vie** avance par le fil de vie (`specs/vie-du-monde.md` §20) : noces, naissances, maladies, morts, qui ouvrent des successions réelles. Leur vie d'avant le premier jour est la vie remontée : il n'y a pas de couture.
- **Les familles** : la maison d'un siège est une famille calculée (V4-238) dont les membres proches ont un fil. Une rancune passe d'une génération à l'autre par des personnes, plus par une table.
- **Ce qu'elles décident s'écrit** comme les décisions du personnage : des faits qui pèsent (`decision_publique`, `specs/societes.md` §12.13), que le pas annuel lit. Aucune couche nouvelle : c'est le canal qui existe.

**Les garde-fous.**
- **Un banc court** : dix années jouées sans personnage, sur dix graines. Les fourchettes du banc long doivent tenir à l'échelle (ni plus du double des guerres attendues en dix ans, ni un État qui avale ses voisins). Sans ce banc, le présent décidé ne s'allume pas.
- **Le réglage `personnes`** gagne un quatrième cran, `vivent` : `effacees` (défaut), `mobiles`, `decident` (le passé penche), `vivent` (le présent est décidé).
- **Si le personnage s'éloigne**, les personnes sorties du cercle reviennent au tirage penché ; ce qu'elles ont décidé reste écrit.

**Comment les jeux d'émergence évitent la dérive, et ce qu'on en garde** (regard du 31 décembre, à la demande de l'auteur).

| Jeu | Ce qui tient son émergence | Chez nous |
|---|---|---|
| Dwarf Fortress | Un vocabulaire fermé (les `raws`) : rien ne naît hors des listes. Des plafonds durs (population, sites). Des mondes **rejetés** quand ils sortent des seuils, puis retirés. Quatre principes de Tarn Adams, dont « calquer le modèle sur un analogue réel » pour corriger un défaut d'après le réel | Listes fermées partout ; plafond de soixante ; le banc et son garde-fou du pire monde (§34) |
| Caves of Qud | L'événement est décidé d'abord, la cause est inventée ensuite d'après l'état des entités : aucune chaîne ne peut diverger | La vie remontée à rebours, le mobile après coup (§33.7) |
| RimWorld | Un conteur règle la cadence : un délai minimal entre deux gros événements, un gros événement forcé si rien n'arrive trop longtemps | **Ajouté ci-dessous** : un budget de grands faits |
| Crusader Kings 3 | Chaque décision est pondérée par les traits ; agir contre son caractère coûte (le stress) ; on ne déclare pas une guerre sans motif reconnu (casus belli) ; coalitions contre qui grossit trop | Le choix calculé d'après les pôles ; **ajoutés ci-dessous** : la raison exigée, le frein de retour |

Trois garde-fous de plus, tirés de ce regard (choix maison, à régler au banc court) :

- **La raison exigée.** Une personne ne prend une grande décision (guerre, usurpation, persécution, rupture d'alliance) que si un fait du journal la fonde : une rancune, un droit, une dette, une offense. Sans fait, la décision n'est pas dans ses choix. C'est le casus belli, étendu.
- **Le budget de grands faits.** Par État et par année jouée, un grand fait décidé au plus ; un second attend l'année suivante. La cadence reste celle du banc long, quelle que soit l'humeur des personnes.
- **Le frein de retour.** Plus un État s'écarte de ses fourchettes du banc (taille, guerres en cours, trésor), plus les choix qui l'en écartent encore pèsent peu, et plus ses voisins se liguent. La dérive se freine d'elle-même, sans jamais annuler un fait écrit.

Sources : le chapitre de Tarn Adams (*Game AI Pro 2*, ch. 41) relu ; l'article de Grinblat et Bucklew sur Qud (2017) lu par son résumé ; les journaux de développement de CK3 (31 et 58) et les réglages du conteur de RimWorld lus par des reprises de forum ; le rejet des mondes de Dwarf Fortress cité de mémoire (le wiki répond 429).

**Ce que cela coûte.** Rien dans l'instantané pour les vies remontées. Pour le présent décidé : soixante fils de plus, rejoués comme les autres, et quelques faits qui pèsent par an. Le temps **n'a pas été mesuré**.

### 33.3 Qui pèse : des sièges

Une **personne qui pèse** est la personne qui tient un **siège**. Huit sièges, fermés :

| Siège | Combien | Rang du titulaire lu sur |
|---|---|---|
| `throne` qui règne sur un État | un par État | le numéro du règne (existe) |
| `heir` qui doit lui succéder | un par État à loi héréditaire | le règne, la loi de succession |
| `band` qui mène une bande | un par bande | `rangDuChef` (existe) |
| `faith` qui tient une foi, un courant | un par foi d'État, un par courant vivant | une génération de vingt ans |
| `house` qui mène une grande maison | une à trois par État, d'après les éligibles et la société (§27) | une génération de vingt-cinq ans |
| `institution` qui mène une institution forte (0,6 ou plus) | une par ville au plus, la plus forte | une génération de quinze ans |
| `body` qui mène un corps de plusieurs villes | un par corps (`specs/societes.md` §3.5) | une génération de quinze ans |
| `command` qui commande les armes, quand ce n'est pas qui règne | un par État dont le commandement est à part (`specs/societes.md` §7.5) | une génération de dix ans, ou la guerre |

**Le budget : trois cents sièges vivants au plus sur Anteau.** Quand il y en a davantage, on garde par ordre : les trônes, les héritiers, les corps, les fois, les bandes de cent personnes ou plus, les commandements, puis les maisons et les institutions par force décroissante. Le nombre réel de sièges d'Anteau **n'a pas été compté** : c'est la première mesure de V4-362.

Un changement de titulaire avant la fin de sa génération (une mort à la guerre, une usurpation, un chef tué par le personnage) avance le rang d'un cran, comme les bandes le font déjà.

### 33.4 Ce que porte une personne

Tout se **déduit** de la graine du siège et du rang. Rien n'est gardé, sauf les rancunes.

| Ce qu'elle porte | D'où |
|---|---|
| un nom, un genre | la langue de son peuple (V4-37), comme `nomDuChef` |
| une espèce, un âge | l'espèce de son peuple ; l'âge à la prise du siège tiré d'après la longévité (V4-41), puis les années tenues |
| une maison | la maison du trône, ou une des grandes maisons de l'État |
| quatre pôles | `peace_force` (paix ou force), `order_freedom`, `wealth_honor`, `individual_collective` : tirés **autour des mœurs de sa ville** au jour de sa prise de siège, avec un écart de ± 0,3. Une ville guerrière donne plus souvent quelqu'un de guerrier, pas toujours |
| une ambition | une parmi cinq, fermées : `keep` tenir, `expand` agrandir, `enrich` enrichir, `avenge` venger, `convert` convertir ; d'après ses pôles et la situation de son siège à son arrivée |
| des liens | l'union du trône (existe), l'héritier, la maison |
| **des rancunes** (gardées) | trois au plus par siège : contre quel siège, depuis quelle année, pour quel fait du journal. Elles passent au titulaire suivant s'il est de la même maison, et s'éteignent après deux générations |

### 33.5 Ce qu'elle décide

Huit décisions, fermées. Pour chacune, **le taux d'aujourd'hui devient la pente** : la couche tire comme avant, avec le même tirage, mais contre un taux multiplié par un facteur lu sur la personne en place.

| Décision | Couche qui tire déjà | Ce qui fait pencher |
|---|---|---|
| déclarer une guerre, ou la refuser | `guerres` | `peace_force` ; l'ambition `expand` ou `avenge` ; une rancune contre la cible |
| usurper | `regnes` (la crise du trône) | l'ambition et `order_freedom` de qui peut prétendre : l'héritier écarté, une grande maison, qui commande |
| réformer (un axe du régime, une loi) | `politique`, `edits` | `order_freedom`, `individual_collective` de qui règne |
| persécuter | `religions`, `violences` | `order_freedom` ; l'ambition `convert` ; une rancune |
| prêcher un schisme | `religions`, `courants` | les pôles de qui tient la foi, contre ceux de qui règne |
| fonder une institution | `societe` | l'ambition ; les valeurs de qui règne ou de la maison |
| trahir (rompre un pacte, changer de camp) | `guerres`, les pactes | `wealth_honor` ; une rancune |
| épouser | `regnes` (l'union du trône) | l'ambition ; une rancune l'interdit |

**Trois règles tiennent les moyennes**, pour que les fourchettes du banc restent valables :
- le facteur est **borné de 0,5 à 2** ;
- il est **symétrique** : sur l'ensemble des personnes tirées autour d'une même ville, sa moyenne géométrique est 1. Les personnes ne rendent pas le monde plus guerrier ; elles disent **quand** et **par qui** ;
- **le même tirage** sert : aucun tirage n'est ajouté ni décalé dans la couche. Avec le service coupé, l'histoire est celle d'aujourd'hui à l'octet près.

**La personne est nommée comme cause.** Le fait au journal porte le siège et le rang de qui a décidé, et la raison en trois mots clés (le pôle, l'ambition ou la rancune qui a pesé le plus). Une rancune naît des faits eux-mêmes : une guerre perdue, une union refusée, une trahison, un parent tué.

Une décision par personne et par an, au plus.

**Codé (V4-268, 31 décembre)** : `worldgen/decisions.ts` (le facteur, sans tirage) et `history/sim/decideurs.ts` (qui décide, les rancunes). Précisions :
- une guerre contre un signataire d'un pacte est une **trahison** : c'est son facteur qui joue, pas celui de la guerre ; ne pas venir défendre un allié en est une autre ;
- **qui a déjà décidé dans l'année laisse la place** : le commandement pour la guerre et la persécution ; la grande maison de la ville, puis la première tête de l'institution, pour une fondation. Un édit attend l'année suivante ;
- **un massacre** vient du pouvoir de la ville, ou de sa grande maison là où personne ne règne ; **un sac** reste l'affaire de la guerre ;
- **un axe de régime** qui bouge n'est signé de personne : des faits le déplacent. L'édit né d'une famine, d'une guerre ou d'une dette, si ;
- **les rancunes** : une guerre perdue, une trahison, une capitale mise à sac, une union refusée (la maison à qui l'on en veut offre une alliance : on refuse, et elle en garde l'offense). Elles passent à deux règnes, et une crise du trône les efface : c'est une autre maison ;
- **une rancune ne rend pas plus violent** : elle détourne vers sa cible la part des autres voisins ;
- **une usurpation** se tire encore après coup dans les lignées ; elle cite qui a disputé le trône quand la simulation y a vu une crise, sinon qui règne ensuite.

### 33.6 Une couche, ou un service ?

**Un service, pas une couche.** `titulaireDe(siège, année)` est une fonction pure, sans pas annuel et sans tirage à elle : elle se lit depuis les couches qui existent. Elle n'entre pas dans `COUCHES`, et le gel (V4-261) est respecté. Les couches ne sont pas récrites : chacune reçoit **une ligne** là où elle compare un tirage à un taux.

Les rancunes sont la seule chose gardée : une petite table dans l'instantané, écrite par les couches au moment où elles écrivent le fait.

### 33.7 Le mobile après coup, et ses versions

Pour **tous les autres faits** (et dès le premier temps, pour tous), un mobile se calcule à la lecture, sans rien changer à l'histoire : `mobileDe(fait, personne)` choisit, dans ce que la personne porte, la raison la plus forte qui va dans le sens du fait. « Elle a fermé les ports : elle tenait à l'ordre, et la guilde l'avait humiliée à son sacre. »

**Plusieurs versions d'un même fait**, toutes calculées, aucune gardée :

| Version | Qui la dit | Ce qu'elle retient |
|---|---|---|
| la vraie | le journal, la page réservée au MJ | le fait et la cause |
| celle du pouvoir | la proclamation, les chroniques (`specs/societes.md` §9) | le mobile le plus honorable que la personne permet |
| celle de l'adversaire | l'État ou la maison lésée | le mobile le plus bas : la rancune, l'appât |
| celle des conteurs | la légende (§5.8), après deux générations | un mobile simplifié, la date décalée, un dieu pour cause |

Elles passent par la mémoire et le mensonge (V4-45) et par les biais des voix (`specs/societes.md` §9.4). Rien de neuf n'est gardé : la vérité seule est au journal.

### 33.8 Ce que le jeu en reçoit

- **Les figures du wiki sont ces personnes.** `figuresOf` ne tire plus après coup celles que la simulation a fait vivre ; il garde son tirage pour les figures sans siège (une personne qui a mené un exode, vaincu un fléau).
- **Au présent**, les titulaires vivants sont des personnes comme les autres : une page, une psyché (ses quatre pôles deviennent ses convictions), un fil de vie (`specs/vie-du-monde.md` §20), des groupes qui les aiment ou les haïssent pour une raison dite (§20.7 là-bas).
- **Leurs descendants et leurs rancunes existent** : la famille calculée (V4-238) part de la maison du siège ; une rancune de l'histoire devient un tort au présent (V4-235), que le personnage peut servir, apaiser ou exploiter.
- **Le canal** (§31.5) : la cause d'un fait, la frise et la page de la figure ; ses versions, le récit des voix ; une rancune, un tort dans les intrigues.
- **Le personnage peut tenir un siège** : c'est la symétrie (V4-292). Tant qu'il le tient, la décision n'est pas tirée : elle lui est posée.
- **La main du MJ** : la page d'une figure se corrige à la main ; un pôle, une ambition, une rancune écrits l'emportent sur le tirage.

### 33.9 Le poids, le coût, le banc

- **Dans l'instantané** : les rancunes, trois au plus par siège, une douzaine d'octets chacune. À trois cents sièges : **onze kilo-octets au plus**. Les titulaires eux-mêmes ne pèsent rien.
- **En temps** : une lecture par décision tirée, quelques centaines par an. **Non mesuré** ; le budget est celui de V4-264.
- **Au banc** (V4-262) : les fourchettes existantes doivent tenir sans retouche, puisque les moyennes sont tenues par construction ; si elles ne tiennent pas, c'est le service qui est faux, pas les fourchettes. Un invariant de plus : toute guerre, usurpation, réforme, persécution, tout schisme, toute fondation, trahison ou union du journal **cite un siège et un rang**.
- **Un réglage de monde, `personnes`** : `effacees` (défaut : l'histoire d'aujourd'hui), `mobiles` (le premier temps), `decident` (les deux).

### 33.10 Deux souverains, la même année

Le royaume de Sarranque, mœurs plutôt guerrières, sort d'une guerre perdue contre son voisin ; le taux de guerre de l'année est de 6 %. Le tirage de l'année donne 0,08.

- **Aldène III**, tirée près des mœurs : `peace_force` vers la force, ambition `avenge`, une rancune contre le voisin (la guerre perdue par son père). Facteur 2 : le taux passe à 12 %. 0,08 est dessous : elle déclare la guerre. Le journal dit : « Aldène III, pour venger la défaite de son père. »
- **Aldène III**, tirée à l'écart : `peace_force` vers la paix, ambition `keep`. Facteur 0,5 : 3 %. 0,08 est au-dessus : pas de guerre cette année. Rien au journal, sinon que la rancune demeure pour qui lui succédera.

Même monde, même graine d'année, même tirage : deux histoires. Sur cent souverains de Sarranque, il y a autant de guerres qu'aujourd'hui.

### 33.11 Ce qu'on prend aux jeux, le code, les sources

**Aux jeux** (de mémoire) : à Dwarf Fortress, des personnes qui agissent et dont l'histoire sort ; à Crusader Kings, le caractère de qui règne fait pencher ce qui arrive au royaume, et les rancunes s'héritent ; à Caves of Qud, le mobile trouvé après coup et les versions qui se contredisent. On laisse la simulation de chaque courtisan.

- **Le code** : V4-362 (les sièges, les titulaires déduits, le mobile après coup et ses versions : ne change aucune histoire) puis V4-268 (les huit décisions penchent, les rancunes : attend le banc et le oui de l'auteur) ; V4-364 (le présent décidé : les personnes qui pèsent près du personnage choisissent pour de bon ; attend V4-274, V4-301 et un banc court). La vie remontée à rebours entre dans V4-362.
- **Les sources.** Grinblat et Bucklew, « Subverting historical cause and effect: generation of mythic biographies in Caves of Qud » (2017) : cité d'après le ticket et de mémoire, **non relu** ce jour. Les bornes du facteur, les durées de génération et le budget sont des **choix maison**.

---

## 34. Un monde généré dont le présent sort de l'histoire (V4-265, 30 décembre)

Constat de l'audit du 30 décembre (§5.3) : la couche de convergence plie les deux derniers siècles pour retomber sur la carte (§6). C'était juste pour une carte **importée**, que l'auteur a dessinée (choix H1 du 7 décembre). Pour une carte **générée dans l'app** (V4-244 à 246), personne n'a dessiné ce présent : le tenir n'a plus de raison, et la période pliée est justement celle dont les PNJ se souviennent. **Cette section change les histoires des mondes générés : elle attend le oui de l'auteur avant tout code.** Décision : ADR 0214. Code : V4-266.

### 34.1 Ce qui existe

| Sujet | Ce qui existe |
|---|---|
| La convergence | une fenêtre (les 15 derniers pour cent de la durée, trente ans au moins) où les couches `population`, `politique` et `guerres` **penchent** vers la carte ; puis un règlement dans les dix dernières années : traités, ralliements, indépendances, chutes, transferts de capitale, paix (`sim/convergence.ts`). Au présent, `ecartAuPresent` est vide |
| La carte à une date | `carteADate.ts` et `mapViewALaDate.ts` redessinent déjà les frontières d'une année passée d'après l'histoire |
| Le dessin | la carte est dessinée depuis une géométrie gardée, cellule par cellule (ADR 0133), pas depuis une image |
| Les États nés en chemin | l'histoire fait naître, tomber et nomme des États qui ne sont pas sur la carte (`sim/politique.ts`, `noms.ts`) |
| Les villes | la simulation n'en crée pas : les sites viennent de la carte ; une ville peut être fondée, ruinée, refondée |

### 34.2 Ce que la carte garde, ce que l'histoire écrit

Pour un monde au **présent libre** :

| La carte garde (la géographie) | L'histoire écrit (le présent) |
|---|---|
| les terres et les eaux, le relief | qui est maître de chaque ville |
| les biomes, le climat de départ | les États vivants, leurs noms, leurs capitales |
| les fleuves, les volcans, les côtes | la population de chaque ville |
| **les emplacements de villes** | lesquelles sont habitées, lesquelles sont des ruines |
| | **les routes** : tout le réseau naît de l'histoire (§35.7, V5-18). Un monde généré sans climat par cellule garde celles de la carte |
| | les peuples et les lignées de chaque ville |
| | les fois, leurs centres, leurs courants |

Rien d'autre ne change : les couches, leurs taux et leurs causes restent ceux d'aujourd'hui.

### 34.3 Trois options

Aucune n'est mesurée : les tailles sont celles des tickets. Ce que l'on retire est compté : sur Anteau, 90 événements de règlement dans les dix dernières années d'une histoire de 300 ans (67 traités, 19 chutes d'États, 4 capitales déplacées), 11 au bout de 2 000 ans.

| | **A. Le présent libre, départ inchangé** (recommandée) | **B. Le présent libre, départ de rien** | **C. La convergence allégée** |
|---|---|---|---|
| Ce que deviennent les États, peuples et fois de la carte générée | ce qu'ils sont déjà pour la simulation : **le point de départ**. L'histoire part comme aujourd'hui ; la fenêtre et le règlement ne tournent pas | rien : la carte ne donne que la géographie ; les peuples naissent par région, les États par les règles de naissance qui existent | ils restent le présent pour les **populations** seulement ; frontières, capitales et fois sont libres |
| Le présent | celui que l'histoire a produit | de même | un mélange |
| Ce qu'il faut écrire | un drapeau, trois couches qui ne penchent plus, une couche sautée, la carte redessinée | tout A, plus une règle de peuplement initial et un nouveau réglage du banc | le règlement retiré, la pente gardée pour une couche |
| Taille | `M` (c'est V4-266 tel qu'il est écrit) | `L`, et le banc à refaire | `S` à `M` |
| Risque | un monde qui se vide ou se fige : tenu par les fourchettes du §34.5 | le même, plus des débuts d'histoire jamais réglés | le plus faible ; mais les deux derniers siècles restent en partie pliés |
| Ce que l'on gagne | les deux derniers siècles sont vrais | de même, et un monde sans État « de naissance » | peu |

**L'auteur a retenu A le 31 décembre.** Elle retire le théâtre sans rien inventer : le départ de l'histoire est déjà réglé au banc, et seul ce qui pliait la fin disparaît. B reste possible plus tard, comme un réglage de plus.

### 34.4 Ce que l'écran redessine

- **Les frontières** : au présent libre, la géométrie gardée reste celle de la carte générée ; la vue du présent (`mapViewOf`) donne chaque cellule au maître de la ville vivante la plus proche, par la fonction qui dessine déjà une année passée (`frontieres.ts`). Le dessin suit donc aussi l'histoire d'après le présent. Aucun dessin nouveau.
- **Les noms et les capitales** : ceux de l'histoire. Un État né en chemin porte le nom que l'histoire lui a donné.
- **Les villes** : une ville vide au présent est une ruine, dessinée comme les ruines d'aujourd'hui ; un emplacement libre où l'on vit est une ville de plus, reliée par son sentier (le sentier compte pour le voyage, il ne se dessine pas).
- **Le wiki** : les pages des États et des villes naissent du présent de l'histoire, pas de la carte générée. La page d'un État de la carte qui est tombé est une page d'État disparu. Ont leur page dès la création : les capitales, et autant d'autres grandes villes que la carte en montrait.
- **Le peuple d'une ville** reste, dans le monde abstrait, celui qui l'a nommée (la langue des noms en vient) ; qui y vit aujourd'hui se lit dans le résumé, et de là dans les parts de sa page. Sa foi est la religion de la carte dont descend celle que la ville suit.
- **La carte générée d'origine** n'est montrée nulle part : l'histoire ne part pas d'elle, mais de quelques villes et de leurs premiers États, et l'écran des dates montre ces années-là. Seules ses terres sont gardées.

### 34.5 Les fourchettes du banc, sans convergence

Un monde ne doit **ni se vider ni se figer**. Sept invariants, joués dans les deux modes (carte importée : convergence ; carte générée : présent libre) : thèmes « présent » et « présent libre » du banc, `sim/coherence/present.ts`. Les bornes, proposées en décembre, sont **réglées le 31 décembre** sur dix cartes tirées par le générateur de l'app (300 et 1 000 ans) et dix graines d'Anteau (300 ans), réglages simples ; les trente mondes les tiennent.

| Invariant | Borne proposée | Borne retenue | Mesuré |
|---|---|---|---|
| la population totale au présent, sur celle de la carte | 0,4 à 2,5 | **un tiers** à 2,5 | 0,40 à 0,81 |
| les États vivants | deux au moins ; de la moitié au double de ceux de la carte | deux au moins, la moitié au moins de ceux de la carte ; **au plus un pour cinq villes vivantes** | un pour 7 à un pour 30 |
| le plus grand État | sept villes sur dix au plus | la même | 11 à 46 % |
| les villes qui ont changé de maître en deux siècles | 10 à 70 % | 10 à **85 %** | 31 à 79 % |
| les sites en ruine, sur ceux qui ont vécu | un sur trois au plus | la même | 5 % au plus |
| les événements de règlement des dix dernières années | aucun | aucun (sans objet quand la carte dit le présent) | aucun |
| les faits des deux derniers siècles sans cause au journal | aucun | aucun | aucun |

**Pourquoi le double des États ne tient pas.** L'histoire part de vingt-cinq à cinquante États (trente et un sur Anteau, dont la carte en montre neuf), et la convergence faisait tomber les surnuméraires à la fin. Sans elle, il en reste de trente à cent vingt-cinq, dont une bonne part de cités d'une ou deux villes. C'est le monde que la simulation a toujours raconté dans son passé ; on juge donc son morcellement, pas le nombre qu'un générateur avait dessiné. Aucun taux n'a bougé.

**Le garde-fou du pire monde.** À la création d'une partie, un monde qui sort des bornes n'est pas livré tel quel : l'histoire est rejouée avec la graine suivante (trois essais au plus, de façon déterministe ; la graine retenue devient celle du monde), et l'écran dit ce qui a été fait, pendant le calcul et avant d'entrer dans la partie. Au troisième échec, le monde est livré avec la convergence, et le dit. Avec tous les réglages vivants, plus remuants, deux cartes sur dix demandent un second essai.

### 34.6 Les parties déjà commencées, et le réglage

- **Rien ne change pour une partie existante.** Le drapeau `presentLibre` est écrit dans le monde abstrait à sa création ; absent, la convergence tourne comme aujourd'hui, et le journal est le même à l'octet près.
- **Une carte importée garde toujours la convergence** (choix H1) : son présent a été dessiné. Le drapeau ne se lit jamais dans un fichier.
- **Une carte générée** reçoit un réglage à l'écran « Nouvelle partie », « Le monde d'aujourd'hui » : « Né de l'histoire » (d'office, le banc tient) ou « Celui de la carte ».
- Ce réglage ne se change pas en cours de partie : il décide de l'histoire entière.
- **Trois choses de plus que prévu ne regardent plus la carte**, parce qu'elles supposaient son présent : les guerres datées de la carte (elles nomment des États qui ont pu tomber), le glissement des terres vers les tailles de la carte, et l'immortalité des États de la carte avant le présent. Après le présent, les États du monde ne disparaissent pas, comme dans toute partie.

### 34.7 Le poids, le code, les sources

- **Le poids** : un drapeau dans le monde abstrait, mais plus d'États et de villes, donc plus de pages à la création : de 68 à 138 et de 120 à 278 fiches sur deux cartes essayées, et 12 à 23 % d'octets en plus à l'import (une seule fois).
- **Le temps** : une histoire de 300 ans se calcule un quart à un tiers plus vite (4 à 6 s au lieu de 5 à 9, machine de Claude) ; un essai de plus la double.
- **Aucune couche nouvelle** : une couche est sautée.
- **Le code** : V4-266, d'après les lignes directrices écrites dans ce ticket. Il attend le oui de l'auteur et un banc qui retient (V4-264).
- **Les sources** : aucune. Les bornes du §34.5 sont des **choix maison**, à régler.

## 35. La terre qui nourrit, les routes qui naissent (V5-16, 31 décembre)

Choix de l'auteur du 30 décembre : Azgaar ne donne plus que la terre (`docs/audit/2026-12-30-generation-de-carte.md` §7.1). Le §34 a rendu à l'histoire les États, les maîtres et les populations d'un monde généré. Il restait deux choses que la carte décidait encore : **combien une ville peut nourrir de gens** (la population qu'Azgaar lui avait donnée, ou une table par biome pour un emplacement libre) et **quelles villes sont reliées** (les routes qu'Azgaar avait dessinées). Cette section est le versant spatial du §34. **Elle change les histoires des mondes générés : son code attend le oui de l'auteur.** Décision : ADR 0227. Code : V5-17 (la terre), V5-18 (les routes).

Les chiffres « mesurés » viennent d'un prototype jetable joué sur Anteau (4 741 cellules dont 3 453 de terre, 5,3 millions de km², une cellule de terre de 1 540 km² en moyenne ; `carte-routes-et-accueil/prototype-anteau.mjs` dans les fichiers du projet, hors dépôt). Les constantes sont des **choix maison**, à régler au banc par V5-17 et V5-18.

### 35.1 Ce qui existe

| Sujet | Ce qui existe |
|---|---|
| La fertilité | `fertiliteDe` (`worldgen/milieu.ts`, §17.1) : une table du sol par biome, croisée avec la chaleur, la pluie, le fleuve et trois marches d'altitude. Deux cellules d'un même biome et d'un même climat ont la même, marais ou versant |
| La capacité d'une ville | 1,15 fois la population de la carte ; pour un emplacement libre, une table par biome de 300 à 2 000 (`sim/monde.ts`) |
| Où une ville peut naître | aux villes de la carte, et aux emplacements libres : une cellule habitable pour trois villes, choisie d'après la population rurale d'Azgaar, à 40 km au moins de toute autre (`azgaar/import.ts`) |
| Les liens | ceux que la carte a dessinés, plus un sentier par emplacement libre vers la ville la plus proche. Un lien est une distance et un terrain dominant |
| Le genre d'un lien | simulé (§13.2) : tout est sentier au départ, l'usage en fait une route, l'abandon l'efface |
| Le tracé, les gués, les cols | lus sur la carte au moment du voyage (`climatDeLaCarte.ts`, `voyage/saisonDeLaRoute.ts`, V5-9 et V5-15) ; l'histoire ne les connaît pas |
| L'entretien | un État qui vit ses finances paie ou coupe un poste « routes » (`depense.ts`, V4-341) ; ce poste n'agit aujourd'hui que sur la garde des liens |
| Le climat par cellule | température, pluie, hauteur, eaux et rivières de chaque cellule sont gardés dans `map_geometry` (V5-9) |

La simulation ne lit pas la géométrie : elle reçoit le monde abstrait (`world.ts`). Tout ce qu'elle doit savoir de la terre et des tracés lui est donc donné **une fois, à la création du monde**, comme la distance d'un lien ou le climat d'une ville le sont déjà.

### 35.2 Trois options

| | **A. Les emplacements de la carte, notre mesure, nos routes** (recommandée) | **B. Tout de notre main** | **C. La mesure seule** |
|---|---|---|---|
| Où une ville peut naître | aux emplacements de la carte générée (ses villes deviennent des **candidats**, sans taille ni rang), plus des emplacements libres choisis par notre mesure | à des emplacements tirés par nous seuls ; les villes de la carte générée ne servent plus à rien | comme A |
| Combien elle nourrit | notre capacité d'accueil (§35.3, §35.4) | de même | de même |
| Les liens | aucune route à l'an zéro ; des **liens possibles** entre pays voisins, par le chemin le moins coûteux ; l'usage les trace | de même | ceux de la carte, comme aujourd'hui ; seul leur tracé passe par le chemin le moins coûteux |
| Sur Anteau (mesuré) | 908 candidats comme aujourd'hui (681 + 227) ; 2 295 liens possibles au lieu de 960 environ, dont 9 sur 10 des liens d'Azgaar | autant de candidats, placés ailleurs | 960 liens |
| Ce qu'il faut écrire | V5-17 `M`, V5-18 `L`, tels qu'ils sont au backlog | A, plus un tirage des emplacements, de leurs noms, de leurs ports et des régions du climat : un ticket `L` de plus, et le banc du §34.5 à refaire | V5-17 `M`, V5-18 réduit à `M` |
| Ce qu'on gagne | chaque ville a sa taille pour une raison, chaque route aussi ; une ville fondée hors carte se relie à ses voisines | de même, et plus rien d'Azgaar dans la société | la taille seulement ; deux villes que la carte n'a pas reliées ne le seront jamais |
| Risque | des mondes plus plats ou mal reliés : tenu par le §35.8 | le même, plus des débuts d'histoire jamais réglés | le plus faible |

**L'auteur a retenu B le 1er janvier 2027** : rien de la société ne doit venir d'Azgaar, pas même l'endroit des villes. Tout ce que cette section dit de A vaut pour B, sauf l'origine des emplacements : ils se tirent par la règle du §35.11, et il n'y a plus deux sortes d'emplacements (villes de la carte, emplacements libres) mais une seule. A avait été recommandée parce qu'Azgaar place ses villes d'après la terre ; la mesure du §35.11 le confirme (neuf de ses villes sur dix sont à moins de 45 km d'un des nôtres), et dit aussi que B ne coûte rien à la cohérence du monde. Le « départ de rien » du §34.3, choisi le même jour, est au §36.

Une **carte dessinée par l'auteur** (importée) garde ses villes, leurs tailles au présent et ses routes au présent, quelle que soit l'option (§35.9).

### 35.3 La capacité d'accueil d'une cellule

Combien de personnes un kilomètre carré de cette terre nourrit, villes et campagnes ensemble. Un croisement de champs, à la manière de Dwarf Fortress, sans table par biome : le biome est déjà la conséquence de la chaleur et de la pluie.

Les champs d'une cellule de terre, tous lus ou déduits de `map_geometry` :

| Champ | D'où | Unité |
|---|---|---|
| `T` | température gardée (V5-9) | °C |
| `P` | pluie gardée | 0 à 100, comme `climate.precipitation` |
| `relief` | la moyenne, sur les cellules voisines de terre, de l'écart d'altitude divisé par la distance entre les centres | mètres par kilomètre |
| `fleuve` | la cellule est sur une rivière | oui ou non |
| `eauVoisine` | une cellule voisine est sur une rivière ou est un lac | oui ou non |
| `cote` | une cellule voisine est la mer | oui ou non |
| `marais` | le biome de la carte est un marais | oui ou non |

`entre(v, a, b)` vaut 0 sous `a`, 1 au-dessus de `b`, et monte en ligne droite entre les deux (c'est déjà la fonction de `milieu.ts`).

1. **La chaleur**, inchangée : `T ≤ 24 → 0,15 + 0,85 × entre(T, −5, 8)` ; au-delà, `1 − 0,4 × entre(T, 24, 32)`.
2. **Le drainage**, de 0 (l'eau reste) à 1 (elle file) : `entre(relief, 0,5, 12)`.
3. **L'eau du sol** : `w = entre(P, 0, 45) + 0,25 × entre(P, 85, 100) + (fleuve ? 0,35 : eauVoisine ? 0,15 : 0) + (marais ? 0,4 : 0) − 0,35 × drainage`.
4. **Ce que l'eau permet** : 0,08 sous `w = 0,15` (trop sec) ; une droite de 0,08 à 1 entre 0,15 et 0,6 ; 1 de 0,6 à 0,95 ; puis, la terre étant noyée, de 1 à 0,45 entre 0,95 et 1,25.
5. **La pente** : `1 − 0,65 × entre(relief, 6, 30)`. Un versant se pâture, il ne se laboure pas.
6. **La fertilité** de la cellule : chaleur × eau × pente, de 0 à 1 ; un glacier, 0,05 fois cela. **1 est une bonne terre à blé**, comme au §17.1.
7. **L'accueil**, en personnes par km² : `12,5 × fertilité + (3 si cote) × chaleur + (2 si fleuve ou lac) × chaleur`. Les deux derniers termes sont la pêche et l'eau qui porte.

12,5 personnes par km² pour la meilleure terre est calé pour que le monde garde son échelle : sur Anteau, la somme des capacités des villes (§35.4) donne 4,7 millions, pour 4,4 aujourd'hui.

Mesuré sur Anteau, en personnes par km² :

| | Accueil |
|---|---|
| Une plaine de forêt tempérée, au bord d'un fleuve | 14,5 |
| La même, sans eau proche | 12,5 |
| Un versant du même biome (17 m par km) | 8,5 |
| Un marais | 8,6 |
| Une prairie sèche (pluie 15) | 5,7 |
| La même prairie, traversée par un fleuve | 14,5 |
| Moyennes par biome | forêt tempérée 11,5 ; forêt pluvieuse tempérée 8,7 ; marais 7,5 ; prairie 7,3 ; taïga 2,3 ; désert froid 0,6 ; toundra 0,2 ; glacier 0 |
| Dans un seul biome, du dixième le plus pauvre au plus riche | prairie : de 0,9 à 12,5 ; forêt tempérée : de 8,1 à 14,5 |

L'indice d'habitabilité d'Azgaar et cette mesure sont liés à 0,55 : ils disent en gros la même chose, sans être le même calcul.

**Une seule fertilité.** `fertiliteDe` garde son nom et son sens, et rend le point 6. Le `Lieu` de `milieu.ts` gagne `relief`, `eauVoisine` et `marais`. L'histoire (§17), la réserve de nature, la production des denrées, les cultures de la contrée (`contree/sol.ts`) et le partage des ruraux lisent cette même fonction. La table `SOL` par biome disparaît. Un lieu sans ces champs (monde écrit à la main, monde créé avant) garde **l'ancien calcul, à l'octet près** : c'est la présence des champs qui choisit, comme pour les fronts de V5-15.

### 35.4 Du pays à la ville : jusqu'où elle grossit

- **Le pays d'un emplacement.** Chaque cellule de terre va à l'emplacement (ville ou emplacement libre) qu'on rejoint au moindre effort (§35.6) : une seule propagation depuis tous les emplacements à la fois. Le partage se fait entre **tous** les emplacements, habités ou non : il ne change jamais au cours de l'histoire, et rien n'est à recalculer chaque année.
- **Le terroir** : la somme, sur les cellules du pays, de `accueil × aire ÷ (1 + (effort ÷ 45)²)`, l'effort étant celui de la cellule à l'emplacement, en kilomètres d'effort. C'est la forme du partage des ruraux de la contrée. Sur Anteau, 68 % de l'accueil du monde tombe dans un terroir ; le reste est trop loin de tout.
- **La capacité de la ville** : un sixième du terroir. Cinq personnes aux champs en nourrissent une en ville : c'est déjà la règle de la contrée (§12.3 de `specs/generation-du-monde.md`).
- **La capitale vit aussi de ses villes.** Avec la terre seule, les villes se ressemblent trop (mesuré : la plus grande à 16 000, pour 56 000 aujourd'hui). Le plafond de la capitale d'un État gagne donc 10 % (6 avant V5-68) de la somme des plafonds de ses autres villes vivantes, sans dépasser quatre fois le sien. Un État de trente villes fait une capitale deux à trois fois plus grande que ses voisines ; elle retombe quand l'État se défait. Cette règle ne vaut que là où la terre décide (§35.9).
  *Fait par V5-17* : la part s'ajoute à ce que la ville **nourrit**, pas au seul plafond de croissance ; une capitale qui grandirait sans récoltes connaîtrait la famine chaque année.
- **Où une ville peut naître.** À un emplacement dont la capacité atteint 300 personnes. Les emplacements sont les nôtres (§35.11, choix B de l'auteur).
- **Le plan des fondations** (`planPopulation`) ne change pas : seule la capacité qu'il lit change de source. Une exception, mesurée par V5-17 : quelles villes existent à l'an zéro se juge sur les terres de **ce** monde, mises à l'échelle d'une ville médiane de 9 000 personnes. Sans cela, une carte aux pays étroits commence presque vide, et reste sous 0,3 de remplissage après trois siècles. Le classement du §17.2 (« la terre explique le passé, la carte tient le présent ») ne tourne pas là où la terre décide : il n'y a plus de tailles de carte à distribuer.

Mesuré sur Anteau, par emplacement : capacité de 57 à 15 900, médiane 4 600 (4 800 aujourd'hui), un emplacement sur dix sous 2 100, un sur dix au-dessus de 9 300.

**Les campagnes** (contrée, V5-11). Le partage provisoire des ruraux est remplacé : les ruraux d'une cellule sont `accueil × aire × poids` de cette cellule dans le terroir de la ville, multipliés par le remplissage de la ville (sa population sur sa capacité). Une ville pleine a un pays plein ; une ville à moitié vide, un pays à moitié en friche. Le total reste de cinq ruraux pour une personne en ville.

### 35.5 Ce que le monde abstrait reçoit

Écrit une fois, à la création du monde, depuis la carte **tirée** (jamais la carte retouchée : c'est la règle de V5-14) :

- par ville et par emplacement libre, `land` : `relief`, `eauVoisine`, `marais` (des faits de la terre) et `terroir` (un nombre de personnes) ;
- par lien possible : `effortKm`, en plus de `distanceKm` (la longueur du tracé) et de `terrain`. *Fait par V5-18* : `cols` et `gues` ne sont pas gardés, rien dans la simulation ne les lit ; ils se relisent du tracé quand un voyage part ;
- un drapeau du monde, `terreLibre`, à côté de `presentLibre` : la terre décide des tailles, les routes naissent. Écrit à la création d'un monde généré, jamais changé, jamais lu dans un fichier.

Ce ne sont pas des valeurs dérivées gardées au sens de la règle 16 : ce sont des **faits de la carte résumés à l'import**, comme `distanceKm`, `terrain` et `climate`. Les garder a un second mérite : régler plus tard la formule de l'accueil ne change pas l'histoire d'un monde déjà créé. Tout le reste (capacité, plafond, fertilité, tracé d'un lien) se recalcule.

### 35.6 L'effort, et les liens possibles

**L'effort** d'un pas entre deux cellules voisines de terre, en kilomètres d'effort :

`distance × (allure du terrain × hors-piste, en moyenne des deux cellules) + |écart d'altitude| ÷ 120 + 4 si l'on entre dans une cellule de rivière`

- L'allure vient des terrains de voyage du SRD (`voyage/terrain.ts`), déjà dans le moteur : 0,75 là où l'on peut aller vite (prairie), 1 au rythme normal, 1,5 là où l'on ne va que lentement (montagne, marais).
- Le hors-piste, choix maison : prairie et côte 1 ; colline 1,2 ; désert 1,3 ; forêt 1,5 ; arctique et montagne 1,6 ; marais 1,8.
- 120 m de dénivelé coûtent un kilomètre : c'est la règle des randonneurs (une heure pour 600 m).
- La mer et les lacs ne se traversent pas à pied. Les liens de mer restent ce qu'ils sont : un trajet entre deux ports, sans genre.

**Les liens possibles.** Deux emplacements sont voisins quand leurs pays (§35.4) se touchent. Leur lien possible est le chemin le moins coûteux qui passe d'un pays à l'autre : il sort de la même propagation, sans calcul de plus. Aucune bibliothèque nouvelle.

Mesuré sur Anteau (908 emplacements) : **2 295 liens possibles**, calculés en 20 ms ; 5 voisins par emplacement en médiane, 13 au plus ; 28 emplacements n'ont qu'un voisin et 2 n'en ont aucun (des îlots) ; un effort médian de 96 km, 184 km pour le dixième le plus long ; un effort 1,36 fois la ligne droite en moyenne. 666 des 733 liens de terre d'Azgaar s'y retrouvent. 39 liens passent un col, par 32 cols différents dont 6 servent à plusieurs liens ; 175 passages de rivière.

Un lien de plus de 400 km d'effort n'est pas gardé (32 sur Anteau) : personne n'y passe.

**Le tracé** d'un lien ne se garde pas : on le recalcule à la demande (voyage, contrée, dessin) par la même recherche, bornée aux deux pays, depuis la géométrie. Même entrée, même tracé.

### 35.7 Les routes naissent, vivent et meurent

C'est une **extension de la couche `routes`** (§13.2), pas une couche nouvelle : la liste des couches ne change pas. Là où le drapeau `terreLibre` est posé :

- **À l'an zéro, aucun chemin.** Tous les liens possibles sont effacés. Ils restent le voisinage des villes : migrations, colons et guerres passent par eux comme aujourd'hui.
- **Le chemin des colons.** Une ville fondée trace un sentier vers la ville d'où ses colons sont venus, l'année même, cause : la fondation.
- **Le chemin qu'on essaie.** Un lien effacé dont les deux bouts sont habités est regardé une année sur dix (chacun la sienne, comme les chemins désertés aujourd'hui) : on calcule le trafic qu'il aurait, compté pour moitié puisqu'il n'y a pas de chemin. Au-dessus de 50 (le seuil qui retrace déjà un chemin effacé), il devient un sentier, avec la cause que la couche sait déjà dire (la paix, la ville qui grandit, la foire). *Réglé par V5-18, voir « Ce qui a été réglé » plus bas* : ce seuil de 50 ne vaut que pour relier deux morceaux du réseau encore séparés.
- **Du sentier à la route, et retour** : la règle du §13.2, inchangée (1 500, 150, 20, vingt ans de repos). Les seuils propres à la carte (`SEUIL_ROUTE_DE_LA_CARTE`, l'usage tenu, le rattrapage des cinquante dernières années) ne servent plus.
- **Le commerce compte l'effort.** `volumeDuLien` lit `effortKm` à la place de la distance ; seuls les liens tracés portent du commerce. Une route allège l'effort : c'est le facteur 1,15 qui existe.
- **L'entretien.** Là où les finances vivent (V4-340), un État qui n'a pas payé son poste « routes » dix ans de suite laisse aller les siennes : elles perdent le facteur 1,15 et redeviennent des sentiers sous 600 d'usage au lieu de 150 ; la cause écrite est le poste coupé. Un État qui le paie fait une route dès 1 200. Au réglage « simple », rien de cela : la règle du §13.2 seule.
- **Les liens de mer** ne changent pas.

**Les points de passage deviennent des lieux.** Ils ne sont pas un état de la simulation : ils se lisent du tracé et du genre du lien.

| Passage | Ce que c'est | Ce qu'il devient |
|---|---|---|
| Le col | le point le plus haut d'un tracé, à 1 200 m au moins (le seuil de V5-15) et à 300 m au-dessus de ses deux bouts | un lieu ; fermé par la neige comme aujourd'hui |
| Le gué | là où un sentier entre dans une cellule de rivière | un lieu ; fermé par la crue comme aujourd'hui |
| Le pont | le même endroit, quand le lien est une route (la règle de la contrée : « une route a son pont ») | un lieu ; la crue ne le ferme pas |

- **Une identité partagée** : `passage:col:<cellule>` ou `passage:eau:<cellule>`. Deux liens qui passent le même col passent le même lieu (ADR 0222, point 4).
- **Qui le tient** : l'État de la ville la plus proche par l'effort. Il y met un **péage** là où il taxe la route (§28), et un **fort** quand les deux bouts du lien sont à deux États et qu'il paie sa garde. Une bande qui tient un lien tient son passage.
- **À la découverte** : un lieu du wiki, tiré à graine fixe de son identité, comme les relais du §13.2. Dans la contrée, c'est l'ouvrage que le bâtisseur des voies pose déjà.

**Le dessin et le voyage.**
- La carte du monde dessine chaque lien tracé selon son genre **simulé** (sentier, route ; un lien effacé ne se dessine pas), pour tous les mondes. Pour une carte importée, le trait reste celui de la carte ; seul son genre suit l'histoire. Pour un monde où les routes naissent, le trait est le tracé du §35.6, et les routes dessinées par Azgaar ne sont plus gardées dans la géométrie.
- Aucun écran nouveau, aucune esquisse : les deux traits existent.
- Le voyage suit les liens tracés, comme aujourd'hui ; un lien effacé ne se propose pas.

**Ce qui a été réglé par V5-18** (2 janvier 2027). Avec les seuils ci-dessus, sur dix cartes, 99 % des liens possibles devenaient des chemins et, dans un monde riche, 70 % des routes : plus rien ne se lisait sur la carte. Un seuil plus haut pour tous isolait des villes. Trois règles ont remplacé les seuils fixes, pour les seuls mondes où les routes naissent :

- **Une route sort de l'ordinaire de son pays.** Son seuil est deux fois le passage moyen des chemins tracés, et jamais moins de 1 500. Les autres en sont des parts : quatre cinquièmes quand l'État paie ses routes, trois cinquièmes pour tenir une route qu'il délaisse, un tiers sous lequel elle redevient un sentier.
- **Relier compte plus que raccourcir.** Entre deux morceaux du réseau encore séparés, un chemin se trace dès 50 ; entre deux villes d'un même État, même sans commerce : un État va voir ses villes. Entre deux villes que d'autres chemins relient déjà, il faut deux cinquièmes d'une route, c'est-à-dire que le raccourci vaille le détour évité.
- **L'herbe repousse là où l'on peut s'en passer.** Un sentier sous 150, tracé depuis cinquante ans, s'efface si un autre chemin mène d'un bout à l'autre ; sinon il reste. Sous 20, il s'efface aussi quand un de ses bouts est en ruine.

**Dans le monde abstrait**, `links` porte les chemins tracés et les liens de mer ; `possibleLinks`, ce que le relief permet encore. Tout ce qui lit `links` (le voyage, le marché, les nouvelles) ne voit donc que de vrais chemins ; la simulation et les voisinages lisent les deux (`worldgen/liens.ts`). Un monde créé entre V5-68 et V5-18, dont les liens n'ont pas d'effort, garde l'ancien calcul.

**Sur la route**, un passage se dit quand on le franchit, naît en page du wiki à ce moment, et se montre sur la contrée de qui le connaît. Le péage est celui d'une porte de ville, une fois par pays et par tour ; les péages communs (V4-279) en dispensent ; sans argent, on passe quand même. Le fort se dit dans la phrase du passage : il n'a pas encore de garnison à qui parler.

### 35.8 Les fourchettes du banc, et le monde raté

Les cibles des §12.8, §13.9 et §34.5 tiennent toujours. S'y ajoutent, pour un monde où la terre décide, sur les dix cartes du générateur et les dix graines d'Anteau du §34.5 (bornes **proposées**, à régler par V5-17 et V5-18) :

| Mesure | Borne proposée |
|---|---|
| La population des villes au présent, sur la somme de leurs capacités | 0,35 à 0,9 |
| La plus grande ville, sur la ville médiane | 4 à 25 fois |
| Le lien entre l'accueil du terroir et la taille de la ville, à mi-histoire | 0,5 au moins (0,7 aujourd'hui avec le classement du §17.2) |
| Les villes vivantes de 1 000 personnes ou plus sans aucun lien tracé | aucune |
| Dans un État de trois villes ou plus sur une même terre, les villes reliées entre elles par des liens tracés | 9 sur 10 au moins ; toutes, sur dix graines, pour le critère de V5-18 |
| Les liens tracés, sur les liens possibles entre deux villes vivantes | 35 à 75 % |
| Les routes, sur les liens de terre tracés | 5 à 25 % |
| Les changements de genre par siècle, pour cent liens tracés | 2 à 8 (la cible du §13.9) |

**Réglé par V5-17** (1er janvier 2027), sur les emplacements d'Azgaar que V5-68 remplacera ; dix cartes du générateur et cinq graines d'Anteau, 300 et 1 000 ans :

| Mesure | Borne retenue | 300 ans | 1 000 ans |
|---|---|---|---|
| Population sur capacités (`present_remplissage`, remplace la population de la carte) | 0,35 à 0,9 | 0,51 à 0,65 | 0,27 à 0,67 ; trois mondes sur quinze juste sous la borne |
| La plus grande ville sur la médiane (`present_plus_grande_ville`) | 4 à 25, puis 3 à 25 (V5-68) | 5,6 à 10,2 | 4,4 à 24,4 ; une graine d'Anteau à 41 |
| Accueil et taille, corrélation à mi-histoire (`terre_et_taille`, au banc seulement) | 0,5 au moins | 0,59 à 0,95 | 0,33 à 0,94 ; 0,55 en moyenne sur Anteau |

Les mondes hors bornes sont rejoués par le garde-fou. À 1 000 ans, les terres usées et les guerres vident les villes, avec ou sans cette règle : sur Anteau, 0,18 à 0,34 de la même mesure avec les tailles de la carte, 0,35 à 0,38 avec la terre. Une carte aux pays trop étroits (un kilomètre par unité : 282 personnes de capacité médiane) garde trop peu de villes qui changent de maître, et finit avec le présent de la carte ; les emplacements de V5-68 lèvent ce cas (médiane 2 905).

**Réglé par V5-18** (2 janvier 2027), sur les dix cartes du générateur, réglages « vivant » :

| Mesure | Borne retenue | 300 ans | 1 000 ans |
|---|---|---|---|
| Villes de 1 000 personnes ou plus sans chemin (`present_sans_chemin`, invariant) | aucune | aucune | aucune |
| Villes d'un État reliées sur une même terre (`present_etats_relies`, invariant) | 90 % au moins | 99,1 à 100 % | 99,3 à 100 % |
| Chemins tracés sur les possibles (`chemins_traces`, au banc) | 35 à 85 % | 51 à 69 % | 56 à 76 % |
| Routes parmi les chemins (`chemins_devenus_routes`, au banc) | 5 à 35 % | 7 à 14 % | 6 à 17 % |
| Changements par siècle, pour cent chemins (`chemins_qui_changent`, au banc) | 1 à 15, sur mille ans ou plus | 7 à 32 : le réseau se bâtit encore | 2 à 10 |

Les quelques villes qui restent à part (moins d'une sur cent ; les sept cas regardés un par un) n'ont vers leur État que la mer ou des terres vides, ou viennent d'être refondées : leur sentier se trace dans les dix ans.

**Le garde-fou du §34.5 s'étend** : les lignes « aucune ville sans lien », « villes d'un État reliées » et « la plus grande ville sur la médiane » rejoignent ses invariants. Un monde qui en sort est rejoué avec la graine suivante, trois fois au plus, puis livré avec l'ancienne règle (les tailles et les routes de la carte), et l'écran le dit.

**Le budget.**
- À la création : les champs, les pays et les liens possibles, 20 ms mesurés sur Anteau (machine de Claude) ; à comparer aux 4 à 6 s de l'histoire.
- Le pas annuel : autant de villes qu'aujourd'hui ; la couche `routes` ne parcourt que les liens tracés, et un lien effacé sur dix. Cible : la couche sous 60 ms sur Anteau à 2 000 ans (40 aujourd'hui, §13.9), l'économie à un quart de plus au pire. Un dépassement arrête V5-18, qui demande.
- Le poids : par emplacement, une trentaine d'octets ; les liens passent de 960 à 2 300 environ, soit une centaine de kilo-octets de plus dans le monde abstrait, écrits une fois. V5-18 ne garde qu'un lien de terre par paire (pas de `travelLinks` à part) et mesure ; au-delà de 150 ko de plus, il s'arrête et demande (`docs/QUOTAS.md`).
- Un an de jeu reste sous 5 ms.

### 35.9 Les cartes dessinées, les parties commencées, le réglage

- **Rien ne change pour un monde existant.** Sans `terreLibre` ni `land`, le calcul est celui d'aujourd'hui, à l'octet près.
- **Une carte importée** (dessinée par l'auteur) garde ses villes, leurs tailles au présent, ses liens et ses routes au présent, avec la convergence (choix H1). Importée après V5-17, elle reçoit `land` : sa fertilité est la nouvelle, qui explique son passé (§17.2) et nourrit sa nature, ses denrées et ses campagnes. Elle gagne aussi les cols, les gués et les ponts comme lieux, lus sur ses propres tracés, et le dessin du genre simulé.
- **Une carte générée** reçoit `terreLibre` quand son présent sort de l'histoire (« Né de l'histoire », §34.6). Pas de réglage de plus à l'écran : avec « Celui de la carte », tout reste comme la carte le dit.
- Une ville **ajoutée par le MJ** (V5-14) n'a pas de terroir : elle n'est pas simulée, comme aujourd'hui.
- Le tableau du §34.2 change d'une ligne quand V5-18 est fait : les routes passent de « ce que la carte garde » à « ce que l'histoire écrit ».

### 35.10 Ce qu'on n'a pas retenu, le code, les sources

- **Pas retenu** : un terroir qui s'étend le long de l'eau (les grandes villes de fleuve), un partage des pays qui suit les villes vivantes, un bourg qui naît au pont, la fonte des neiges qui grossit les rivières, notre propre relief. Aucun n'est nécessaire aux critères de V5-17 et V5-18 ; la question du relief se repose après V5-18, comme prévu.
- **Le code** : V5-17 (la mesure et les tailles), V5-68 (nos emplacements), puis V5-18 (les routes), d'après les lignes directrices écrites dans ces tickets.
- **Les sources** : la méthode du croisement de champs vient de Dwarf Fortress (la méthode, pas le contenu) ; les allures, du SRD 5.2.1 (« Travel Terrain », CC-BY-4.0) ; le dénivelé, de la règle de Naismith. Toutes les constantes sont des choix maison.

### 35.11 Nos emplacements (choix B, 1er janvier 2027)

Dans un monde où la terre décide (`terreLibre`), les villes de la carte générée ne servent plus : ni leur place, ni leur nom, ni leur port. Les emplacements où une ville peut naître se tirent de la terre seule, une fois, à la création du monde.

- **L'attrait d'une cellule** : `accueil × (1 + 0,25 si fleuve + 0,25 si confluent + 0,35 si havre, ou 0,10 pour une autre côte)`. Un confluent est une cellule où passent deux rivières ; un havre, une cellule de côte qui ne touche la mer que par un ou deux côtés (une baie, pas un cap).
- **L'écart** autour d'un emplacement : `45 km × √(12,5 ÷ accueil)`, borné de 45 à 160 km. Une bonne terre porte des villes serrées, une steppe des villes lointaines.
- **Le tirage** : les cellules de terre par attrait décroissant (à égalité, par numéro) ; on prend une cellule si aucun emplacement déjà pris n'est dans son écart. Pas de glacier, ni de cellule sous une personne par km². Aucun hasard : la même carte donne les mêmes emplacements.
- **Ce que porte un emplacement** : sa cellule (son identifiant est `e-<cellule>`), son biome, son climat lu par `climatDe`, `river`, `land` (§35.5), et **un port** s'il est sur un havre.
- **Son nom** : tiré à graine fixe (la graine du monde et la cellule) dans la langue du peuple de sa cellule (§16).
- **Sa région du climat** : la case d'un quadrillage de 300 km où il tombe. Les provinces d'Azgaar, qui suivent ses États, ne servent plus.
- **Les volcans** : chaque volcan de la carte touche les emplacements à la distance d'aujourd'hui.
- **Le départ de l'histoire** reste celui du §34.3, option A : les premiers peuples, États et fois sont ceux que la carte générée plaçait, **lus par cellule**. Un emplacement reçoit le peuple, l'État et la foi de sa cellule ; la capitale d'un État est notre emplacement le plus proche de celle que la carte lui donnait. Cette lecture par cellule ne sert que le temps de V5-68 : le §36 (V5-81) la remplace.
- **Les ressources** d'un emplacement : ce que la carte dit de sa cellule et de ses voisines, sinon le tirage du §17.1, comme aujourd'hui.

Mesuré sur Anteau, avec ces constantes : **877 emplacements** (908 aujourd'hui), dont 215 ports (138 chez Azgaar) et 304 sur un fleuve (185) ; 618 des 681 villes d'Azgaar sont à moins de 45 km d'un des nôtres ; 2 280 liens possibles, 5 voisins en médiane, 4 emplacements sans voisin et 31 avec un seul ; une capacité de 840 à 15 500 par emplacement, médiane 5 500, 5,0 millions au total ; 73 % de l'accueil du monde tombe dans un terroir. Avec un écart de base de 55 km : 625 emplacements, médiane 6 700.

**Fait par V5-68** (2 janvier 2027), ce qui précise ou s'écarte des lignes ci-dessus :
- **Tous nos emplacements sont des `sites`**, aucun n'est un emplacement libre : un `freeSite` n'a qu'un lien, les nôtres en ont cinq. Leur taille « de carte » est celle que leur terre permet, et le plan des fondations de V5-17 s'applique à tous.
- **Les liens** sont déjà les liens possibles du §35.6 (sentiers, avec leur terrain dominant), et leur tracé est gardé dans la géométrie tant que V5-18 ne les fait pas naître : sans cela, les routes d'Azgaar relieraient des villes qui n'existent plus.
- **La mer** : deux ports sont reliés quand leurs eaux se touchent, par la même propagation, sur l'eau et à la distance, jusqu'à 800 km. Les routes de mer de la carte joignaient ses ports à elle. Une terre qui a une côte mais pas de havre a quand même un port : une île n'est jamais coupée du monde.
- **Une région** porte un nom tiré dans la langue de ses gens ; une ville sur douze a sa page dès la création, en plus des capitales (la part des cités chez Azgaar).
- **La part des villes dans une capitale** passe de 6 à 10 % : nos emplacements se ressemblent plus que les bourgs d'Azgaar. La borne basse de « la plus grande ville sur la médiane » passe de 4 à 3.

Sur dix cartes du générateur : de 127 à 1 536 emplacements selon l'échelle (les villes d'Azgaar : 383 à 972), capacité médiane de 2 732 à 7 455, aucun emplacement sans lien, 168 à 534 ms de calcul sur une machine chargée ; le monde abstrait pèse de 848 ko de moins à 585 ko de plus.

| Dix cartes, premier essai | 300 ans | 1 000 ans |
|---|---|---|
| Remplissage | 0,46 à 0,76 | 0,45 à 0,71 |
| La plus grande ville sur la médiane | 3,6 à 8,5 | 3,7 à 11,8 |
| Terre et taille, à mi-histoire | 0,76 à 0,82 | 0,35 à 0,84 (moyenne 0,57) |
| Mondes dans toutes les bornes | 8 sur 10 | 8 sur 10 |

**Ce que V5-81 reprend.** La création complète, avec les guerres de la carte, allonge une histoire de 300 ans jusqu'à 349 ou 477 ans ; les villes du départ y sont alors trop peu nombreuses (remplissage 0,24 à 0,33), et deux cartes sur dix retombent sur les villes de la carte après trois essais. Trois créations sur vingt retombent de même à 1 000 ans (trop de villes qui changent de maître, ou un seul État). Sans guerre datée et avec le peuplement du §36.4, cette cause disparaît.

**Ce que cela déplace.** Les pages des villes et la géométrie dessinée lisent ces emplacements ; le banc du §34.5 et celui du §35.8 se rejouent sur les dix cartes du générateur (V5-68 le fait) ; les cartes générées avant gardent leurs villes. Une carte importée n'est pas concernée.

## 36. Partir de rien : les peuples naissent de la terre (V5-81, 1er janvier 2027)

Choix de l'auteur du 1er janvier 2027, après le B du §35.2 : dans un monde généré, l'histoire ne part plus des peuples, des États et des fois que la carte générée avait placés. C'est l'option B du §34.3, que l'auteur avait laissée pour plus tard. **Elle change les histoires des mondes générés.** Décision : ADR 0233. Code : V5-81, après V5-68.

Les chiffres « mesurés » viennent d'un prototype jetable sur Anteau (`carte-routes-et-accueil/prototype-berceaux.mjs`, fichiers du projet, hors dépôt). Les constantes sont des **choix maison**.

### 36.1 Ce que la carte donne encore, et ce qu'on n'y lit plus

| On lit toujours, dans la carte générée | On n'y lit plus rien |
|---|---|
| les cellules : hauteur, biome, température, pluie | les villes, leurs noms, leurs ports, leurs routes |
| les mers, les lacs, les rivières, les volcans | les États, leurs capitales, leurs provinces, leurs guerres datées |
| les gisements, quand la carte en a | les peuples et leurs terres |
| les **bases de noms** (des listes de sonorités : de la langue, pas une société) | les religions, leurs centres, leurs dieux |
| | les marchés, les armées, la population |

### 36.2 Les berceaux

- **Combien de peuples** : un pour soixante emplacements, de 4 à 16. Sur Anteau : 15 (la carte en dessinait 14).
- **Où** : le premier berceau est l'emplacement le plus attrayant (§35.11). Chacun des suivants est l'emplacement qui rend le plus grand `attrait × distance au berceau le plus proche` (la distance comptée jusqu'à 1 500 km). Les peuples naissent donc sur de bonnes terres, loin les uns des autres. Aucun hasard.
- **La terre d'un peuple** : une seule propagation par l'effort (§35.6) depuis tous les berceaux ; chaque cellule va au berceau qu'on rejoint au moindre effort. La mer se traverse, quatre fois plus cher que la ligne droite. Une chaîne de montagnes sépare donc deux peuples, un détroit à peine. Sur Anteau : de 40 à 108 emplacements par peuple.

### 36.3 Ce qu'est un peuple au départ

- **Sa langue de noms** : une base de noms tirée à graine fixe, sans remise tant qu'il en reste ; son nom en sort, comme aujourd'hui (§16).
- **Sa parenté** : un peuple descend du berceau antérieur le plus proche, s'il est à moins de 1 500 km d'effort ; sinon il est une souche. Les familles de langues du §16 en viennent.
- **Son espèce** : le choix de l'écran « Nouvelle partie » ne change pas (une espèce par peuple, proposée d'après sa langue ou tirée selon la présence voulue, §22.2). La liste montrée est celle de nos peuples.
- **Ses mœurs** : les penchants du milieu (V4-272), lus sur les cinq emplacements les plus proches de son berceau.
- **Sa foi** : une foi populaire par peuple, née à son berceau, nommée dans sa langue ; sa forme et ses dieux se tirent par la règle du §25.7, qui sert déjà quand la carte n'en dit rien. Les fois organisées, les cultes et les hérésies ne sont plus donnés : ils naissent des courants (§25).

### 36.4 Avant la chronique : le peuplement

L'histoire simulée dure de 300 à 2 000 ans : partir d'une seule ville par peuple laisserait un monde vide. Avant l'an zéro de la chronique, les peuples se sont donc étendus, sans événement écrit :

- **Un emplacement est habité au départ** si l'effort depuis le berceau de son peuple ne dépasse pas 400 km. Sur Anteau, la moitié des emplacements sont à moins de 331 km : près de six sur dix sont habités au départ, neuf sur dix sont à moins de 600 km.
- **Sa population de départ** : sa capacité (§35.4) × `0,2 + 0,6 × (1 − effort ÷ 400)`. Le berceau est plein aux quatre cinquièmes, la marche du peuplement au cinquième.
- **Le reste du monde est vide** : la règle des fondations qui existe (§5.4) le peuple pendant la chronique, par des colons venus des villes voisines, avec leur date et leur cause.
- Le berceau a pour date de fondation « avant la mémoire » : c'est le premier fait de la frise de son peuple, sans année.

### 36.5 Les États, les fois, les routes

- **Aucun État à l'an zéro.** Les premiers naissent par la règle qui fait déjà les États du passé : une ville libre de plus de 2 000 personnes, loin de toute capitale, devient une cité et prend ses voisines. La carte n'en nomme plus aucun : tous portent le nom que l'histoire leur donne.
- **Aucune guerre datée**, aucune province : les régions du climat sont celles du §35.11.
- **Les routes** : comme au §35.7, aucune à l'an zéro. Avec V5-18, un emplacement habité au départ a son sentier vers le voisin par lequel son peuple est venu.

### 36.6 Le banc, le garde-fou, le poids

- Deux invariants du §34.5 perdent leur sens, puisqu'ils comparaient à la carte : « la population sur celle de la carte » (remplacée par la première ligne du §35.8) et « la moitié au moins des États de la carte » (remplacée par : deux États au moins, un pour cinq villes vivantes au plus).
- S'ajoutent, bornes **proposées** : à la fin, de 50 à 95 % des emplacements ont été habités un jour ; aucun peuple ne tient plus de la moitié des villes vivantes ; trois peuples au moins ont encore une ville.
- **Le garde-fou** : graine suivante, trois essais, puis le monde est livré avec la société de la carte générée (l'ancien départ), et l'écran le dit.
- **Le poids** : une propagation de plus à la création (20 ms sur Anteau) ; le monde abstrait perd ses États et ses religions de carte. Rien au pas annuel.
- **Ce qui choisit** : un peuple qui porte son berceau (`cradleSiteId`) dans le monde abstrait. Sans ce champ, le départ est celui d'aujourd'hui, à l'octet près. Une carte importée par l'auteur ne le reçoit jamais.

**Fait par V5-81** (2 janvier 2027), ce qui précise les lignes ci-dessus :
- **L'effort depuis le berceau** est écrit sur chaque emplacement (`cradleEffortKm`) : la simulation n'a pas la carte, et le peuplement comme les mœurs de départ le lisent.
- **Les terres sauvages** : les 8 % d'emplacements aux terres les plus maigres ne portent jamais de ville. Sans cela, tout était habité dès 300 ans, et le monde n'avait plus d'endroit vide.
- **Les dates d'ouverture** des autres suivent `début + u² × durée` : le front avance pendant toute la chronique, sans date limite. Une fondation a donc toujours une ville mère.
- **Les premiers États** naissent l'année où la chronique commence, par la règle des États du passé : la ligne « aucun État à l'an zéro » vaut pour le monde abstrait, qui n'en nomme aucun.
- **Le repli** : la carte reprend sa société, ses guerres et la durée qu'elles demandent ; ses peuples reçoivent les espèces choisies pour les nôtres, du plus étendu au moins étendu.
- **La parenté** à 1 500 km d'effort laisse de une à onze souches par carte (quatre sur Anteau).

| Dix cartes, premier essai | 300 ans | 1 000 ans |
|---|---|---|
| Peuples | 4 à 16 | 4 à 16 |
| Emplacements habités au départ | 19 à 75 % | 19 à 75 % |
| Remplissage | 0,55 à 0,69 | 0,53 à 0,69 |
| La plus grande ville sur la médiane | 6,1 à 12,9 | 5,5 à 9,2 |
| États au présent | 9 à 114 | 13 à 280 |
| Part du plus grand État | 0,10 à 0,48 | 0,06 à 0,77 |
| Villes passées d'un maître à un autre en deux siècles | 0,21 à 0,72 | 0,32 à 0,86 |
| Part du peuple le plus répandu | 0,11 à 0,31 | 0,11 à 0,31 |
| Habités un jour | 0,92 | 0,92 |
| Mondes dans toutes les bornes | 10 sur 10 | 8 sur 10 |

À la création complète (300 et 1 000 ans, réglages simples et vifs, quarante mondes), **les quarante sortent de l'histoire**, trente-huit au premier essai, deux au deuxième. Avant V5-81, sept retombaient sur la carte. Les berceaux, les langues et les terres ajoutent environ 0,2 s à la création.

### 36.7 Ce qu'on n'a pas retenu

Des peuples sans ville au départ qui se fixent peu à peu, des espèces choisies par le milieu, une préhistoire simulée année par année, une durée du peuplement réglable à l'écran. Rien de cela n'est nécessaire à un monde qui tient ; chacun peut devenir un ticket si le jeu le demande.
