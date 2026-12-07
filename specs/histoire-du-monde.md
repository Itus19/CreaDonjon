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
| **Ville** (un `WorldSite`, plus les ruines et les villes disparues) | population, peuples présents (parts), réserves de nourriture, richesse, maître (État ou libre), fondée / ruinée (années), fleuve, côte, port, murailles |
| **État** | capitale, villes, trésor, stabilité (0 à 1), armée, maison régnante (couche 2), relations avec chaque autre État (de −1, ennemi, à 1, allié), rancunes (villes perdues, défaites), naissance / mort |
| **Peuple** (culture) | foyer d'origine, expansion, parts dans chaque ville |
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
| Épidémie | ville dense, reliée par des routes fréquentées | 10 à 40 % de morts ; **voyage par les routes** et les ports, d'année en année, et s'éteint |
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
- **Le commerce** suit les routes : chaque lien porte un volume d'échange qui croît avec la taille des deux villes et décroît avec la distance (modèle gravitaire). La guerre et l'embargo le coupent ; la paix et l'alliance le rouvrent. Un port relie par la mer.
- **Le trésor d'un État** vient de l'impôt sur ses villes ; il paie l'armée et absorbe les crises. Un trésor vide fait tomber la stabilité.
- **Âges d'or et crises** : quand la richesse d'un État dépasse nettement sa moyenne du siècle (ou s'effondre), le tamis le raconte.
- La richesse du présent alimente le bloc `settlement` (`wealth`) et les prix des marchés (`specs/vie-du-monde.md`).

### 5.6 La politique et la guerre

- **La stabilité** d'un État monte avec la paix, la prospérité, une succession sans heurt, l'unité de peuple ; elle baisse avec la famine, la défaite, l'épidémie, le trésor vide, les villes d'un autre peuple, l'éloignement de la capitale.
- **La guerre éclate** entre États voisins quand elle paraît rentable ou nécessaire : rapport de force favorable, rancune (ville perdue, défaite récente), disette chez l'un et grenier chez l'autre, relations hostiles, expansionnisme de l'État (lu dans la carte). Une alliance entraîne l'allié.
- **La guerre se joue année par année** : chaque camp lève une armée selon sa population et son trésor ; les pertes, la lassitude et le pillage des villes frontalières s'accumulent ; un siège peut prendre une ville. La paix se signe quand un camp s'épuise.
- **La paix a des effets** : villes cédées (frontières qui bougent), tribut, vassalité, rancune durable chez le perdant. La défaite rend l'usurpation plus probable (couche 3 existante).
- **Les révoltes et sécessions** : une région lointaine, d'un autre peuple, dans un État instable, peut se soulever. Une révolte réussie fonde un nouvel État (nom tiré du peuple de la région).
- **L'effondrement** : un État qui perd sa capitale sans relève, ou dont la stabilité reste au plus bas, se fragmente ou disparaît ; ses villes passent à ses voisins ou deviennent libres. Un **royaume disparu** garde son nom, ses dates, sa dernière maison, ses villes et sa plus grande étendue.
- **Les relations** entre États évoluent : guerres, alliances, mariages de maisons (couche 2), commerce. Celles du présent rejoignent la diplomatie de la carte (§6).

### 5.7 Les figures et les maisons (couches 2 et 3, existantes)

`lineages.ts` reste la source des maisons, des souverains, des usurpations et des exils. Il lit désormais les vrais vainqueurs et vaincus des guerres (§5.6) au lieu de les tirer après coup, et les nouveaux États (sécessions) fondent leur maison.

Au-delà des souverains (option c, V3.2-200), le moteur fait naître des **figures** quand un événement en appelle une : le général qui gagne ou perd une bataille décisive, le chef d'une révolte, le fondateur d'une ville ou d'un État, le héros ou le saint d'une catastrophe, le meneur d'une migration. Une figure a un nom (tiré de son peuple), une maison quand elle en a une, ses dates, les événements où elle paraît ; on ne simule jamais sa vie au jour le jour (méthode de Dwarf Fortress : des figures historiques, pas des individus simulés). Le tamis garde les plus marquantes.

### 5.8 Plus tard : religions, légendes, artefacts (couche 4)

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
  - Pas de contradiction : quand l'année suivante passe pour le monde, elle part de ce que le rattrapage a déjà écrit pour cette ville, sans le retirer ; la date de dernière simulation de chaque ville est gardée dans `generated_world`.
  - Ce qui a changé depuis la dernière visite passe au récit de l'arrivée (« la ville a doublé depuis ton dernier passage », « on enterre encore les morts de la fièvre »), dans la limite de ce que le personnage peut voir ou entendre.
- Ce qui a été simulé après le présent est public quand le personnage peut l'avoir appris (une guerre, un avènement), réservé au MJ sinon.


## 9. Où il tourne, et combien il coûte

- **Dans le navigateur, dans un Web Worker**, au moment de l'import d'une carte ou de la création d'une partie, avec une barre d'avancement ; puis une action serveur validée par Zod écrit le résultat en une fois (ADR 0109, G3). Jamais dans une route : une fonction gratuite est coupée trop tôt.
- **Budget** : moins de 3 secondes pour 2 000 ans sur Anteau, sur un portable ordinaire. Mesure du pas annuel de V3.2-186 (fondations, règnes, guerres) : 18 ms pour 300 ans, 36 ms pour 2 000 ans (1 772 événements dans le journal, avant plafond). Le pas annuel en cours de partie (un an) doit tenir dans une route : quelques millisecondes.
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

`climat → catastrophes → recoltes → population → economie → politique → regnes`, puis la convergence (§6) qui corrige en fin d'année. Les catastrophes passent **avant** les récoltes (et non après, comme le laissait croire l'ordre des §5.2 et §5.3) : une nuée de sauterelles ou une crue doit pouvoir abîmer la récolte de l'année. Chaque couche lit ce que les précédentes ont écrit la même année, et ce que les suivantes ont écrit l'année d'avant. Aucune couche n'appelle une autre couche : elles ne se parlent que par l'état.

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

Les constantes se règlent à l'aperçu (`npm run apercu:histoire`), sur Anteau **et** sur le monde d'essai, jusqu'à tenir ces fourchettes sur dix graines. Chaque ticket ajoute ses colonnes à l'aperçu et un test large sur graines fixes.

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

### 12.9 Le budget

Sur Anteau, 2 000 ans, portable ordinaire : chaque couche de V3.2-187 à 190 sous **150 ms**, la politique (191) et la convergence (192) sous **400 ms** ensemble, le tout sous **1,5 s** (la limite de la §9 reste 3 s). L'aperçu affiche le temps par couche. Un an de jeu (V3.2-196) : moins de 5 ms.

### 12.10 Le plafond, en attendant le tamis

Tant que le tamis de V3.2-193 n'existe pas, le plafond de `simulateHistory` garde par importance : un genre nouveau et fréquent en chasse d'autres. Sur Anteau à 300 ans, le brouillon de V3.2-187 ne laissait que 9 fondations sur 681 dans la chronique. Règle provisoire : **chaque famille** (climat et récoltes ; catastrophes ; population ; économie ; politique et guerres ; fondations ; règnes) a droit à une part égale du plafond, remplie par importance ; les places qu'une famille n'utilise pas vont aux autres. V3.2-193 remplace cette règle par la couverture par siècle.

*Fait (V3.2-193)* : le tamis (`sim/tamis.ts`) remplace ce plafond. Il garde la règle des parts égales à l'intérieur de chaque siècle, puis plafonne chaque famille à 30 % de la frise.
