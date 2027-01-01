# Les poignées du temps et de la matière (V5-41)

Lignes directrices pour `specs/poignees-du-temps-et-de-la-matiere.md`. Elles disent ce que chaque poignée a le droit de toucher, pour que le code suive sans rouvrir la conception. Tous les chiffres portent *(à régler)* sauf mention contraire. Le solo d'abord : à la table, ces pouvoirs se refusent en mots tant qu'un ticket ne les ouvre pas.

Rappels qui bornent tout : un sort ne change que ce que le moteur suit (`specs/regles-sans-classes.md` §7.6) ; le moteur tranche, l'IA conte (règle 8) ; rien de dérivé n'est stocké (règle 16) ; aucun secret ne part à l'écran (règle 5) ; aucune migration SQL.

## 1. En une phrase

| Poignée | Ce qu'elle fait | Ce qu'elle ne fait jamais |
|---|---|---|
| Figer | sort une créature du temps : elle n'agit plus, ne bouge plus, ne vieillit plus, ne prend aucun dégât | figer un lieu, une ville, l'horloge de la scène |
| Hâter | la Hâte qui existe déjà (`haste`) ; l'élément Temps l'ouvre | faire pousser, finir un travail, avancer le calendrier |
| Vieillir | ajoute des années à une créature à fiche, par la règle de la vieillesse | rajeunir, vieillir une denrée, vieillir une personne sans âge |
| Annuler un round | rend au combat son état du début du tour précédent de qui lance | remonter plus d'un round, défaire un fait hors du combat, rendre les points payés |
| Transmuter | change des lots de denrées du sac en d'autres lots, à valeur de base moindre | créer de la valeur, toucher un prix, un étal, des pièces, un objet magique |
| Catastrophe | un sort de dégâts assez vaste écrit des morts et des ruines dans la ville, par un fait daté | tuer sans passer par la formule, toucher une ville sans laisser de fait |

## 2. Le temps

### 2.1 Figer (`freeze`, nouveau)

- **Quoi** : une créature qui s'y oppose (`sur: "oppose"`), jamais un objet ni un point. Sauvegarde : celle de l'élément.
- **La pose** : un effet qui dure, sans état nouveau. `conditions: ["incapacitated"]`, les restrictions `no_action`, `no_bonus_action`, `no_reaction`, `no_movement`, `no_speech` (liste `ACTION_RESTRICTIONS`), une immunité `immune.<type>` par type de `SPELL_DAMAGE_TYPES`, et la marque `stasis`, à ajouter à `EFFECT_TAGS` (`src/core/rules/dissiper.ts`).
- **Combien de temps** : toute durée de §7.3. Une minute se tient par la concentration et se combat à la fin de chaque tour, comme un état lourd. Aujourd'hui `charge()` (composer.ts) ne pose `repeat_save` que si `c.etat` existe : ajouter au `Pouvoir` un drapeau `seCombat`, lu au même endroit.
- **Ce qui la touche encore** : la dissipation (`dispel`, au niveau `niveauDuCout(coût)`), la fin de la concentration, la fin de la durée. En première version, un soin ou un état nouveau passe encore *(à régler)* ; les dégâts et la poussée, non. La poussée doit lire la marque : un seul endroit, celui qui joue `move` forcé.
- **L'âge** : `src/server/services/vieillir.ts` passe déjà `suspendu` à `regler()` pour qui est pétrifié. La marque `stasis` s'y ajoute, rien d'autre.
- **Coût** : 7 (le grade extrême de `GRADES`), plus la durée. Une minute : 8, comme Paralysie.

### 2.2 Hâter

Rien à coder. `haste` (3 points) et `slow` (1 point) existent dans `POUVOIRS`. La fiche de l'élément Temps les nomme dans `opens` : c'est une donnée du ruleset, saisie par l'auteur, hors de Git.

### 2.3 Vieillir (`age`, aujourd'hui `absent("transform", "V5-41")`)

- **Créature à fiche de pratique (personnage, PNJ)** : nouveau réglage `annees` (1 à 1 000) et nouveau besoin `annees`. Effet nouveau `{ action: "age", who, years }`. Le service appelle `vivreJusqua(pratique, qui, de, a)` de `src/core/rules/vieillir.ts` : les jets de vieillesse, les niveaux perdus et la mort au grand âge sortent de la règle existante, avec le tirage du serveur. On écrit `practice.aged.age` (un fait), jamais un malus.
- **Créature de bloc** : on lit `vieDeCreature(cle, type)` (`src/core/rules/ageDeCreature.ts`). Si l'âge atteint dépasse `vie`, elle meurt ; sinon le sort est payé et ne change rien de visible en première version. Piège connu : `niveauxDeLAge` rend une créature plus forte en vieillissant ; on ne l'applique pas ici *(à régler)*.
- **Sans âge** (`estSansAge`) : refus, les points restent.
- **Objet** : pas de pouvoir nouveau. Vieillir une porte, c'est la briser par le Temps : l'élément ouvre `shatter` (`object_effect`, `op: "break"`, `appliquerSurObjet` de `objetDuMonde.ts`).
- **Denrée** : refus. Le moteur ne suit ni fraîcheur ni bonification ; §7.6 interdit donc d'y toucher.
- **Coût** : 3 pour un an, +1 par doublement entamé (10 ans : 7 ; 50 ans : 9 ; 100 ans : 10). Instantané, jamais dissipé.

### 2.4 Annuler le dernier round (`rewind`, aujourd'hui `absent("undo", "V5-41")`)

**D'où vient l'instantané.** On n'en crée pas : il est déjà au journal. Chaque tour de la personne qui joue porte `undo_before` (état de jeu, scène, inventaire, `turn_usage`) et chaque ligne de combat changée porte son `before` (`patchCombatParticipant`). En solo, un tour du journal couvre le tour du personnage et ceux des PNJ qui suivent (`lastUndoableTurn`, `src/core/rules/turnUndo.ts`) : c'est un round.

**Ce qui revient** (au début du tour précédent de qui lance) :

| Revient | Ne revient pas |
|---|---|
| lignes de combat : `hp_current`, `temp_hp`, `conditions`, `concentration`, `resources_used`, `turn_usage` | la réserve de magie et la Faveur (`ressourceQuiCanalise`) : le coût reste payé |
| personnage : `hp`, `conditions`, `death_saves`, `concentration`, `spell_slots_used`, `pact_slots_used`, `hit_dice`, `exhaustion`, les autres `resources` | `practice` (qui lance garde ce qu'il a appris), `xp`, `pending_request` |
| scène : `positions`, `present`, `illusions`, `objetsDuMonde`, `auSol`, `enVol`, `concentrationsPnj`, `usagesPnj` | `scene.time` (l'horloge ne recule pas), `faitsQuiPesent`, `ventes`, `justice`, tout le reste de la scène |
| l'inventaire du personnage (une potion bue revient) | les découvertes et les indices du personnage : il s'en souvient |
| les effets posés depuis (`deleteFeatureEffectsCreatedSince`, `deleteParticipantFeatureEffectsCreatedSince`) ; le compteur de round du combat, moins un | les lignes du journal : elles restent visibles |

- **Qui s'en souvient** : qui lance, et personne d'autre. Ce que les PNJ ont appris pendant le round s'efface (`deleteNpcKnowledgeBySourceEvents`), les hauts faits du round aussi (`deletePcDeedsBySourceEvents`). Le récit reçoit un fait du moteur : « le round est revenu, seul·e X s'en souvient ».
- **Les dés** : relancés. Le round se rejoue, il ne se répète pas.
- **Combien de fois** : une fois par round rejoué. On ne remonte pas un tour qui contient déjà un retour : pas de chaîne vers le round d'avant.
- **Refus en jeu, avant de payer** : hors combat ; premier round ; tour précédent sans relevé ou d'un autre combat ; tour précédent contenant un retour ; mort définitive (`solo_permadeath`) *(à régler)*.
- **Plus d'un round : fermé.** Le réglage `rounds` existe dans la composition pour que la demande se refuse en mots (raison `trop_loin`), jamais par une erreur de schéma. L'ouvrir demande des points de retour de toute la partie : décision de l'auteur.
- **Le journal** : un événement `rule_application` avec `rewind: { event_ids, from_seq }`. Jamais la clé `undo_turn`, qui cacherait le round du fil.
- **Coût** : 9, fixe, sur soi.

**Exemple.** Round 3, tour d'Ysolde : 31 PV sur 40, case (2,3), réserve 20. Elle tue le gobelin A (7 PV). Puis B la touche (9) et le chef fait un coup critique (14) et la jette à terre en (2,5) : 8 PV. Round 4 : elle compose Défaire × Temps, `rewind`, coût 9 ; il lui faut 9 dans les deux compétences, ou forcer. Après : Ysolde 31 PV en (2,3), debout ; A vivant à 7 PV ; B et le chef comme au début du round 3 ; compteur de round à 3 ; réserve à 11 ; son tour du round 3 est à rejouer, action entière. « Annuler ce tour » juste après rend l'état d'avant le sort : 8 PV, à terre, réserve 20.

## 3. La transmutation (`transmute`, aujourd'hui `absent("transform", "V5-41")`)

- **Quoi** : des lots en gros du sac de qui lance (lignes `trade_good`, catalogue `DENREES_EN_GROS`, lecture par `denreeEnGros(cle)` dans `src/core/economie/negoce.ts`). Jamais l'étal d'un marchand, les réserves d'une ville, des pièces, un objet de règle ou un objet magique.
- **Sens** : d'un lot du catalogue vers un autre. Interdits comme source et comme cible : la famille `drugs` et les denrées altérées (`DENREES_ALTEREES`). Les métaux précieux sont permis : c'est la règle de valeur qui les tient.
- **La règle de valeur** : `lots_cible = floor(valeur_de_base_source × 0,8 / prix_de_base_cible)`. Le rendement 0,8 est celui de `REPRISE_EN_GROS`. Le reste est perdu. Zéro lot : refus avant de payer. La valeur de base (celle des règles) ne monte donc jamais.
- **Masse par point** : 250 livres de matière source par point. **Coût** : 6 (le prix du permanent de §7.3, toujours dû) + 1 par tranche de 250 lb entamée. Instantané à la composition, définitif en jeu.
- **Les prix de la ville** : la transmutation n'en écrit aucun. Quand on vend, le comptoir existant fait tout : `prixDeVente`, `lassitudeParVente` (1, 2 ou 5 % de moins par lot, jusqu'à la moitié), `noterDesVentes` dans `scene.ventes`, puis `argentDuTour` et le fait `richesse_deplacee` au-dessus du seuil. L'abondance se recalcule, elle ne se touche pas.
- **Ce qui empêche l'or gratuit** : la perte de 20 % ; le coût fixe de 6 ; la lassitude du marché ; les facteurs bornés (`FACTEUR_MIN`, `FACTEUR_MAX`) ; les lots entiers. Il reste un gain possible entre une matière abondante et une matière rare : c'est du négoce, payé en points.
- **L'inventaire** : retrait et ajout par le chemin du négoce (`applyTrade`, `src/server/services/inventoryActions.ts`), le sac relevé dans `undo_before.inventory` pour « Annuler ce tour ».

**Exemple.** Ville de 3 000 personnes, fer rare (facteur 2). Dix lots de planches (1 000 lb, 2 po pièce, 20 po de base) vers le fer (5 po le lot) : 20 × 0,8 = 16 po, soit 3 lots, 1 po perdue. Coût : 6 + 4 = 10 points. Vente : 5 × 2 × 0,8 = 8 po, puis 7,84, puis 7,68 (pas de 2 %) : 23,52 po. Gain sur l'achat des planches : 3,52 po pour un sort de 10 points. Autre cas : 13 lots de fer (650 lb, 65 po) donnent 1 lot d'argent (50 po de base) pour 9 points, et 15 po de valeur perdue.

## 4. La catastrophe

Ce n'est pas un pouvoir : c'est ce que devient un sort de dégâts (`damage`) quand sa zone est vaste. Aucune intention nouvelle.

- **Le seuil** : un rayon de 150 m ou plus, sur une ville de la carte (`villeDeLaScene(scene)`, ou la ville que la phrase nomme quand la portée est l'horizon). En dessous, le combat ordinaire. Deux bornes à lever : `zone.taille` dans `zComposition` et `size` dans `zEffectArea` (300 m aujourd'hui), à porter à 3 000 m.
- **Les présents de la scène** : le sort se joue d'abord sur eux par le chemin ordinaire (sauvegarde, dégâts). Qui lance est dans la zone s'il s'y trouve.
- **La surface** : `aire_ville = population / 15 000` (km², densité d'une ville close) ; `aire_sort = π × rayon²` ; `part = min(1, aire_sort / aire_ville)`. On ne suit pas l'endroit du coup dans la ville.
- **Les morts** : `morts = round(population × part × exposition × sévérité)`.
  - `sévérité` : 1 dès deux tranches de 2d6 (la moitié des dégâts moyens dépasse les 4 PV d'une personne ordinaire du SRD) ; 0,6 pour une seule tranche.
  - `exposition`, selon le type de dégâts (les murs abritent plus ou moins) : feu 0,7 ; nécrotique 0,9 ; psychique 1 ; poison 0,8 ; tonnerre et force 0,6 ; froid, acide, radiant 0,5 ; foudre 0,4 ; les autres 0,5. Une table du noyau, pas une donnée de l'IA.
- **Les biens** : le feu ajoute le fait existant `reserves_detruites` (force `0,8 × part`) ; les autres types, `0,3 × part`. La richesse perd `0,5 × part` par `perdreRichesse`.
- **Les lieux détruits** : chaque lieu à page de la ville (relation `part_of`) est tiré à graine fixe, `deriveSeed(graine, "catastrophe", idDuFait, idDuLieu)`, contre `part × 0,8` (feu, tonnerre) ou `part × 0,2`.
- **Les PNJ connus** : chaque PNJ à fiche placé dans la ville (relations `located_in`, `works_at`) et absent de la scène est tiré de même contre `part × exposition × sévérité`. Mort : la date `death` de son bloc `character` et une ligne par `ecrireSurLaPage` (`pageDuDefunt.ts`). Le bloc d'avant part au journal comme effet de bord `block_before`, pour que « Annuler ce tour » le rende.
- **Le fait daté** : un genre nouveau, `catastrophe`, dans `GENRES_DE_FAIT` (`faits.ts`) : `ville`, `force` = part des morts (0 à 1), `annee` et `saison` par `saisonDeLaSimulation`, `source: "personnage"`, `titre` écrit par le moteur. Local (`LOCAUX`), il se compose comme des parts (`reunir`). Il s'applique par `tuer(state, i, force)`, à exporter de `catastrophes.ts`. Il entre dans `scene.faitsQuiPesent` par `cumuler` : annuler le tour le reprend.
- **Ce que la scène garde** : `scene.catastrophes[siteId]` (clé nouvelle, facultative) : le fait, le jour, le type, la part, le nombre de morts, les lieux détruits (40 au plus), les PNJ morts (60 au plus). Ce sont des faits résolus, pas des valeurs dérivées. La population d'après n'est jamais stockée : une fonction pure la lit, sur le modèle de `villeGouvernee(page, g)` (`src/core/fonctions/gouvernement.ts`).
- **Ce qu'on sait** : les autorités et les villes voisines savent toujours la catastrophe (frise, `played_fact`). Elles ne savent **qui** que s'il y a des témoins : un haut fait `meurtre`, gravité `legendaire`, par `ecrireHautsFaits`, puis la rumeur par les routes (`porteeDansLaVille`). Lancé de l'horizon sans témoin, le haut fait existe sans personne pour le dire.
- **Les suites, sans mécanisme nouveau** : le délit `murder` par `jugerLesActes` (`justice.ts`) s'il y a des témoins ; la réputation par les hauts faits ; la stabilité par le fait `choc_de_regime` (`agregat: "stability"`, force `−100 × part des morts`). Pas de foule de réfugiés suivie (ADR 0182, point 1) : l'exode est ce que la simulation tire d'une ville vidée et appauvrie.
- **Règle 5** : le récit reçoit le nombre de morts et les noms des seuls PNJ que le personnage a découverts. `faitsQuiPesent` et `scene.catastrophes` ne partent jamais tels quels à l'écran.

**Exemple (le critère du ticket).** Boule de feu de 8d6, rayon 1 500 m, lancée de l'horizon sur une ville de 20 000 personnes. Coût : force 4 + zone 17 (1 + 2 × 8 doublements depuis 6 m) + portée 2 = 23 points, niveau 9. Aire de la ville : 1,33 km² ; aire du sort : 7,07 km² ; part : 1. Morts : 20 000 × 1 × 0,7 × 1 = 14 000. Fait `catastrophe`, force 0,7, daté de l'année et de la saison du tour, titre « Le feu est tombé sur la ville : 14 000 morts ». Réserves : 0,8 détruites. Lieux à page : 8 sur 10 en moyenne. Sans témoin : aucun délit. La même boule à 150 m : part 0,053, 742 morts.

## 5. Les pouvoirs à ajouter

| Clé | Intention | Élément conseillé | Sur | Brique | Coût |
|---|---|---|---|---|---|
| `freeze` | Entraver (`hinder`) | Temps | qui s'y oppose, dure | effet qui dure, marque `stasis` | 7 + durée |
| `haste`, `slow` (existent) | Renforcer, Entraver | Temps les ouvre | inchangé | existantes | 3 ; 1 |
| `age` | Transformer | Temps | qui s'y oppose | nouvelle : « vieillir » (effet `age`) | 3, +1 par doublement des années |
| `shatter` (existe) | Défaire | Temps l'ouvre | un point | G1 | 3 |
| `rewind` | Défaire | Temps | soi | nouvelle : « retour d'un round » (effet `rewind_round`) | 9 |
| `transmute` | Transformer | Terre | soi (son sac) | nouvelle : « transmuter » (effet `transmute`) | 6 + 1 par 250 lb |
| (catastrophe) | Blesser, `damage` | tout élément qui blesse | une zone de 150 m et plus | nouvelle : « catastrophe », lue par le service | le coût ordinaire de la zone |

Les trois briques nouvelles et la catastrophe prennent les codes libres suivants du groupe G de `docs/briques-de-regles.md`.

**Refus et leur phrase** (`refusDeComposerFr`, `src/i18n/magieFr.ts` ; les refus en jeu se disent avant `payerEnPoints`, les points restent) :

| Raison | Quand | Phrase |
|---|---|---|
| `trop_loin` | `rewind` avec plus d'un round | « Le temps ne se remonte que d'un round : plus loin, ce monde ne sait pas encore revenir. » |
| `rien_a_remonter` (en jeu) | hors combat, premier round, round déjà remonté | « Il n'y a pas de round à reprendre ici. » |
| `sans_prise` | `age` sur une denrée ou une espèce sans âge | « Le temps n'a pas de prise là-dessus. » |
| `il_manque` (`annees`, `matiere`) | réglage absent | « Il manque à ce sort : le nombre d'années. » ; « … : la matière de départ et celle d'arrivée. » |
| `matiere_interdite` | drogue, denrée altérée, autre chose qu'un lot | « Cette matière ne se laisse pas changer. » |
| `pas_assez_de_matiere` (en jeu) | zéro lot à l'arrivée, ou lots absents du sac | « Il n'y a pas là de quoi faire un seul lot. » |
| `a_la_table` (en jeu) | tout pouvoir de ce ticket hors du solo | « Ce pouvoir ne se joue pour l'instant qu'en solo. » |

## 6. Fichiers à toucher, dans l'ordre

Chaque étape écrit ses tests d'abord (`npm run test:core`, puis le fichier concerné).

1. **La table et le composeur.** `src/core/rules/pouvoirsMagiques.ts` (`freeze`, `age`, `rewind`, `transmute` ; besoins `annees`, `matiere` ; drapeau `seCombat`), `src/core/rules/composer.ts` (`zComposition` : `annees`, `rounds`, `matiere`, borne de zone ; `verifier` ; raisons nouvelles), `src/core/rules/triggers.ts` (les trois nœuds d'effet et leur Zod), `src/core/schemas/rule-blocks/effectVocabulary.ts` (borne de `zEffectArea`), `src/i18n/magieFr.ts`. Tests : `composer.test.ts`, coûts des exemples (8, 9, 10, 23).
2. **Le retour d'un round, noyau.** `src/core/rules/turnUndo.ts` : `tourDAvant(events)`, le tour annulable qui précède le dernier, avec ses refus. Nouveau `src/core/rules/retourDUnRound.ts` : fonction pure qui mêle l'état d'avant et celui de maintenant selon le tableau du §2.4. Test du critère : points de vie et positions du round précédent, réserve inchangée.
3. **Le retour, service.** `src/server/services/turnUndo.ts` : sortir de `undoLastSoloTurn` les pas « 2 bis » et « 3 » dans une fonction partagée, sans changer leur effet ; le service du sort l'appelle avec l'état filtré.
4. **Figer et vieillir.** `src/core/rules/dissiper.ts` (`stasis`), `src/server/services/vieillir.ts` (`suspendu`), le geste de poussée ; l'effet `age` par `vivreJusqua`.
5. **Transmuter.** Nouveau `src/core/economie/transmuter.ts` (pur : lots, valeur, refus) et son test avec les deux exemples.
6. **La catastrophe, noyau.** Nouveau `src/core/rules/catastrophe.ts` (part, morts, tirages) ; `src/core/worldgen/history/sim/faits.ts` (genre, `LOCAUX`, `reunir`, `poids`, application) ; `catastrophes.ts` (exporter `tuer`, `perdreRichesse`) ; `src/core/rules/faitsDuTour.ts` (`faitDUneCatastrophe`) ; `journal.ts` et `timeline.ts` (le genre nouveau, rangé « catastrophes », « disaster ») ; `src/core/rules/scene.ts` (`catastrophes`). Test du critère : 1 500 m, 20 000 personnes, 14 000 morts, fait daté.
7. **Le branchement solo.** `src/core/rules/spellCast.ts` (`spellGenre` : les trois effets sont du genre `world`), `src/server/services/mondeRepondAuxSortsSolo.ts` (`leMondeRepondEnSolo` les joue, `detail.world` les reporte), `src/server/services/soloSpells.ts` (le seuil de zone après le chemin ordinaire).
8. **Les documents.** `docs/briques-de-regles.md` (§1 groupe G, §2), `specs/regles-sans-classes.md` (§7.2, §7.6), `docs/ARCHITECTURE.md` si une frontière bouge, un ADR court qui étend la liste des faits de l'ADR 0182.

**Pièges.**
- `journal.ts` tient des tables par `GenreDeFait` : le typage force à toutes les compléter.
- Le fait `catastrophe` ne se compte pas deux fois : la lecture « en attente » s'arrête dès que le rattrapage de la ville l'a noté (`rattrapage.faits`) ou que l'année est vécue (`faitsEnAttente`).
- Le tour du sort de retour relève lui-même tout ce qu'il change (`undo_before`, `before` de chaque ligne), sinon « Annuler ce tour » ne sait pas le défaire.
- Un combat ouvert pendant le round remonté (`combat_opened_id`) : refus en première version.
- La mort d'un PNJ écrite pendant le tour n'est pas reprise par l'annulation sans son `block_before`.
- `scene.catastrophes` grossit : borner les listes, garder le dernier fait par ville.
- Coût (`docs/QUOTAS.md`) : la catastrophe lit les lieux et les PNJ de la ville (deux lectures) et écrit une fois par mort connue ; le dire en tête du service.

**À ne pas faire.** Pas de migration. Pas d'instantané du combat en double dans la scène. Pas de prix écrit, pas de population écrite. Pas de nombre venu du récit. Pas de table de fraîcheur des denrées. Pas de requête hors de `src/server/repos/`. Pas d'ouverture du retour au-delà d'un round.

## 7. Questions à l'auteur

1. Remonter le temps de plus d'un round reste fermé et se refuse en mots ; l'ouvrir demande des points de retour de toute la partie. Défaut : fermé.
2. La liste fermée des faits (ADR 0182) gagne le genre `catastrophe`. Défaut : oui, avec un ADR court.
3. Le retour d'un round rend-il l'inventaire, et laisse-t-il l'horloge où elle est ? Défaut : oui aux deux.
4. Seule la personne qui lance se souvient du round effacé. Défaut : oui.
5. Coûts : figer 7, retour 9, vieillir 3 et +1 par doublement, transmuter 6 + 1 par 250 lb. Défaut : ceux-là.
6. Une créature figée reçoit encore soins et états nouveaux en première version. Défaut : oui.
7. Vieillir une créature de bloc ne la renforce pas ; elle meurt seulement passé sa durée de vie. Défaut : oui.
8. Vieillir une denrée est refusé, faute de fraîcheur suivie. Défaut : refus.
9. Transmuter vers l'argent ou l'ivoire est permis, tenu par la perte de 20 %. Défaut : permis ; drogues et denrées altérées interdites.
10. « Faire pousser » et remplir les réserves d'une ville ne sont pas dans ce ticket. Défaut : refusés.
11. Seuil de la catastrophe 150 m, densité 15 000 par km², table d'exposition par type, zone jusqu'à 3 000 m. Défaut : ceux-là.
12. Une catastrophe lancée sans témoin ne donne ni délit ni réputation. Défaut : oui.
13. À la table, ces pouvoirs se refusent en mots. Défaut : oui, un ticket les ouvrira.
14. Le retour d'un round est refusé quand la mort définitive est réglée et que le personnage est mort. Défaut : refus, comme « Annuler ce tour ».

## 8. Ce que le code a changé (1er janvier 2027)

En cas d'écart avec les sections ci-dessus, ceci l'emporte.

- **Figer** : la marque `hors_du_temps` (`horsDuTemps.ts`) voyage avec les états de la cible, au lieu des treize immunités et d'une étiquette `stasis`. Les dégâts, la poussée, les années et le temps qui passe la lisent.
- **Le retour d'un round** : `undo_before.places` relève les places au début de chaque tour ; les pas ne se journalisaient pas. Les effets retirés partent au journal (`effects_removed`) pour que le sort lui-même s'annule. Le tour reste au personnage : les PNJ ne jouent pas.
- **Transmuter** ne prend que les lots qu'il faut ; le reste du sac n'est pas gâché.
- **La catastrophe** se joue une fois le tour écrit (`poigneesDuTour`, `poigneesEnSolo.ts`), pas au lancer. `scene.catastrophes[siteId]` garde le jour, le type, la part, les morts, la population d'avant et les tombes (200 au plus) ; pas la liste des lieux, que leur page dit. Vingt-quatre pages de gens et vingt-quatre de lieux s'écrivent au plus par sort.
- **Le récit** ne reçoit aucun nom de victime, même connu : il dit que des proches ont pu mourir. Le personnage l'apprend en y allant.
- **Sur sa propre ville**, sans cible nommée, tous les présents sont pris. Loin, aucun jet.
- **La loi** ne juge tout de suite que si l'on est dans la ville ; ailleurs, le haut fait part sans témoin sur place.
