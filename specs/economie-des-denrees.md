# L'économie des denrées

**Statut :** note de conception, rédigée par Fable le 9 décembre 2026 (V4-82), à la demande de l'auteur : « une denrée peut être rare à un endroit et commune à un autre », « des États qui règlent le prix de certains ou de tous les objets ». Décision : ADR 0150 (proposée). Tickets : `docs/backlog-v4/09-l-economie-des-denrees/`. Note sœur : `specs/faune-et-flore.md`.

## 1. Ce que la simulation fait déjà, et ce qui manque

| Sujet | Aujourd'hui | Manque |
|---|---|---|
| Richesse des villes | Simulée année par année, d'après la terre et le commerce ; trois rangs au présent (`sim/economie.ts`, V3.2-190) | Rien |
| Commerce entre villes | Un volume par lien, selon la taille des villes et la distance ; coupé par la guerre et l'embargo | Il porte « de la richesse » et de la nourriture, **pas des denrées distinctes** |
| Trésor des États | Impôt, armée, crises ; la dette et la monnaie sont prévues (V4-48) | Aucune politique de prix |
| Prix en jeu | Prix de base des règles et carte des prix par type d'établissement ; la famine renchérit la nourriture, la guerre ce qui « vient d'ailleurs » (`history/present.ts`) | Le même prix du sel sur la côte et en montagne ; la carte ne sait pas d'où vient un produit |
| Ressources de la terre | Une productivité globale par ville, lue dans les biens d'Azgaar quand la carte en a | Quelles ressources, où (prévu en partie par V4-40) |

En bref : la simulation économique existe **par villes et par États**, pas encore **par denrée**, et aucun État ne règle les prix.

## 2. Les principes

1. **Par familles de denrées, pas objet par objet.** Une quinzaine de familles ; chaque objet des règles appartient à une famille. Le prix d'un objet = son prix de base des règles × le facteur de sa famille dans ce lieu.
2. **L'abondance se recalcule** (règle 16) d'après ce que la ville produit, ce dont elle a besoin et ce que ses routes lui apportent. Rien n'est stocké, sauf les faits de l'histoire (une guerre, un édit).
3. **Aucune carte fixe.** La production part du biome, du relief, de la côte et des fleuves ; les biens d'Azgaar l'affinent quand la carte en porte, sans jamais être requis.
4. **Les prix de base restent ceux des règles** (règle 8, règle 18) : le moteur ne change que le facteur, borné.
5. **Une politique d'État est une réponse, pas un dé** (V4-36) : elle a une cause au journal, et des effets qu'on voit en jeu.
6. **L'IA ne fixe aucun prix** : le moteur lui donne le prix et, au besoin, sa raison en une phrase.

## 3. Les familles de denrées

Liste fermée, à faire relire (V4-83) : `grain`, `meat` (viande et gibier), `fish`, `produce` (fruits, légumes), `salt`, `spices` (épices, herbes), `drink` (vin, bière), `timber`, `stone`, `iron` (métaux communs), `precious` (métaux précieux, gemmes), `cloth` (laine, lin, cuir, fourrures), `craft` (outils, armes, armures), `luxury`, `livestock` (montures, bêtes), `remedies` (potions, remèdes), `drugs` (drogues, §3.3 ; ajoutée le 21 décembre, V4-213).

Les familles sauvages (`meat`, `fish`, `produce`, `spices`, `timber`, `remedies`) lisent les réserves de la nature (`specs/faune-et-flore.md` §4) : un gibier rare renchérit la viande.

### 3.1 Les denrées nommées

Une famille suffit pour presque tout. Quelques denrées ont leur propre ligne, quand l'auteur le décide : le sel, une épice rare, un vin réputé, une teinture, une fourrure. Une denrée nommée a sa famille, ses lieux de production (biome, relief, ou une ville précise tirée à graine fixe dans le monde) et son propre niveau d'abondance ; elle suit sinon les mêmes calculs. Liste courte, une dizaine au plus pour commencer (V4-83).

Les plantes cultivées du catalogue de la nature (`specs/faune-et-flore.md` §3.6) disent ce que produit la famille `grain`, `produce` ou `drink` d'une ville : du riz ici, du blé là.

### 3.2 Les denrées altérées

Une ville dont les champs, la forêt ou la mine touchent une terre à forte empreinte magique (`specs/faune-et-flore.md` §3.8) produit une **denrée nommée altérée** : un vin, un grain, un fer, un bois à part. Tirée à graine fixe par monde, une par ville au plus, peu de villes par monde. Elle suit les calculs d'une denrée nommée ; sa propriété vient de la même table que les plantes altérées, avec les chiffres des règles. Dans l'histoire, elle enrichit la ville et attire les convoitises : une cause de guerres, de monopoles (§6) et de contrebande.

**Telles qu'elles sont codées (V4-103).** Règles de construction, à relire par la rédaction.

- **Où** : les villes des sources naturelles d'empreinte **forte** seulement, là depuis toujours, pour que l'histoire et le présent lisent la même liste. Quatre sur cinq en ont une, si elles produisent déjà la famille (3 sur 4 ou plus). Zéro à cinq villes par monde.
- **Quoi** : un catalogue fermé (`src/core/economie/denreesAlterees.ts`), six natures : vin, blé, herbes, bois, fer, laine. Pour le vin et le blé, la teinte de la terre choisit la propriété ; les matières gardent leur usage en mieux. Une nature que le monde n'a pas encore passe avant.
- **L'abondance** : 1 chez elle, moins ce que la route en use : abondante sur place, ordinaire à cinq jours, rare à dix, introuvable plus loin, où les cours n'en parlent pas.
- **Les prix (maison)** : 200 po le lot de vin ou de blé, soit dix portions ; 25 po la portion à l'auberge ; 50 po le lot de matière, ce qu'il remplace dans un ouvrage.
- **S'en servir** : un lot s'ouvre en dix portions, et une portion a les effets d'un pied altéré de même propriété. Un lot de matière se nomme dans l'ouvrage, comme un pied.
- **Dans l'histoire** : la ville qui en produit est plus productive (+ 0,5), donc plus riche. Un État qui n'en a pas déclare plus volontiers la guerre au voisin qui en tient une (× 1,8) ; si rien ne pèse plus lourd, c'est la cause au journal (`convoitise`, avec la ville).
- **En jeu** : l'auberge de la ville en sert (une semaine sur deux là où elle est ordinaire) ; près d'un tiers des rumeurs de prix, à portée des nouvelles, disent d'où elle vient.
- Le monopole et la contrebande sur ces denrées viennent avec V4-87 et V4-88.

### 3.3 La famille « drogues » (Fable, 21 décembre, V4-213)

Demande de l'auteur du 20 décembre. La liste des substances est `docs/economie/substances.md` ; l'histoire et les prix n'en connaissent qu'une famille, `drugs`.

- **Ce qui en est** : les substances que les sociétés règlent d'ordinaire, c'est-à-dire celles dont la dépendance est moyenne ou sévère, les plantes à visions et les substances magiques. Les **excitants ordinaires** (thé, café, kola, tabac, bière, vin, `substances.md` §5) restent dans `drink` et `luxury` : ils ont un degré de dépendance pour les règles, pas de famille à part. Chaque substance du catalogue porte sa famille, comme tout objet.
- **Tel que codé** (V4-217) : le catalogue est `data/nature/substances.json` (nom, origine, prise, famille ; ni effet, ni prix, ni dépendance). Le chanvre et le haschisch sont de la famille `drugs`, parce que les sociétés les règlent. La table `DROGUES_DU_BIOME` donne la production, et un test la compare à la flore. L'opium est une denrée nommée qui suit le pavot. Deux lots en gros, prix maison à valider en jouant : le pain d'opium (5 livres, 60 po) et le ballot de feuilles à mâcher (10 livres, 20 po).
- **La production** suit les biomes de chaque plante au catalogue de la nature (V4-74) : une ville produit des drogues si une plante de la famille pousse ou se cultive dans sa région. Les préparations (opium, poudre de coca, liqueur verte) demandent en plus un atelier : une ville de plus de 2 000 âmes, ou la fabrication du personnage (V4-89). Les substances magiques ne viennent que des terres à forte empreinte (`specs/faune-et-flore.md` §3.8) et suivent les denrées altérées (§3.2).
- **L'abondance** se calcule comme pour toute famille (§4). Une drogue se transporte bien : elle s'amenuise deux fois moins vite avec la distance que le grain, d'où des **routes de la drogue** longues, lisibles sur la carte du trafic (`specs/histoire-du-monde.md` §13.2).
- **Des denrées nommées** peuvent en être (« la résine de tel pays »), dans la limite de la liste courte du §3.1 : une ou deux par monde, tirées à graine fixe.
- **Le prix de base** : le SRD ne donne aucun prix de drogue. Ce sont des prix maison, en données dans le ruleset personnel, validés par l'auteur (règle 8). Proposition, par dose : excitant ordinaire, 1 à 5 pc ; drogue commune (chanvre, khat, bétel, eaux-de-vie), 1 à 5 pa ; drogue rare ou préparée (opium, laudanum, poudre de coca, plantes à visions), 1 à 5 po ; substance magique, 25 à 100 po. **Tel que codé** (V4-218) : le prix est le `cost` de la fiche de la dose, multiplié par le cours local de l'opium et le marchandage du jour. Le sang de dragon n'a pas de prix affiché : il passe par les connaisseurs (§6.1).
- **Le facteur de prix** est celui de l'abondance (§4), puis celui du statut légal (§6.2).

## 4. L'abondance d'une denrée dans une ville

Cinq niveaux, dits en mots : **pénurie, rare, ordinaire, abondant, surabondant**.

```
abondance = production(biome, relief, côte, fleuve, ressources, réserves de la nature)
          − besoin(population, richesse)
          + apports des routes(volume des liens, abondance chez les voisins)
          ± présent(famine, guerre, siège, embargo, port abîmé, bande sur la route)
```

- La **production** est une table maison, 13 biomes × familles, corrigée par le relief (la pierre et le fer en montagne, le sel sur la côte ou dans un désert) et par les ressources de V4-40.
- Les **apports** réutilisent le volume des liens de `sim/economie.ts` : une denrée coule de la ville où elle abonde vers celle où elle manque, et s'amenuise avec la distance. Une route coupée par la guerre n'apporte plus rien.
- **Une bande qui pille** (V4-289) coûte un cran sur chaque lien qu'elle tient, comme un port abîmé, plus la part que l'histoire lui voit prendre. Dispersée par le personnage, elle ne coûte plus rien aussitôt, sans attendre l'année. **Un embargo** ferme le lien sans guerre.
- **La raison d'un prix cher** (V4-289) se trouve en refaisant le calcul sans la cause : sans bandes, puis sans embargo. Si le prix baisse, le marché nomme la première coupure sur le chemin de la denrée (« la route de … est tenue par la bande de brigands de … », « « … » ne laisse plus rien passer vers « … » »). Ce sont les seuls noms qu'une raison de prix donne : tout le marché les répète.
- Le **prix** : facteur de 0,5 (surabondant) à 3 (pénurie), sans recompter la famine ni la guerre, déjà dans l'abondance (la famine garde un prix plancher sur la nourriture, V4-85), puis multiplié par la monnaie (V4-48) et la politique du lieu (§6). Le réglage de monde `denrees: rules` (V4-417, `specs/debut-de-partie.md` §2) met ce facteur à 1 partout : seule la politique du lieu joue encore.
- **La monnaie** (V4-48) : dans un État qui rogne ses pièces, chaque facteur est encore multiplié par le niveau de ses prix (jusqu'à 2), hors de la fourchette. La revente et les rumeurs comparent en bonne monnaie (`histoire-du-monde.md` §18).

## 5. En jeu

- Le prix d'un même objet change d'une ville à l'autre, et le fil dit pourquoi quand l'écart est net (« le sel vient de loin »).
- **Acheter ici, vendre là-bas** : une personne qui joue peut vivre du commerce. Le prix de vente suit l'abondance du lieu ; les rumeurs disent où une denrée manque ; la charge et la route (ADR 0139) font le reste.
- Une denrée en pénurie disparaît des étals. Elle se trouve au marché noir quand l'État en fixe le prix ou la réquisitionne (§6.3) ; sinon, personne n'en a à vendre.

**Le négoce, tel qu'il est codé (V4-86, ADR 0186).**

- **Vingt lots** (`src/core/economie/negoce.ts`), chacun avec son poids et son prix de base : ceux du SRD quand il en donne un, un prix maison sinon. Ils s'achètent et se vendent à un comptoir : un marché, de 6 h à 20 h, ou une personne présente qui fait commerce, dans une ville de la carte.
- **La revente** : un lot se reprend à 80 % du prix d'ici, un objet ordinaire à 50 % de son prix au cours de sa famille. Chaque vente récente de la même chose dans la même ville baisse la suivante (1, 2 ou 5 % selon la taille de la ville, jusqu'à la moitié) ; le marché oublie une vente par jour.
- **Le marchandage** : Persuasion (Intimidation si la phrase menace), DD 15, un essai par jour et par lieu. Réussite 5 %, réussite de 5 ou plus 10 %, échec de 5 ou plus 10 % dans l'autre sens. Acheter et revendre au même comptoir ne rapporte jamais rien.
- **Les rumeurs** : une ville à 600 km de route au plus, une denrée rare ou en pénurie là-bas, de préférence une denrée qui rapporterait. La nouvelle porte le jour où elle est partie, au pas d'une personne à pied ; si l'année a tourné entre-temps, elle se tait plutôt que de parler d'un monde qui a changé.
- **La charge** : trop chargé, le personnage ne prend pas la route. Les bêtes et les véhicules du sac portent leur part ; une monture ou une charrette demandée dans la phrase compte comme louée.

## 6. Les États règlent les prix

Une liste fermée de politiques, par État et par famille de denrées :

| Politique | Effet sur le prix | Effet de bord |
|---|---|---|
| Prix fixé (plafond) | Le prix officiel ne monte pas | Si la denrée manque : étals vides, rationnement, marché noir plus cher |
| Monopole (sel, fer…) | Un seul vendeur, prix plus haut | Contrebande ; recette pour le trésor |
| Taxe, octroi, péage | Prix plus haut à l'entrée de la ville ou sur la route | Recette pour le trésor ; fraude ; révolte contre l'impôt (V4-48) |
| Interdit (armes, poisons, magie…) | Rien en vente libre | Marché noir, peine si l'on est pris (V4-47) |
| Réquisition (en guerre) | La denrée manque pour tout le monde | Colère, baisse de la stabilité |
| Encadré (permis, quartier réservé, contrôle) | Prix un peu plus haut (le permis se paie) | Recette pour le trésor ; un marché noir faible ; la corruption des contrôleurs |
| Tenu par l'État (régie) | Un seul vendeur, l'État ; prix plus haut | Recette forte pour le trésor ; l'État a intérêt à ce que le commerce dure |

Les deux dernières lignes ont été ajoutées le 21 décembre (décision de l'auteur du 20 décembre, V4-213). « Tenu par l'État » est un monopole dont le vendeur est l'État lui-même : il se distingue du monopole concédé à une guilde ou à une maison.

- **Qui choisit quoi** : d'après le régime de l'État (emprise, répression), l'état de son trésor et la crise du moment. Un État à forte emprise fixe les prix pendant une famine ; un État endetté crée un monopole ou une taxe ; un État en guerre réquisitionne. Plusieurs réponses restent possibles (V4-36).
- **Dans l'histoire** : l'édit entre au journal avec sa cause ; il peut nourrir une révolte, une contrebande, une ville marchande qui s'enrichit.
- **Au présent** : la page d'un État liste ses politiques connues ; le moteur les applique aux prix et aux étals.
- **Le marché noir** est un lieu ou une personne à trouver (réputation, Investigation, contacts), avec ses risques : §6.3.

**Tel que c'est codé (V4-87, `src/core/economie/politiques.ts`).** Quand un État prend une politique et comment elle finit : `specs/histoire-du-monde.md` §28.

| Politique | Prix d'achat | Étals | Ce qu'on tire d'une vente |
|---|---|---|---|
| Prix fixé | jamais au-dessus du prix des règles, même avec une mauvaise monnaie | en pénurie : rien en vente libre | le prix officiel |
| Monopole, régie | × 1,5 | inchangés | comme sans monopole |
| Taxe | × 1,3 | inchangés | un dixième de moins (l'octroi) |
| Permis | × 1,2 | inchangés | comme sans permis |
| Interdit | | rien, même ce que donne le pays | rien |
| Réquisition | celui de la rareté | deux crans de moins | le prix d'ici |

- **La porte d'une ville** dont l'État taxe une denrée coûte 2 pa, 5 avec des bêtes de charge, à l'arrivée par la route. Sans argent, on entre quand même. Il n'y a pas de barrière en pleine route : le péage se paie là.
- **Le personnage l'apprend** au comptoir ou en demandant la loi : une facette `edict:<famille>` sur la ville. Sa page n'en dit que ce qu'il sait et qui est encore en vigueur. Le comptoir montre ce qui est réglé sur place.
- **Le MJ a le dernier mot** : `policies` sur le bloc « Ville » remplace les édits de l'État dans cette ville, même quand la liste est vide. Il vaut aussi pour une ville hors de toute carte générée.
- La liste ne connaît que les familles de denrées. Les commerces du vice (§6.2) y entrent avec V4-217.

### 6.1 Les objets magiques : un marché de connaisseurs

Choix de l'auteur (9 décembre 2026) : les objets magiques ne suivent pas l'abondance d'une famille. Ils ont leur marché à part, **comme l'art**.

- **Pas de prix affiché.** Chaque objet a une **estimation**, tirée des règles d'après sa rareté ; personne ne la lit sur une étiquette.
- **Les connaisseurs** : quelques personnes par monde (collectionneurs, sages, marchands d'art, prêtres, mages), surtout dans les villes grandes et riches, tirées à graine fixe et nées au wiki à la découverte. Elles savent estimer, achètent près de l'estimation, vendent rarement, et peuvent chercher une pièce sur commande.
- **Ailleurs** : un marchand ordinaire n'y voit qu'une épée, ou en offre une misère ; il peut aussi se faire rouler. Le personnage estime lui-même par un test d'Arcanes ou d'Histoire.
- **Ce qui fait monter le prix** : la légende de l'objet (un artefact de l'histoire vaut plus qu'un objet sans passé, V4-51), sa rareté, et la rivalité : deux connaisseurs qui le veulent enchérissent.
- **Ce qui le fait baisser ou le cache** : un interdit sur la magie (§6) pousse tout ce marché dans l'ombre ; une provenance douteuse (volé, pillé dans une tombe) fait fuir les uns et attire les autres.
- Les fossiles, les pièces des bêtes altérées et les œuvres d'art passent par les mêmes connaisseurs.
- La monnaie (V4-48) pèse sur l'estimation comme sur tout prix.

**Le marché, tel qu'il est codé (V4-102).** L'estimation est la valeur du SRD 5.2.1 pour la rareté (100, 400, 4 000, 40 000, 200 000 po ; un artefact est inestimable). Un connaisseur en donne 90, 75 ou 50 % selon son goût, 10 points de plus par rival rencontré (deux au plus), jamais plus que l'estimation ni que sa bourse. Un marchand ordinaire en donne 5 à 15 %, ou le prix de l'arme seule. Un connaisseur vend à 120 %, à 150 % sur commande. Rien de tout cela n'est stocké : la scène garde les personnes rencontrées, ce que leur bourse a dépensé, leur pièce du mois, la commande en cours et les objets dont le personnage a cherché la valeur.

### 6.2 Les drogues et les commerces du vice (Fable, 21 décembre, V4-213)

Décision de l'auteur du 20 décembre : les drogues, les tripots, les maisons closes et les combats clandestins sont dans la simulation, et un État peut les encadrer ou les tenir lui-même.

- **Quatre commerces de l'ombre**, liste fermée : `drugs` (une famille de denrées, §3.3), `gambling`, `brothels`, `pits`. Les trois derniers ne sont pas des denrées : ce sont des lieux et des métiers de la ville. Ils suivent pourtant les mêmes politiques.
- **Cinq statuts**, pris dans la liste du §6 : libre (aucune politique), taxé, encadré, tenu par l'État, interdit. Un statut par État et par commerce ; une ville peut avoir le sien quand son État la laisse faire (une ville libre, un port franc).

| Statut | Prix officiel | Marché noir (force) | Trésor | En jeu |
|---|---|---|---|---|
| Libre | × 1 | aucun | rien | Étals, fumeries et tripots ouverts |
| Taxé | × 1,3 | faible (0,3) | recette | Un octroi à l'entrée ; la fraude est un jet (V4-88) |
| Encadré | × 1,2 | très faible (0,2) | recette | Un quartier réservé, des permis, des contrôles |
| Tenu par l'État | × 1,5 | faible (0,25) | recette forte | Une régie, des comptoirs officiels ; vendre à côté est un crime |
| Interdit | rien en vente libre | fort (1) ; prix × 1,5 à × 3 selon la répression | rien ; la répression coûte | Tout passe par le marché noir ; peine si l'on est pris (V4-47) |

- **Tel que codé** (V4-217, `src/core/worldgen/vice.ts`, `src/core/economie/prix.ts`) : la loi multiplie le prix des drogues après la rareté et la monnaie. Ce que l'État prend (taxe, permis, régie) ne revient pas à qui vend. Sous un interdit, la denrée quitte tout marché ouvert, à l'achat comme à la vente ; son prix devient celui du marché noir, × 1,5 à × 3 selon la stabilité de l'État. Une ville a le statut de son État ; une ville sans État laisse tout libre. **Sous le manteau** (`src/core/economie/comptoir.ts`) : une fumerie, ou une personne présente qui revend, tient un comptoir de drogues, loi ou pas ; sous un interdit, on y achète et on y revend au prix du marché noir, avec la reprise ordinaire (80 %). Le marché noir des autres biens, le risque et les peines : §6.3.
- **Qui choisit quoi** : le statut de départ vient des mœurs (V4-35) et de la religion ; il change par une réponse à une crise (V4-36), jamais par un dé nu. Un État endetté taxe ou prend la régie ; un État pieux ou à forte emprise interdit ; un État marchand encadre.
- **Ce que la simulation garde et calcule** : `specs/histoire-du-monde.md` §13.5 (les deux parts par ville, la crise de la drogue, la guerre pour un commerce).
- **Bornes** : les maisons closes ne concernent que des adultes ; le récit suit les réglages de contenu de la partie (V4-49, V4-50).

### 6.3 Le marché noir et la contrebande

**Tel que c'est codé (V4-88, `src/core/economie/marcheNoir.ts`).** Tout se recalcule à la lecture : seuls la personne trouvée et ses quelques objets du mois vivent dans la scène.

| Politique | Ce qui s'y vend | Force | Prix |
|---|---|---|---|
| Interdit | la denrée | 1 | × 1,5 à × 3 selon la stabilité de l'État, par-dessus la rareté |
| Prix fixé, réquisition | la denrée, seulement en pénurie | 0,7 | celui de la rareté, un quart plus cher |
| Monopole | la denrée | 0,5 | entre le prix libre et l'officiel (60 % de la surcote) |
| Taxe, régie, permis | la denrée | 0,3 ; 0,25 ; 0,2 | de même |

- **Une fraude vend moins cher que l'officiel** : c'est ce qui la fait vivre. Qui revend une denrée taxée ou sous monopole en tire plus qu'au grand jour. Acheter d'un côté pour revendre de l'autre ne rapporte jamais rien (test).
- **Le trouver** : « je cherche le marché noir » (Investigation) ou une question à quelqu'un (Persuasion), un essai par jour et par ville. Le DD, de 8 à 25, monte avec le zèle de la garde et dans un bourg de moins de mille âmes ; un mauvais nom et une personne du milieu l'abaissent, une bonne réputation le monte. Une recherche ratée et une ville sans marché noir répondent la même chose.
- **Qui le tient** : une personne par ville, tirée à graine fixe, qui ne naît au wiki qu'à la découverte. On la retrouve ensuite sans jet. Elle vend les lots, et jusqu'à quatre objets de règle par mois pris dans les familles qui ont quitté les étals.
- **Le risque d'être vu**, à chaque échange : 2 % plus un quart du zèle de la garde, plus 2 % par lot. Vu, le personnage laisse un haut fait que la ville peut répéter, et la garde vient avec la peine que la loi du lieu donne à la **contrebande** (un délit de plus dans `loi.ts`). Payer ou se rendre fait perdre la marchandise interdite ; soudoyer ou fuir, non.
- **La porte d'une ville** : ce qui est interdit ici peut se fouiller (de 20 à 95 % selon le zèle), par la route comme par la mer. Le personnage joue alors le meilleur d'Escamotage ou de Tromperie, avec un désavantage s'il n'a pas dit cacher ce qu'il porte. « En douce » évite aussi le péage d'une ville qui taxe, au même jet ; raté, il se paie et la garde poursuit.
- **Seuls les lots de denrées se fouillent et se saisissent** : la loi défend un commerce, pas l'épée qu'on porte.

## 7. Ce qu'on ne fait pas

- Suivre chaque objet, chaque caravane ou chaque marchand au loin.
- Un marché à l'équilibre calculé (offre, demande, élasticités) : cinq niveaux suffisent.
- Changer un prix de base des règles.
- Laisser l'IA marchander de son cru : le marchandage reste un jet, arbitré par le moteur.

## 8. Choix de l'auteur (9 décembre 2026)

1. **Le grain** : des familles de denrées par défaut, plus **quelques denrées nommées** suivies à part quand elles comptent (§3.1). Pas de suivi objet par objet.
2. **Les dix denrées nommées** proposées dans `docs/economie/denrees.md` §5 sont gardées ; des denrées altérées naissent près des terres à forte empreinte magique (§3.2).
3. **Les objets magiques** : un marché de connaisseurs, comme l'art (§6.1).
4. **Le moment** : la liste des familles tout de suite (V4-83, de la rédaction), le code après le récit et les règles jouables, avec la monnaie (V4-48) et la loi (V4-47).
