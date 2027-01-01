# Les sociétés

Ce qu'est un peuple, comment il se gouverne, comment on y vit, et ce qui passe par-dessus les États. Cette spec est écrite par les conceptions du thème 14 du backlog V4 (`docs/backlog-v4/14-la-simulation-eprouvee/00-contexte.md`), une section par ticket, au lieu d'allonger `specs/histoire-du-monde.md`. Ce qui existe déjà reste décrit là-bas (§14 les mœurs, §15 les réponses aux crises, §29 l'intime) et dans `specs/vie-du-monde.md` (§18 la loi) : cette spec y renvoie et ne le recopie pas.

**Sommaire.** §0 le glossaire commun · §1 les valeurs et les coutumes (V4-269) · §2 le pouvoir, les lois et la contestation (V4-276) · §3 ce qui dépasse les États (V4-278) · §4 la famille et la parenté (V4-280) · §5 le travail et la propriété (V4-281) · §6 l'envers de la loi (V4-282) · §7 l'impôt, la dépense et l'armée (V4-283) · §8 le savoir (V4-284) · §9 l'information et la parole (V4-287) · §10 le logement et le prix des services (V4-288) · §11 la guilde d'aventure (V4-290) · §12 la place du personnage (V4-292). Les sections suivantes s'ajoutent à la suite, dans l'ordre de conception du thème.

---

## 0. Le glossaire commun

Toutes les conceptions du thème emploient ces mots dans ce sens, et n'en posent pas d'autres pour la même chose. Une conception qui a besoin d'un mot nouveau l'ajoute ici.

| Mot | Sens | Où il vit aujourd'hui |
|---|---|---|
| **peuple** | Une culture de la carte : des gens qui partagent une langue, une origine et un tirage de départ de leurs valeurs. Un peuple n'est ni une espèce (il en a une ou plusieurs, §22 de l'histoire) ni un État (un État tient des villes de plusieurs peuples). | `monde.peupleIds`, `present.mores` (le départ de chaque peuple) |
| **ville** | L'unité de la simulation : tout ce qui dérive (valeurs, traces, institutions) est gardé par ville. | bloc « Ville », `history_present` |
| **État** | Ce qui tient des villes sous un pouvoir. Il n'a pas de valeurs propres : on lit celles de sa capitale. | `sim/politique.ts` |
| **groupe** | Des gens qui portent un même intérêt à l'intérieur d'une société : un intérêt, des membres, un poids. Classes, institutions, cultes, clans, bandes, corps de plusieurs villes sont des groupes au même sens. Genres, mesures et poids : §2.2. | `worldgen/societe.ts`, §27 de l'histoire |
| **valeur** | Ce qu'une société tient pour bon, sur un axe de −1 à 1. Les valeurs dérivent chaque année ; ce sont les seules grandeurs gardées de cette spec. Les « mœurs » (V4-35) et les « axes de l'intime » (V4-49) sont les dix premières valeurs. | `MORES_AXES`, `INTIMATE_AXES`, puis `VALEURS` (§1.2) |
| **pratique** | Un acte ou une manière d'être que les gens remarquent : aller nu aux bains, brûler ses morts, manquer à un serment. Liste fermée (§1.4). | à créer |
| **jugement** | Ce qu'une société pense d'une pratique, sur une échelle de sept crans, de « dû » à « impensable » (§1.3). Toujours déduit, jamais gardé. | à créer |
| **coutume** | Une pratique et son jugement dans une ville donnée. « La coutume de Brumeval est de brûler ses morts » : la pratique *enterrer* y est mal vue, la pratique *brûler* y est due. | à créer |
| **usage** | Les huit coutumes de l'intime de V4-49 (couple, pudeur, séparation…). Elles gardent leurs mots et leur code ; ce sont des coutumes au sens ci-dessus, déjà faites. | `worldgen/intime.ts` |
| **trace** | Ce qu'une crise a laissé dans une ville : une loi, un savoir, un souvenir (§15 de l'histoire). Une trace pèse sur les jugements. | `worldgen/reponses.ts` |
| **forme culturelle** | Ce qu'un peuple fait et qu'on reconnaît : ses fêtes, sa tenue, ses chants, ses rites. Tirée une fois par peuple à graine fixe, ou déduite ; jamais gardée (§1.6). | à créer |
| **motif** | Deux ou trois images qui reviennent partout chez un peuple (le sel, la lampe, le cerf) : dans ses fêtes, ses enseignes, ses interdits, ses artefacts. | à créer |
| **portrait** | Le nom qu'on donne à une société quand quelques valeurs et jugements passent ensemble un seuil : « naturiste », « ascète ». Déduit, jamais gardé (§1.8). | à créer |
| **délit**, **peine** | Ce que la loi d'une ville punit, et comment (V4-47). Un jugement « puni » passe toujours par là. | `worldgen/loi.ts` |
| **forme de société** | Comment une ville est rangée : sans rangs, en lignages, en castes, à esclaves, tenue par un temple, marchande, tenue par des scribes, à ordres. Lue, jamais tirée (§2.3). | à créer |
| **régime** | Comment le pouvoir est organisé : dix axes fermés, dont huit gardés par État (§2.4). Les agrégats du bloc « Régime » (légitimité, emprise…) en font partie. | `regime.ts`, puis §2.4 |
| **loi** | Toute règle qu'un pouvoir pose et peut retirer : un édit, une trace qui est une loi, un délit et sa peine, une forme de servitude, un droit. Le catalogue est celui qui existe (§2.7). | `politiques.ts`, `reponses.ts`, `loi.ts`, `servitude.ts` |
| **droit** | Ce qu'une personne peut faire selon ce qu'elle est : neuf droits, trois réponses (§2.6). Déduit. | à créer |
| **grief**, **contestation** | Le tort qu'une loi fait à un groupe, pesé par l'illégitimité du pouvoir ; et ce que le groupe en fait, sur une échelle de sept degrés (§2.9). | à créer |
| **vestige** | Ce qu'un régime passé a laissé : un conseil sans pouvoir, une charte qu'on invoque (§2.4). | à créer |
| **pacte** | Un accord nommé entre des États : genre, membres, année, cause, clause, fin. Quinze genres fermés (§3.3). Gardé. | à créer ; la tutelle, le tribut et le mariage d'alliance existent |
| **ligue** | Un pacte à trois membres ou plus qui a une règle et un siège (§3.4). | à créer |
| **corps** | Un groupe de genre `body` qui n'est d'aucun État : une Église, un ordre, une banque, une assemblée (§3.5, §3.6). Gardé. | à créer ; les institutions par ville existent |
| **parenté** | Les douze axes fermés qui disent, pour une ville, les unions, la filiation, la résidence, l'héritage, l'échange, l'autorité, qui élève, l'âge d'union et les âges de la vie (§4.2, §4.6). Déduite, jamais stockée. | à créer ; précise les usages de V4-49 |
| **foyer** | Les personnes qui vivent sous un toit, calculées à graine fixe autour d'une ancre (`familleDe`). | existe (V4-238) |
| **maison** | Une lignée qui a un nom, un bien et un héritier ou une règle de partage (`family/houses.ts`). Un groupe de genre maison au sens du §2.2. | existe (V4-238) |
| **secteur** | L'un des cinq pans du travail d'une ville : `land`, `wilds`, `mines`, `workshops`, `trade` (§5.2). Chaque famille de denrées appartient à un seul. | à créer |
| **régime de travail** | Pour un secteur d'une ville : qui possède, sur quel lien on travaille, qui fixe le prix, qui a le droit d'exercer (§5.2, §5.7). Déduit, jamais stocké. | à créer |
| **porte du secours** | Ce qu'une personne sans revenu reçoit, et de qui (§5.5). | à créer ; `relief_house` existe |
| **interdit** | Une chose que la loi d'ici punit, de l'un des treize genres fermés (§6.2). | les lois existent ; la liste est à créer |
| **envers** | Ce qui reste d'un interdit : combien, à quel degré de l'ombre, à quel prix, tenu par qui (§6.3 à §6.5). Déduit, jamais stocké. | à créer ; le marché noir en est le premier cas |
| **refuge** | Là où l'on échappe à un interdit : sept genres fermés (§6.6). Seul le village de fugitifs est gardé, comme une bande. | à créer |
| **confiance** | Ce qu'un milieu de l'ombre accorde à une personne, en quatre crans (§6.7). | à créer |
| **régime fiscal** | Pour un État : l'assiette principale, la forme et qui perçoit (§7.2). Déduit, jamais stocké. | à créer ; le trésor existe |
| **poste** | Une des huit dépenses d'un État (§7.3). | à créer ; l'armée et la dette sont déjà comptées |
| **levée** | Qui porte les armes dans un État, parmi huit façons fermées (§7.5). Déduite. | à créer ; la force et les compagnies existent |
| **savoir** | Une trace de la famille `inventer` : l'un des seize savoirs fermés qui changent une grandeur que le moteur compte (§8.2). | onze existent (`reponses.ts`) ; cinq à ajouter |
| **porteur** | Ce par quoi un savoir passe d'une ville à une autre : neuf, fermés (§8.4). | le voisinage existe |
| **voix** | Une façon qu'a une ville de dire les choses : sept, fermées, chacune tenue par un groupe (§9.2). | à créer ; les nouvelles existent |
| **biais** | Ce qu'une voix fait d'un fait : cinq, fermés (§9.4). | à créer ; la déformation par la distance existe |
| **version** | Ce qu'on entend d'un fait dans une ville par une voix. Une vue calculée ; le fait vrai reste au journal (§9.4). | `versionDeLaNouvelle` existe |
| **bruit** | Un fait qui pèse, lancé par quelqu'un, vrai ou faux, dont le moteur garde l'auteur (§9.7). | `rules/bruits.ts` (V4-348) |
| **facteur des services** | Ce qui multiplie le prix d'un service des règles dans une ville, de 0,6 à 2 (§10.2). Calculé à la lecture. | à créer ; le facteur des denrées existe |
| **gage du jour** | Le prix d'une journée de travail dans une ville : un seul chiffre pour la personne engagée, le personnage qui travaille et la condition d'un PNJ (§10.3). | les gages des règles existent |
| **rapport de vie** | Le gage non qualifié d'ici divisé par le coût d'une journée de vie pauvre ici (§10.3). | à créer |
| **toit** | L'une des sept façons d'être logé (§10.4). | `economie/logement.ts` (V4-350) |
| **maison d'aventure** | L'institution de ville `adventurers_hall` : un panneau, un comptoir ou une salle (§11.2, §11.4). | à créer |
| **guilde d'aventure** | Le corps `adventurers_guild` né de trois maisons fortes (§11.2). Gardé, comme tout corps. | à créer |
| **rang** | L'un des sept rangs de guilde, déduit des quêtes de guilde réussies (§11.5). Jamais gardé. | à créer |
| **compagnie** | Un groupe de gens d'aventure : qui mène, des membres, un partage, une caisse (§11.7). Gardée avec la partie. À ne pas confondre avec une bande (V4-216) ni avec une compagnie à charte (§3.5). | à créer ; les compagnons existent |
| **fonction** | Ce qu'une personne tient : un bien, une affaire, des gens, un corps, une charge (§12.2). Neuf fonctions fermées ; le même calcul pour le personnage et pour un PNJ. | à créer |
| **délégué** | La personne à qui l'on confie une fonction, avec une consigne (§12.8). | `fonctions/deleguer.ts` |

Trois règles de vocabulaire :
- **Mœurs** reste le mot de l'interface et du récit pour dire les valeurs d'une ville en une phrase (`phraseDesMoeurs`). Dans le code et les specs, on dit *valeur*.
- **Culture** ne désigne rien de précis ici : on dit *peuple* pour les gens, *formes culturelles* pour ce qu'ils font.
- Un identifiant est en anglais (`modesty`, `public_nudity`) ; son libellé français vit dans `src/i18n/`.

---

## 1. Les valeurs et les coutumes (V4-269)

*Conception du 30 décembre 2026, ADR 0199 (proposée). Code : V4-270 (la simulation), V4-271 (le jeu), V4-272 (le tirage de départ). Les trois listes (§1.2, §1.4, §1.8) ont été validées par l'auteur le 30 décembre.*

### 1.1 Ce qui existe, et ce qui manque

Relevé dans le code et le backlog le 30 décembre, avant de concevoir quoi que ce soit.

| Sujet | Déjà là | Ce qui manque |
|---|---|---|
| Valeurs d'une ville | Six mœurs (V4-35, `sim/moeurs.ts`) et quatre axes de l'intime (V4-49), qui dérivent, se rencontrent, se raidissent face à l'ennemi, voyagent avec les migrants | Une vingtaine de valeurs sans axe : la pudeur du corps, la loi, le serment, la maison, la fête, le labeur, les morts, le pur et l'impur… |
| Valeurs d'un peuple au départ | Un tirage par peuple, sans lien avec le climat ni l'espèce (§14.2) | Le penchant du milieu : c'est V4-272 |
| Valeurs d'une personne | Ses convictions sont tirées autour des mœurs de sa ville, avec un écart personnel (`convictionsDansLaVille`) | Rien de plus à garder : les valeurs nouvelles se recalculent de même (§1.2) |
| Coutumes de l'intime | Huit usages en mots (`usagesDeLIntime`), dont une pudeur à trois crans sans rien de visible | Ce que la pudeur fait voir : la tenue, les bains, la peine |
| Loi | Neuf délits et cinq peines par ville (V4-47, `loiDeLaVille`), lus sur les mœurs, les traces et le régime | Les délits de coutume (tenue, parjure, table, morts, hospitalité) |
| Coutumes nées d'une crise | Les traces (V4-36) : jour du souvenir, chair des morts, portes closes, culte de pénitence, unions imposées… | Qu'elles pèsent sur les jugements au lieu de vivre à part |
| Formes culturelles | Une langue de nommage par peuple (V4-37), les foires (V4-215), le « jour du souvenir » comme trace, les religions et leurs courants (V4-52), les artefacts (V4-51) | Fêtes datées, tenue, chants, rites de passage, motifs : rien |
| Calendrier | Un calendrier par monde (mois, jours, ères, mois le plus froid : `worlds.calendar`) | Aucun jour n'y est fêté, chômé ou jeûné |
| Langues | Elles ne servent qu'aux noms ; la fiche d'un personnage porte des langues de règles que rien ne lit | Qui comprend qui, et ce que cela coûte (§1.10) |
| Morts | La mort datée et le retour à la vie (V4-175), la trace « chair des morts » | Rites, deuil, ce qu'on fait des corps (§1.11) |
| En jeu | « Demander les coutumes » apprend les usages de l'intime (`custom:<usage>`) ; la page de la ville montre ceux qu'on a appris ; le récit reçoit quatre usages marquants | Les mêmes canaux pour toutes les coutumes, et le manquement (§1.12) |
| Ce que le personnage porte | Son équipement (armure, armes, sac) | Savoir s'il est nu, vêtu, tête couverte, armé : la *tenue* (§1.12) |

Conclusion : il ne faut pas un système de plus, il faut **étendre les trois qui existent** (les axes qui dérivent, les usages en mots, la loi) jusqu'à ce qu'ils se rejoignent, et ajouter ce qui n'a aucun équivalent (les formes culturelles, les portraits).

### 1.2 Premier étage : les valeurs

**Une seule liste par ville**, `VALEURS`, de vingt-huit axes. Les dix premiers sont ceux d'aujourd'hui, à leur rang : l'ordre est celui des données gardées, on ajoute à la fin et on ne retire jamais.

| Rang | Clé | Vers −1 | Vers +1 | Chez Dwarf Fortress |
|---|---|---|---|---|
| 0 | `novelty` | tradition | nouveauté | Tradition (inversée) |
| 1 | `freedom` | autorité | liberté | Indépendance |
| 2 | `openness` | méfiance envers les étrangers | accueil | *(à nous)* |
| 3 | `piety` | peu de foi | piété | *(à nous ; chez eux, les sphères des dieux)* |
| 4 | `mutual_aid` | chacun pour soi | entraide | Coopération |
| 5 | `warlike` | la paix | la force | Prouesse martiale, Paix (inversée) |
| 6 | `couple` | un seul lien | plusieurs, ou libres | *(à nous)* |
| 7 | `union_choice` | unions arrangées | unions choisies | Romance, en partie |
| 8 | `acceptance` | amours de même genre réprimées | ordinaires | *(à nous)* |
| 9 | `pleasure` | le plaisir suspect | célébré | Romance, en partie |
| 10 | `modesty` | le corps couvert | le corps montré | *(à nous)* |
| 11 | `law` | l'arrangement et la coutume | la loi écrite, la même pour tout le monde | Loi |
| 12 | `oath` | l'intérêt d'abord | la parole donnée | Loyauté |
| 13 | `kinship` | la personne avant la maison | la maison avant la personne | Famille |
| 14 | `candour` | la ruse admirée | la franchise exigée | Vérité, Ruse (inversée) |
| 15 | `decorum` | sans façons | la retenue et les formes | Bienséance, Maîtrise de soi, Stoïcisme |
| 16 | `merriment` | l'austérité | la réjouissance | Réjouissance |
| 17 | `labour` | le loisir | le labeur | Labeur, Loisir (inversé), Persévérance |
| 18 | `craft` | l'utile sans plus | le bel ouvrage et l'art | Bel ouvrage, Art, Habileté |
| 19 | `commerce` | le négoce méprisé | le négoce honoré | Commerce |
| 20 | `nature` | la terre à dompter | la terre à ménager | Nature |
| 21 | `knowledge` | le savoir suspect | le savoir recherché | Savoir, Introspection |
| 22 | `rank` | l'égalité | le rang et la gloire | Pouvoir, Compétition, Équité (inversée) |
| 23 | `eloquence` | la parole brève | la belle parole | Éloquence |
| 24 | `sacrifice` | se préserver | se donner pour les siens | Sacrifice |
| 25 | `ancestors` | les morts sont partis | les morts sont présents | *(à nous)* |
| 26 | `purity` | rien n'est impur | le pur et l'impur règlent la vie | *(à nous)* |
| 27 | `concord` | la querelle fait partie de la vie | la concorde avant tout | Harmonie, Tranquillité |

Les trente-trois valeurs de Dwarf Fortress sont toutes rangées : reprises telles quelles, fondues avec leur contraire quand le jeu en fait deux (Vérité et Ruse, Labeur et Loisir, Paix et Prouesse martiale), ou regroupées quand la différence ne ferait rien voir (Bel ouvrage, Art et Habileté). Une seule reste hors de la liste, **l'Amitié** : c'est une affaire de personnes, que la psyché des PNJ porte déjà. Six valeurs sont à nous : l'ouverture, la piété, les quatre de l'intime étaient là ; la pudeur du corps, les ancêtres et la pureté s'ajoutent, parce que le vêtement, les morts et la table n'ont rien chez eux.

**Le rangement ne casse rien.** Les six mœurs et les quatre axes de l'intime restent gardés où ils sont (`villes`, `intimes`, `mores`, `intimates`). Les dix-huit valeurs nouvelles sont un troisième tableau, facultatif (`valeurs`, `values`). Une fonction pure, `valeursDe(ville)`, rend les vingt-huit dans l'ordre de la liste : c'est elle que lit tout le reste, et personne ne lit plus les trois tableaux à la main. `MORES_AXES` et `INTIMATE_AXES` ne changent pas.

**Comment elles bougent.** Exactement comme les mœurs (§14.3 de l'histoire), dans la même passe : courant de la région, inflexion de la ville, retour à la mesure, voisines reliées, tutelle, migrants au prorata, et la crainte qui raidit. Trois ajouts :
- **Les traces poussent** les valeurs nouvelles comme elles poussent les mœurs : un tribunal de la foi tire la pureté et la bienséance vers le haut, une charte tire la loi écrite, un jour du souvenir tire les ancêtres, des ordres chastes tirent la pudeur vers le couvert. La table est une donnée de `reponses.ts`, une ligne par trace.
- **Les valeurs se tirent entre elles**, faiblement (0,2 % par an, comme l'intime aujourd'hui) : la piété tire la pureté, la pudeur suit le plaisir, le négoce suit l'ouverture. C'est la table `PENCHANT_DES_MOEURS`, étendue. Un penchant, jamais une règle : une ville pieuse et nue existe.
- **La richesse et le métier pèsent** : une ville de foires tire vers le négoce honoré, une ville de garnison vers le rang. Lu sur ce que l'instantané porte déjà, sans rien garder de plus.

**Ce qui dérive et ce qui se déduit** (règle 16). Seules les vingt-huit valeurs dérivent et sont gardées. Tout le reste de cette section, jugements, coutumes, tenue, fêtes, portraits, fiche de singularité, se recalcule à partir des valeurs, des traces, du milieu, de la loi et de la graine.

**Les valeurs d'une personne.** `valeursDeLaPersonne(valeursDeLaVille, graine)` : celles de sa ville, avec un écart personnel plus grand que celui qui sépare deux villes voisines, comme pour les convictions aujourd'hui. Rien n'est gardé sur la personne ; les six pôles de conviction de sa psyché restent ce qu'ils sont. Elles servent à deux choses : son jugement propre, qui peut s'écarter d'un cran de celui de sa ville (un aubergiste indulgent dans une ville prude, §1.3), et, plus tard, les disputes et les besoins de V4-273.

**Le départ.** Chaque peuple tire les dix-huit valeurs nouvelles comme il tire les mœurs (entre −0,8 et 0,8), avec le penchant du milieu et de l'espèce de V4-272 quand ce ticket est fait. Une ville naît avec celles de ses peuples, à 0,15 près.

**Un monde déjà simulé.** Un instantané plus ancien reçoit ses valeurs nouvelles au premier passage : 60 % d'un tirage du peuple, 40 % de ce que ses mœurs et ses axes de l'intime font attendre. Le présent d'une histoire déjà résumée n'en a pas : il ne dit rien, rien ne se tire, et la ville se comporte comme aujourd'hui. C'est la règle de V4-35 et de V4-49.

### 1.3 Deuxième étage : le jugement gradué

Une société ne dit pas « permis » ou « interdit ». Elle juge chaque pratique sur **une échelle de sept crans**, du plus attendu au plus rejeté :

| Cran | Clé | Ce que cela veut dire | Ce qui arrive à qui s'en écarte |
|---|---|---|---|
| dû | `due` | On doit le faire ; ne pas le faire est une faute | Ne pas le faire est jugé comme une pratique *mal vue*, *mise au ban* ou *punie*, selon la force du jugement |
| admis | `accepted` | Personne n'y pense | Rien |
| affaire privée | `private` | Chacun fait comme il veut chez soi ; on n'en parle pas | Des regards si c'est fait au grand jour |
| mal vu | `frowned` | On le fait, et on est jugé | Un premier abord plus froid, des remarques |
| mis au ban | `shunned` | On ne traite plus avec qui le fait | Portes fermées, prix plus hauts, renom entamé |
| puni | `punished` | La loi s'en mêle | La peine de la loi de la ville (amende, geôle, bannissement, mort) |
| impensable | `unthinkable` | Aucune loi n'en parle, parce que personne n'imagine qu'on le fasse | L'effroi : la foule réagit avant la garde, et la peine est la plus lourde que la ville connaisse |

C'est l'échelle de Dwarf Fortress, resserrée. Chez eux : *required*, *acceptable*, *personal matter*, trois crans « justifié si », *only if sanctioned*, *misguided*, *shun*, *appalling*, quatre crans de peine, *unthinkable*. Ce qu'on change :
- Leurs **crans « justifié si »** deviennent des pratiques distinctes : on ne juge pas « tuer, sauf en cas de… », on juge à part *tuer l'un des siens*, *tuer un étranger*, *tuer un ennemi qui se rend*.
- Leurs **quatre crans de peine** sont un seul cran, « puni », parce que la peine exacte existe déjà : c'est celle de `loiDeLaVille` (V4-47), avec le zèle et la corruption de la garde. Il n'y a qu'une source de peine.
- *Misguided* et *appalling* se confondent avec « mal vu » et « mis au ban ».

**Le calcul**, sur le modèle de `loiDeLaVille` pour que les deux se lisent pareil. Pour une pratique et une ville :

```
réprobation = base de la pratique
            + Σ poids × valeur          (deux à quatre valeurs par pratique)
            + Σ poids des traces présentes
            + ce que la loi ou le régime en dit déjà, quand ils en disent quelque chose
            + un écart propre à la ville (±0,15, à la graine de la ville et de la pratique)
```

Puis des seuils fixes rangent la réprobation dans un cran. Chaque pratique déclare les crans qu'elle peut atteindre : *se couvrir la tête* peut être dû, *voler* non ; *aller nu aux bains* ne peut pas être impensable, *manger un être pensant* si. Un jugement qui sort des crans permis est ramené au plus proche.

**Qui juge.** Le jugement est celui de la ville, lu sur ses valeurs. Trois nuances, toutes déduites :
- **Une personne** juge avec ses propres valeurs : au plus un cran d'écart avec sa ville, dans un sens ou dans l'autre.
- **L'étranger a une excuse** dans une ville ouverte (`openness` ≥ 0,25) : au premier manquement à une coutume *mal vue* ou *mise au ban*, on le reprend, on ne le juge pas encore. L'excuse ne vaut ni pour ce qui est puni, ni pour l'impensable, ni deux fois.
- **Le rang protège**, là où la loi a déjà un privilège (`privilege` de V4-47) : la même règle, sans rien y ajouter.

**Les pratiques que la loi juge déjà.** Pour les neuf délits de V4-47 (meurtre, coups, vol, fraude, contrebande, sacrilège, magie en public, évasion, union hors de l'usage), le jugement **se lit sur la loi**, il ne se recalcule pas : « toléré » rend *admis* ou *mal vu* selon les valeurs, toute peine rend *puni*. Pour les huit usages de l'intime, il se lit sur `usagesDeLIntime`. Une pratique n'a jamais deux calculs.

### 1.4 Les pratiques

Liste fermée, à valider par l'auteur. Cinquante pratiques en sept familles, plus les huit usages de l'intime, repris tels quels. La colonne « pèse » nomme les valeurs qui comptent le plus, avec leur sens : `+` rend la pratique plus rejetée, `−` plus admise. Les nombres sont réglés par V4-270 au banc.

**Le sang et la force** (les actes de Dwarf Fortress)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `kill_kin` | tuer l'un des siens | | loi : `murder` |
| `kill_stranger` | tuer un étranger de passage | `openness +`, `law +`, `warlike −` | |
| `kill_yielding` | tuer un ennemi qui se rend | `oath +`, `concord +`, `warlike −` | |
| `blood_feud` | se venger soi-même d'un mort (la vendetta) | `law +`, `concord +`, `kinship −` | |
| `duel` | vider une querelle par les armes | `law +`, `concord +`, `rank −`, `warlike −` | |
| `torture_truth` | faire parler par la douleur | `candour −`, `freedom +`, `law −` | |
| `torture_show` | supplicier en public | `concord +`, `freedom +`, `rank −` | |
| `strike` | frapper quelqu'un | | loi : `assault` |
| `bear_arms` | porter une arme en ville | `concord +`, `law +`, `warlike −`, `freedom −` | |
| `enslave` | tenir quelqu'un en servitude | | la servitude de la ville (§13.6 de l'histoire) |
| `trophies` | garder un trophée pris sur un corps | `ancestors +`, `purity +`, `warlike −` | |
| `kill_beast` | tuer une bête sans besoin | `nature +` | |
| `fell_tree` | abattre un arbre vif | `nature +` (ne monte que chez un peuple à `nature` ≥ 0,6) | |

**Le bien et la parole**

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `steal` | voler | | loi : `theft` |
| `trespass` | entrer chez quelqu'un sans y être invité | `law +`, `kinship +`, `mutual_aid −` | |
| `vandalise` | saccager | `craft +`, `law +` | |
| `break_oath` | manquer à un serment | `oath +`, `piety +`, `law +` | nouveau délit `perjury` |
| `betray` | trahir les siens | `oath +`, `kinship +` | |
| `lie_kin` | mentir à l'un des siens | `candour +`, `oath +` | |
| `lie_stranger` | mentir à un étranger | `candour +`, `openness +`, `commerce +` | |
| `haggle` | marchander | `commerce −`, `candour +`, `decorum +` | |
| `usury` | prêter à intérêt | `piety +`, `mutual_aid +`, `commerce −` | |
| `beg` | mendier | `labour +`, `rank +`, `mutual_aid −` | |
| `foreign_tongue` | parler en public une langue que les gens d'ici ne comprennent pas | `openness −`, `concord +` | §1.10 |
| `blaspheme` | parler contre les dieux | | loi : `sacrilege` |
| `magic_in_public` | lancer un sort devant tout le monde | | loi : `public_magic` |

**Le corps et le vêtement** (à nous)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `nude_bathing` | être nu aux bains, à la rivière, à l'étuve | `modesty −`, `purity −` (se laver est un devoir), `decorum +` | |
| `public_nudity` | aller nu ou presque dans la rue | `modesty −`, `decorum +`, `piety +`, climat froid `+` | nouveau délit `indecency` |
| `bare_head` | aller tête nue | `modesty −`, `piety +`, `decorum +` (peut être *dû* de se couvrir) | |
| `veiled_face` | cacher son visage | `candour +`, `openness +`, `modesty +` (peut être *dû* là où le corps se couvre tout à fait) | |
| `body_marks` | porter des tatouages, des scarifications, des peintures | `purity +`, `decorum +`, `craft −`, `ancestors −` | |

**L'intime** (V4-49, repris tel quel)

Les huit usages de `usagesDeLIntime` : le couple, qui arrange les unions, l'accueil des amours de même genre, la pudeur, la place du plaisir, la séparation, le statut des enfants nés hors union, le travail du sexe. Ils gardent leurs mots, leur code et leurs garde-fous (§1.13). Un seul changement : l'usage **`modesty` se lit désormais sur la valeur `modesty`** au lieu d'être déduit de la piété et du plaisir, avec les mêmes trois mots (stricte, réservée, ouverte). Dans un monde sans valeurs nouvelles, il se déduit comme avant.

**La table** (à nous)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `forbidden_meat` | manger la bête interdite | `purity +`, `piety +`, `ancestors +` | la bête est un motif du peuple (§1.6) ; nouveau délit `forbidden_fare` |
| `drunkenness` | être ivre en public | `decorum +`, `purity +`, `merriment −` | la loi des commerces de l'ombre (§13.5 de l'histoire) l'emporte |
| `break_fast` | manger un jour de jeûne | `piety +`, `purity +`, `sacrifice +` | ne vaut que les jours de jeûne (§1.9) ; délit `forbidden_fare` |
| `eat_sapient` | manger un être pensant | `purity +`, `ancestors +` ; la trace « chair des morts » `−−` | peut être *impensable* ; peut être *dû* (les siens, en rite funéraire) |
| `refuse_shared_meal` | refuser le repas offert | `mutual_aid +`, `openness +`, `decorum +` | |

**Les morts** (à nous, §1.11)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `bury` | mettre ses morts en terre | | une seule des quatre manières est *due*, |
| `burn` | les brûler | | tirée par peuple et penchée par le milieu |
| `expose` | les exposer : au ciel, à la mer, aux bêtes | | (bois rare, sol gelé, côte) ; les trois |
| `keep_home` | les garder chez soi : os, cendres, masque | `ancestors −−` | autres se jugent d'après elle |
| `touch_dead` | toucher un corps sans être de ceux qui le peuvent | `purity +`, `ancestors +` | |
| `disturb_dead` | ouvrir une tombe, déplacer des restes | `ancestors +`, `piety +`, `knowledge −` | nouveau délit `outrage_to_dead` |
| `raise_dead` | rappeler un mort à la vie | `ancestors +` (les morts ont leur place), `piety ±` selon la foi, `knowledge −` | |
| `speak_with_dead` | faire parler un mort | `ancestors −` (on les consulte), `purity +` | |
| `animate_dead` | relever un corps sans âme | `ancestors +`, `purity +`, `piety +`, `knowledge −` | délit `outrage_to_dead` |

**L'hôte et le sang versé** (à nous)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `refuse_shelter` | refuser le toit à l'étranger qui le demande | `mutual_aid +`, `sacrifice +`, milieu rude `+` (désert, montagne, grand froid), `openness +` | |
| `harm_guest` | nuire à son hôte ou à qui vous reçoit | `oath +`, `mutual_aid +` | nouveau délit `breach_of_hospitality` |
| `blood_price` | payer le prix du sang au lieu de subir la peine | `law +`, `commerce −`, `kinship −` | quand il est *admis*, la loi propose l'amende à la famille au lieu de la geôle |

**Le temps** (à nous)

| Clé | Pratique | Pèse | Se lit ailleurs |
|---|---|---|---|
| `work_on_rest_day` | travailler ou vendre un jour chômé | `piety +`, `law +`, `labour −`, `commerce −` | ne vaut que ces jours-là (§1.9) |
| `skip_feast` | se tenir à l'écart d'une fête | `concord +`, `merriment +`, `freedom −` | |

**Cinq délits de plus**, ajoutés à la fin de `DELITS` : `indecency` (la tenue), `perjury` (le parjure), `forbidden_fare` (la table), `outrage_to_dead` (l'outrage aux morts), `breach_of_hospitality` (l'hospitalité rompue). Chacun n'existe dans une ville que si une pratique qui y mène y est jugée *punie* ; ailleurs il est « toléré », et la page de la ville ne le montre pas.

**Ce qu'on ne prend pas de Dwarf Fortress** : *torturer par plaisir* (personne ne le tient pour une coutume ; c'est le fait d'une personne, pas d'une société) et *tuer une plante*, gardé seulement sous la forme de l'arbre vif.

### 1.5 L'écart entre deux sociétés

Chez Dwarf Fortress, les guerres naissent des écarts d'éthique : les elfes ne pardonnent pas le bois coupé, personne ne pardonne aux elfes de manger les vaincus. On reprend l'idée sans couche nouvelle.

`scandaleEntre(A, B)` compte les pratiques que A tient pour *punies* ou *impensables* et que B tient pour *admises* ou *dues*. C'est un nombre de 0 à une dizaine, déduit des valeurs des deux capitales.

| Ce qu'il touche | Comment | Où |
|---|---|---|
| La relation entre deux États voisins | elle s'use un peu plus vite à chaque scandale, au plus de moitié | `sim/politique.ts`, à côté de l'écart des mœurs |
| Les guerres | une cause de plus au journal : « ils brûlent leurs morts », « ils vont nus » ; le facteur existant (×0,6 à ×1,4) ne s'élargit pas | `sim/guerres.ts` |
| Une ville conquise | les trente ans de crainte (§14.3) durent autant qu'il y a de scandales, jusqu'à soixante | `sim/moeurs.ts` |
| Les minorités | la trace « lois contre une minorité » vise d'abord le peuple au plus grand scandale | `sim/reponses.ts` |
| Les migrants | ils choisissent, à distance égale, la ville au moindre scandale | `sim/population.ts` |

Ce sont cinq lectures de plus dans des couches qui existent : aucune couche nouvelle (§1.15).

### 1.6 Troisième étage : les formes culturelles

Ce qu'un peuple fait, et qu'on reconnaît. Tout est **tiré une fois par peuple à graine fixe** (`deriveSeed(graineDuMonde, "culture", peuple)`) ou **déduit de la ville** ; rien n'est gardé. Chaque liste est fermée et vit dans les données (`src/core/worldgen/culture/`, libellés dans `src/i18n/`).

**Les motifs.** Deux ou trois par peuple, parmi une quarantaine : le sel, le verre, les étoiles, le fer, le cerf, la source, la cendre, le miel, la corde, le vent, l'os, le pain, le masque, la cloche, le fleuve, l'if, le corbeau, la lampe, la laine, l'ambre, la pierre levée, la vague, le feu, la neige, la vigne, le cheval, l'abeille, le loup, la clé, le miroir, l'aiguille, la lune, le soleil, l'épi, le marteau, la coquille, la brume, le serpent, la tour, la main. Le tirage est penché par le berceau du peuple (une côte donne plutôt la vague, le sel, la coquille ; la montagne, la pierre levée et la neige) et par ses ressources (V4-40). Un motif se retrouve :
- dans le nom de ses fêtes (« la Nuit des Lampes ») et de ses enseignes ;
- dans **la bête ou la plante interdite** quand la pratique `forbidden_meat` y est jugée (le peuple du cerf ne mange pas de cerf) ;
- dans les parures de sa tenue et les marques du corps ;
- dans le symbole de ses cultes nés sur place (V4-52) et dans l'origine de ses artefacts (V4-51), qui lisent les motifs au lieu de tirer à vide.

C'est ce qui fait reconnaître un peuple au premier coup d'œil, et c'est repris de Caves of Qud (les domaines des sultans).

**La tenue.** Déduite, jamais tirée, de quatre choses : le climat du lieu (`milieu.ts`), la valeur `modesty`, la bienséance et le rang, la richesse de la ville. Elle se dit en quatre mots fermés :

| Ce qu'elle dit | Valeurs possibles |
|---|---|
| ce que le corps montre | nu · à peine vêtu · vêtu léger · couvert · couvert de la tête aux pieds |
| la tête | nue · coiffée · couverte · visage voilé |
| la parure | aucune · sobre · riche · marques du corps |
| la matière | celle que la ville a en abondance (laine, lin, cuir, fourrure, soie), lue sur V4-84 |

Le froid couvre tout le monde, quelle que soit la pudeur : un peuple au corps montré, par grand froid, va couvert dehors et nu à l'étuve. Une personne s'en écarte selon ses valeurs propres, son métier et sa condition (V4-48, la misère se voit). Les jours de fête, la tenue change d'un cran.

**Les fêtes** : §1.9.

**Les arts.** Un ou deux par peuple, composés de trois tirages dans des listes fermées : une forme (chant à répons, complainte, épopée dite, joute de vers, ronde, danse d'armes, danse masquée, polyphonie, tambours), un instrument (flûte, vielle, cor, harpe, tambour, cloches, voix seule) et une occasion (aux morts, aux noces, au travail, à la veillée, à la guerre). Le tirage est penché par les valeurs : un peuple à `eloquence` haute a une forme dite, un peuple à `warlike` haute une danse d'armes. Dwarf Fortress génère ses formes dans le détail (mètres, gammes) ; on n'en garde que ce qu'une phrase de récit peut montrer.

**Les rites de passage.** Quatre moments, une forme chacun, tirée par peuple :

| Moment | Formes possibles |
|---|---|
| la naissance | le nom donné au septième jour · le nom caché · l'enfant présenté aux ancêtres · l'arbre planté |
| la majorité | une épreuve · une veillée · une marque sur le corps · un premier voyage · un premier ouvrage montré |
| l'union | lue sur les usages de l'intime (V4-49) |
| la mort | lue sur les pratiques des morts (§1.11) |

L'âge de la majorité et les âges de la vie appartiennent à V4-280 ; ici, seule la forme du rite.

**Le rite d'hospitalité.** Un geste par peuple, tiré avec ses motifs : le pain et le sel, la coupe partagée, le bain offert, le feu partagé, l'échange des noms, le fil noué au poignet. Repris du rituel de l'eau de Caves of Qud. Ce qu'il ouvre est au §1.12.

**Le salut et l'adresse** appartiennent à V4-318 (le niveau de langue selon le rang), qui lit `rank` et `decorum`.

### 1.7 La fiche de singularité d'une ville

Reprise des villages de Caves of Qud : chaque ville est singulière à peu de frais. Chez nous rien n'est tiré à vide, tout se déduit de ce que les couches ont déjà fait. `singulariteDeLaVille(ville, resume)` rend cinq lignes au plus :

| Ligne | D'où elle vient |
|---|---|
| ce qu'on y mange | sa denrée la plus abondante (V4-84), et ce qu'on n'y mange pas (§1.4) |
| ce qu'on y sait faire | son institution la plus forte (V4-39) ou sa trace de savoir (V4-36) |
| ce qu'on y dit | un dicton né du fait le plus marquant de son histoire : un gabarit par genre de fait (siège, famine, crue, schisme, fondation…), une douzaine en tout |
| comment on y reçoit | le rite d'hospitalité de son peuple le plus nombreux, et le jugement de `refuse_shelter` |
| ce qu'on y fête en propre | sa trace « jour du souvenir », ou sa foire (V4-215) |

Une ligne dont la source manque ne s'écrit pas. Deux villes voisines du même peuple ont la même tenue et les mêmes fêtes de l'année ; elles diffèrent par ces cinq lignes.

### 1.8 Les portraits

Le nom qu'on donne à une société quand quelques valeurs et jugements passent ensemble un seuil. Déduit, jamais gardé ; calculé pour une ville, et pour un État sur sa capitale. Au plus deux portraits par ville, les plus nets d'abord. Les seuils sont exigeants exprès : le banc de V4-270 demande au moins un portrait par monde, et aucun porté par plus d'un tiers des États (à un État près depuis V5-64 : le pire de dix mondes passe le tiers au hasard des tirages).

Liste à valider par l'auteur. « Haut » veut dire au moins 0,5 ; « bas », au plus −0,5. *Réglé au banc (V4-270, lot 3) : 0,7 pour les mœurs et l'intime, 0,3 pour les valeurs nouvelles, qui s'écartent moins.*

| Portrait | Ce qui le fait |
|---|---|
| **naturiste** | `public_nudity` admise ou due, `modesty` haute, `pleasure` non suspect |
| **pudique** | `public_nudity` punie ou impensable, `bare_head` au moins mal vu, `modesty` basse |
| **ascète** | `drunkenness` punie ou impensable, des jours de jeûne, `merriment` basse, `piety` haute |
| **festive** | `merriment` haute, six fêtes ou plus dans l'année, `drunkenness` admise |
| **dévote** | `piety` haute, `blaspheme` punie, `work_on_rest_day` au moins mise au ban |
| **gens du serment** | `oath` haute, `break_oath` punie ou impensable, `candour` haute |
| **légiste** | `law` haute, `blood_feud` et `duel` punis, `concord` haute |
| **de la vendetta** | `kinship` haute, `blood_feud` admise ou due, `law` basse |
| **guerrière** | `warlike` haute, `duel` admis, `bear_arms` admis ou dû, un art d'armes |
| **paisible** | `warlike` basse, `bear_arms` puni, `concord` haute |
| **marchande** | `commerce` haute, `usury` admise, `openness` haute |
| **hospitalière** | `refuse_shelter` puni ou impensable, `harm_guest` impensable |
| **fermée** | `openness` basse, `foreign_tongue` au moins mise au ban, `kill_stranger` au plus mal vu |
| **gardienne de ses morts** | `ancestors` haute, `keep_home` due, `raise_dead` au moins mis au ban |
| **sans tombes** | `ancestors` basse, `expose` ou `burn` dû, `disturb_dead` au plus mal vu |
| **des bois** | `nature` haute, `fell_tree` au moins mis au ban, `kill_beast` mal vu |
| **bâtisseuse** | `craft` haute, `labour` haute, `vandalise` punie |
| **lettrée** | `knowledge` haute, `eloquence` haute, une institution de savoir |
| **des purs** | `purity` haute, `touch_dead` au moins mis au ban, `forbidden_meat` punie |
| **des égaux** | `rank` basse, `freedom` haute, `beg` admis |
| **mangeuse de morts** | `eat_sapient` admis ou dû |

Le portrait se dit en un mot épicène accolé au nom du lieu ou du peuple : « un pays naturiste », « une ville légiste ». Il sert de titre ; les coutumes qui le font restent ce que le jeu montre.

### 1.9 Le calendrier et les fêtes

`fetesDeLAnnee(peuple, ville, calendrier)` : une fonction pure qui rend les fêtes de l'année, avec leur jour dans le calendrier du monde (`worlds.calendar`). Quatre à sept par peuple, plus celles de la ville.

| Genre | Qui l'a | Sa date |
|---|---|---|
| fête de saison (semailles, moisson, jour le plus long, nuit la plus longue) | tous les peuples, deux à quatre | déduite du mois le plus froid du calendrier (`coldestMonth`) |
| jour des morts | `ancestors` ≥ 0 | tirée par peuple, plutôt à la saison froide |
| fête de la foi | une par religion tenue dans la ville (V4-52) | tirée par religion : la même partout où on la prie |
| jeûne | `purity` ou `piety` hautes | tiré par peuple, un à neuf jours |
| jeux, joutes ou concours | `rank` ou `warlike` hautes ; `craft` haute donne un concours d'ouvrages | tirée par peuple |
| fête à l'envers (masques, rangs renversés) | `merriment` haute et `rank` haute | tirée par peuple |
| jour chômé de la semaine | `piety` ou `law` ≥ 0,25 | un jour de la semaine du calendrier |
| jour du souvenir | la ville qui en porte la trace (V4-36) | le jour du fait, tiré à la graine du fait dans son année |
| foire | la ville qui en a une (V4-215) | celle que V4-215 lui donne déjà |
| jour d'assemblée ou de vote | posé par V4-276 | |

Chaque fête a un nom (une forme et un motif : « le Jeûne du Sel », « les Joutes du Cerf »), une durée, et **ce qu'on y fait**, pris dans une liste fermée de gestes : on chôme, on jeûne, on boit, on danse, on se masque, on se baigne, on visite ses morts, on joute, on tient marché, on allume des feux, on reçoit qui passe. C'est cette liste que le jeu lit (§1.12) : les échoppes fermées, la foule, l'ivresse admise ce jour-là, la tenue qui change, un lieu de plus ouvert.

Une fête écrite par le MJ dans le calendrier ou dans le bloc « Ville » l'emporte et s'ajoute (§1.14).

### 1.10 Les langues

Aujourd'hui une langue ne sert qu'à nommer. On pose qui comprend qui, sans rien garder de plus : tout se déduit du résumé.

- **Chaque peuple a sa langue**, celle de `langue.ts`. Un peuple né d'un autre (`parentId`) parle une langue fille : les deux se comprennent à demi.
- **La langue de commerce** d'une région est celle de l'État qui y fait le plus de négoce (lu sur `sim/economie.ts`) : c'est le « commun » de cette région. Deux régions éloignées n'ont pas le même.
- **La langue de cour** est celle du peuple qui règne, qui n'est pas toujours celui de la ville (une ville conquise).
- **La langue de culte** est celle de la ville où la religion est née (V4-52).

**Un réglage du monde**, `langues` (§1.14), à trois crans depuis l'audit du 31 décembre (`docs/audit/2026-12-31-langues.md`, ADR 0216) :
- *simples* (`simple`, par défaut) : tout le monde se comprend, comme aujourd'hui ; les langues ne font que colorer les noms et le récit.
- *comme dans les règles* (`rules`, V4-376) : les langues sont celles des règles, rien n'est inventé. Le commun se parle partout ; chaque espèce parle la sienne entre soi ; les langues rares restent rares (§1.10 ter).
- *nées du monde* (`peoples`) : le personnage parle la langue de son peuple d'origine, la langue de commerce de sa région de départ, et une langue de plus par langue de règles de sa fiche, à choisir parmi celles du monde. Les langues de règles liées à une espèce (l'elfique, le nain) deviennent des langues savantes, attachées au peuple le plus ancien de cette espèce. Dans l'histoire, ces langues vivent (§1.10 bis).

**Une seule mécanique pour les deux crans qui comptent.** Ce qu'une langue coûte, qui parle quoi en face, l'interprète, la conversation, la lecture : le même code. Seule change la source de la liste des langues, les règles ou le monde.

Ce qu'une langue qu'on ne parle pas coûte en ville, en réglage *par peuple* : le désavantage aux actions Influence et à qui « demande » quoi que ce soit, des prix du premier abord (pas de marchandage), les nouvelles et les coutumes apprises à moitié ; une langue fille ou la langue de commerce lèvent le désavantage sans tout rendre. Un interprète se paie à la journée (gages, V4-97 et V4-379). Apprendre une langue prend du temps de repos, d'autant moins qu'elle est parente d'une langue connue (choix maison : le SRD n'en dit rien). La pratique `foreign_tongue` dit ce que la ville pense d'entendre une autre langue chez elle.

En jeu depuis V4-375 : `src/core/worldgen/parlers.ts` dit qui comprend qui, `src/core/rules/langues.ts` ce que cela coûte ; les nombres maison sont dans le ticket. L'audit du 31 décembre 2026 (`docs/audit/2026-12-31-langues.md`) en a relevé les trous ; les trois sous-sections qui suivent les comblent.

#### 1.10 bis Les langues vivent dans l'histoire (cran *nées du monde*, V4-380 et V4-381)

Avant, une langue était son peuple, et rien ne bougeait en deux mille ans. On sépare les deux : **un peuple est une origine, une langue est ce qu'on parle à la maison**. Une ville conquise peut finir par parler la langue de qui la tient, selon ce que ce pouvoir fait des langues (§1.10 septies) ; un peuple peut perdre la sienne.

- **Ce qui est gardé** dans l'état de l'histoire : pour chaque ville, la part de ses gens dont chaque langue est celle du foyer (`parle[ville × langue]`) ; la liste des langues (au départ, une par peuple) ; le nombre de locuteurs de chacune juste avant le dernier pas ; la part de chaque peuple au dernier pas, sans laquelle rien ne dirait qui est arrivé depuis. Rien d'autre. Une ville morte garde ce qu'on y parlait à sa fin.
- **Le pas** : tous les vingt ans (`PAS_DES_LANGUES`), jamais chaque année. C'est une couche de plus du pas annuel (`COUCHES`), placée après toutes celles qu'elle lit, qui ne tourne qu'au cran *nées du monde* ; aux deux autres crans l'histoire est identique à l'octet près.
- **Qui arrive apporte sa langue** : la part d'un peuple qui grandit dans une ville y apporte la langue que ce peuple parle le plus dans le monde ; ce qui part s'en va au prorata.
- **L'attrait d'une langue dans une ville** est une somme de termes, tous lus sur des couches existantes (cinq ici, deux de plus au §1.10 septies) : sa part chez les gens d'ici ; `cour` (c'est la langue la plus parlée dans la capitale de l'État qui tient la ville) ; `commerce` (la part du négoce de la ville fait avec des villes où elle est première, `sim/economie.ts`) ; `culte` (la part des fidèles dont c'est la langue de rite, V4-52) ; `école` (la ville a le savoir `writing`, tenu dans cette langue, §8.3). Poids maison : 1, 0,3, 0,2, 0,15, 0,15.
- **La bascule** : à chaque pas, une part des locuteurs de chaque autre langue (0,08, choix maison) passe à la langue de plus fort attrait. Un facteur borné de 0,5 à 2 la freine ou la presse, lu sur les valeurs de la ville (§1.3) : `openness` presse, `ancestors` et `concord` freinent ; le jugement de `foreign_tongue` presse vers la langue des gens d'ici. Sous un centième de la ville, une langue s'y éteint.
- **La force d'une langue** se déduit, sans rien garder : ses locuteurs, plus les villes où elle est de cour, de commerce, de culte ou d'école. Quatre crans : `dominant` (première d'une région de commerce au moins et en hausse), `established`, `receding` (en baisse depuis le pas d'avant), `dead`. Hausse et baisse se lisent sur la part du monde qui la parle, à un centième près, pas sur le nombre de ses locuteurs : quand le monde se peuple, toutes les langues en gagnent.
- **Le journal** reçoit trois faits, chacun avec sa cause (le terme d'attrait le plus fort) : `language_shift` (la première langue d'une ville change), `language_born`, `language_died`.

**Naître** (V4-381). Deux portes, et pas d'autre :
- *une langue fille* : des villes dont la première langue n'a plus de chemin de route ouvert vers son foyer (la ville qui la parle le plus) depuis trois siècles parlent une langue nouvelle, fille de la première (`from`). Ses sons sont ceux de `langueFille` (`langue.ts`). Seule la terre relie : un sentier effacé, une guerre ou un blocus coupent, la mer ne compte pas ; une route rouverte efface les années de séparation.
- *un parler de port* : dans une ville de marché où deux langues tiennent chacune plus d'un tiers des gens depuis deux siècles, une langue naît des deux (`from` et `mix`) ; ses deux mères la comprennent à demi. Elle peut devenir la langue de commerce de sa région.

**Mourir.** Une langue que plus aucune ville ne parle est morte (`dead`, avec son année). Un scribe ne la rend plus que là où la foi d'ici s'y récite, ou dans une école. Elle reste : dans les livres des ruines des villes qui la parlaient à leur chute (`livresAnciens.ts`), dans le rite d'une foi née dans cette langue, et comme langue savante. Une langue de règles liée à une espèce s'attache à la langue **racine** du peuple le plus ancien de cette espèce, vivante ou morte.

**Bornes.** Au plus deux fois le nombre de peuples de la carte, et soixante-quatre langues. Les noms de villes et de personnes ne changent pas : la langue de nommage d'un peuple (V4-37) reste la sienne. Quand les places manquent, les marchés passent d'abord (deux siècles à parts égales sont si rares qu'un pays coupé leur prendrait toujours la place), puis le pays le plus peuplé. Un réglage mis en cours de partie vaut à partir de l'année suivante : chaque peuple part alors de sa langue.

**Ce que le banc doit dire** (invariants, sur dix graines d'Anteau, mille ans) : toute ville fondée a une première langue ; entre la moitié et le double de langues vivantes par rapport aux peuples ; au plus deux naissances par siècle ; au moins une langue `dominant` et une `receding` au présent. Coût visé : moins de 3 % du temps de l'histoire (4,4 % mesurés depuis V4-425, soit environ 90 ms), moins de 10 ko au résumé.

Sources : le poids de la cour, du négoce, du rite et de l'école dans le recul d'une langue est le constat courant de la sociolinguistique (le modèle d'Abrams et Strogatz, 2003, en donne la forme la plus simple : on passe à la langue qui a le plus de locuteurs et de prestige ; cité de mémoire, à relire avant de régler). Les poids, le pas, les trois siècles et les deux siècles sont **à nous**.

#### 1.10 ter Les langues des règles (cran *comme dans les règles*, V4-376)

- **La liste** est celle du SRD 5.2.1, en données : dix langues courantes (le commun, la langue des signes commune, draconique, nain, elfique, géant, gnome, gobelin, halfelin, orc) et neuf rares (abyssal, céleste, langue des profondeurs, druidique, infernal, primordial, sylvestre, argot des voleurs, commun des profondeurs). Chacune dit son espèce d'origine quand elle en a une.
- **Le jeu de règles de la partie peut en ajouter** (V4-420) : une fiche de type `language` dit son nom, si elle est rare, et l'espèce qui la parle. La liste est celle du SRD et ces fiches ; un jeu de règles qui n'hérite pas du SRD n'a que les siennes et le commun ; sans fiche de langue, les dix-neuf. La langue d'une espèce est copiée sur ses peuples à la création du monde (`cultures[].species.language`) et l'emporte sur celle du SRD. Sa clé commence par `regle:`.
- **Une ville** : le commun est sa langue de commerce et de cour ; la langue de ses gens est celle de l'espèce la plus nombreuse si elle en a une, sinon le commun ; les autres espèces qui y comptent ajoutent la leur.
- **Une personne** parle le commun et la langue de son espèce ; une créature, ce que dit sa ligne « Langues » (V4-183, inchangé).
- **Le personnage** parle les langues de sa fiche. Rien ne se tire.
- **Ce que le commun permet** : tout (aucun désavantage, on marchande), sauf dans un hameau sans route d'une autre espèce, où l'on ne vous comprend qu'à demi. **Ce que la langue des gens d'ici ajoute** : on entend la voix du marché quand elle se tient dans cette langue (§9.2), et une confidence demande un cran de confiance de moins. Choix maison : le SRD ne dit rien de ce que fait une langue hors de la magie.
- **En jeu depuis V4-376** : `src/core/rules/languesDesRegles.ts` (la liste, lue dans `data/srd/langues-2024.json`), `src/core/worldgen/parlersDesRegles.ts` (la ville). Un hameau : moins de 200 âmes ; une espèce compte à partir d'un vingtième des gens.
- **Les langues rares** n'arrivent que par une créature, un livre, une inscription ou une aptitude (V4-383).

#### 1.10 quater Qui parle quoi, en face (les deux crans, V4-377 à V4-379)

- **Chaque personne a ses langues**, déduites à graine fixe, jamais gardées : celle du foyer (son peuple, ou son espèce) ; celle de commerce pour les métiers de la route et du comptoir (toujours) et une personne sur quatre dans une ville de mille âmes ; celle de cour pour qui tient une charge ; celle de rite pour le clergé ; celle des gens d'ici, à demi au moins, pour qui vient d'ailleurs. Une ligne « Langues » écrite sur sa fiche l'emporte.
- **Deux échelles** : face à une personne nommée (un test social, une conversation, un comptoir), c'est elle qui compte (`comprisDe`) ; face à la foule (coutumes, nouvelles, bruits), c'est la ville (`comprisIci`).
- **La conversation** : sans langue commune, aucun sujet ne passe ; restent les gestes sans mots d'une liste fermée (acheter au prix affiché, montrer, payer, saluer, désigner une direction). À demi, les sujets publics passent, pas les confidences. Ce qu'une personne dit dans une langue que le personnage ne comprend pas **n'est envoyé ni au récit ni à l'écran** (règle 5) : le moteur dit seulement qu'elle a parlé, et dans quelle langue.
- **L'interprète est une personne** d'ici qui parle les deux langues, engagée aux gages (V4-97). Elle appartient à un groupe (§2) : quand le sujet touche l'intérêt de son groupe, sa traduction prend le biais de ce groupe (§9.4), et le personnage peut s'en apercevoir (Perspicacité passive contre sa Tromperie, lancée par le moteur). Devant elle, pas de confidence. Un compagnon qui parle la langue traduit sans biais, et les confidences passent.
- **En jeu depuis V4-377** : `src/core/rules/languesDUnePersonne.ts`.
- **En jeu depuis V4-378** : `src/core/rules/barriereDeLaLangue.ts` ; sans langue commune, rien ne se tire de ce que la personne aurait dit.
- **En jeu depuis V4-379** : `traducteurDe` (`src/core/rules/langues.ts`) et `src/core/rules/traduction.ts`. Là où l'on n'entend aucune langue que le personnage parle, personne ne peut lui servir d'interprète.
- **À mi-chemin** de l'étude d'une langue, on la comprend à demi. Deux langues sœurs se comprennent à demi, comme mère et fille.


#### 1.10 quinquies Lire, et les langues qu'on ne parle pas à tout le monde (V4-383)

- **Une inscription a une langue.** Qui ne la lit pas n'en apprend que la langue : le reste ne quitte pas le serveur. On la recopie, et un scribe rend la copie. Une énigme garde toujours un autre chemin que la lecture.
- **L'argot des voleurs** fait lire les marques qui mènent à une porte, et vaut un cran de confiance auprès de qui vit d'un trafic ou d'un vice (§6). **Le druidique** fait lire les marques des chemins : un danger qu'on évite, une source. **La langue des signes** dit sans bruit à qui la connaît : personne d'autre n'entend, personne ne dénonce (§9).
- Aucun sort ne donne une langue secrète. Au réglage simple, rien de tout cela n'existe.
- **En jeu depuis V4-383** : `src/core/rules/inscriptions.ts`, `src/core/rules/languesSecretes.ts`.

#### 1.10 sexies Les langues au wiki (V4-382)

- **Une langue entendue a sa page**, née à la première venue dans une ville où on la parle ; une langue jamais entendue n'en a pas, et aucune page ne la nomme (« une autre langue »).
- **Ce que la page garde** : la langue, et le jour où on l'a entendue dans chaque ville. **Ce qu'elle relit dans le monde** à chaque ouverture : ce que la langue devient, sa mère et ses filles si on les a entendues, ce qu'elle est dans chacune de ces villes, et les années où ces villes l'ont prise ou quittée.
- Au réglage des règles, la page dit l'espèce d'où vient la langue, et n'a pas d'histoire. Au réglage simple, aucune page.
- **La page d'une ville** dit les langues qu'on y a entendues, avec la part de chacune en dixièmes, dite en mots.
- **En jeu depuis V4-382** : `src/core/worldgen/history/pageDUneLangue.ts`, `src/server/services/pagesDesLangues.ts`.

#### 1.10 septies Le pouvoir, la résistance et le rayonnement (cran *nées du monde*, V4-425)

Demandé par l'auteur le 31 décembre 2026 : conquérir une ville ne suffit pas à en changer la langue. Cela dépend de l'approche du conquérant, de ce que les gens en font, et de l'éclat des langues au-delà des frontières. Code : `sim/politiqueDesLangues.ts`, lu par la couche des langues, au même pas de vingt ans et sans dé.

**L'approche de qui gouverne.** Dès qu'un vingtième de ses gens parle autre chose que sa cour, un État a une politique des langues, relue à chaque pas sur sa capitale :

| Politique | Ce que dit la loi | Poids de la cour |
|---|---|---|
| `recognized` | chacun plaide, paie et enseigne dans sa langue | × 0,3 |
| `tolerated` (le défaut, non gardé) | rien | × 1 |
| `official` | lois, contrats et impôts dans la seule langue de la cour | × 2 |
| `forbidden` | rien d'autre en public, à l'école ni par écrit | × 2,7 |

L'envie d'une seule langue = poigne (§2.5) + 0,4 × `law` − 0,7 × `openness` − 0,3 × `concord` ± 0,25 (un tribunal ou des lois d'exception ; la paix des cultes) − ce que coûte le nombre : on n'impose pas sa langue à plus de gens que les siens, à moins de les tenir. Seuils : 0,2, 0,6, 0,95, avec 0,08 de tenue pour qu'une loi ne suive pas chaque frémissement. Le journal dit chaque changement (`language_law`).

**La résistance.** Interdite, une langue n'a plus pour elle ni négoce, ni école, ni éclat ; il lui reste la maison et le temple. Un noyau de fidèles ne change pas de langue : un cinquième de la ville, de 5 à 50 % selon ce qu'on y tient aux ancêtres (`ancestors`) et à la famille (`kinship`) ; faute d'école et d'écrit, il s'amenuise en quatre siècles. Quand le pouvoir change ou que la loi tombe, une langue cachée soixante ans au moins **revient** au grand jour (`language_revived`) et garde un siècle d'élan (0,3 d'attrait).

**Le rayonnement.** L'éclat d'une langue est la moyenne de trois parts, chacune rapportée à celle de la langue qui en a le plus : le négoce, les écoles, les fidèles. Il pèse jusqu'à 0,3 là où quelqu'un l'apporte, et compte aussi pour la langue des gens d'ici, qui en résiste mieux. Une langue qui a pour elle 0,4 d'attrait sans compter ses locuteurs (la cour, le négoce, le rite, l'école, l'éclat) gagne deux centièmes de la ville à chaque pas : une élite l'apprend, un cinquième des gens au plus tant qu'elle n'est pas la plus forte. Elle entre donc sans conquête ; et un conquérant peut prendre la langue des vaincus.

**En jeu.** La page de la ville porte la politique (`languages.policy`). Sous l'interdit, tout le monde parle celle de la cour en public ; la langue des gens d'ici devient ce qui se dit à voix basse : la parler vaut un cran de confiance, comme la langue des siens au cran des règles (§1.10 ter). Langue officielle : chacun l'entend à demi. À l'arrivée, un fait dit la loi.

Tous les nombres sont des choix maison. Aucune autre couche ne lit les langues : un interdit ne nourrit pas encore les révoltes.

Qui contrôle la parole, ce qu'on a le droit de dire et l'écrit appartiennent à V4-287 et V4-284 : cette section ne pose que la compréhension.

### 1.11 La mort

- **La manière due.** Chaque peuple tient une des quatre pour due (`bury`, `burn`, `expose`, `keep_home`), tirée et penchée par le milieu : peu de bois ou sol gelé écartent le bûcher et la fosse, la côte donne la mer, `ancestors` haute donne les morts gardés chez soi. Les trois autres se jugent d'après elle et d'après `purity`. Une ville de plusieurs peuples a un cimetière et un bûcher.
- **Les lieux qui en naissent** : un champ des morts, un bûcher et son columbarium, une tour ou une grève d'exposition, un autel des ancêtres dans chaque maison. Ils existent dans la ville comme les lieux du vice aujourd'hui (`lieuxDuVice.ts`) : déduits, matérialisés à la découverte.
- **Le deuil** : une durée (de neuf jours à un an, tirée par peuple, plus longue avec `ancestors` et `kinship`) et un signe (une couleur, la tête rasée, la tête couverte, un fil). Une personne en deuil porte le signe et se tient à l'écart des fêtes : un fait que la tenue et le récit montrent, et que V4-273 lira dans le fil de vie.
- **Le culte des ancêtres** : avec `ancestors` haute, le jour des morts, l'autel, et le jugement de `speak_with_dead` (on les consulte) et de `disturb_dead`.
- **Dans un monde où l'on relève les morts.** Trois conséquences, toutes déduites :
  - *Ce qu'on en pense* : `raise_dead` se juge. Là où les morts ont leur place (`ancestors` haute), rappeler quelqu'un est une violence faite au mort ; là où ils sont partis, c'est un soin comme un autre, réservé à qui peut le payer (gages des sorts, V4-97).
  - *Ce qui reste à relever* : la manière due décide s'il y a un corps. En terre ou gardé chez soi, oui ; brûlé ou exposé, il n'y a plus de corps après les funérailles, et seuls les sorts qui s'en passent restent possibles. Le délai des funérailles (un à neuf jours, tiré par peuple) est donc un compte à rebours, que la mort datée de V4-175 sait déjà lire.
  - *Ce qu'on fait pour l'empêcher ou le permettre* : un peuple qui craint les corps relevés sans âme (`animate_dead` impensable) brûle ou lie ses morts, et le dit ; c'est un penchant de plus vers `burn`.
- **Les morts qui votent ou qui règnent** (un ancêtre consulté, un prince relevé) sont un cas de régime : V4-276.

### 1.12 Ce qu'on en voit en jeu

C'est le périmètre de V4-271. La règle : **une coutume qu'on ne peut ni voir ni enfreindre n'entre pas dans le jeu**. Chaque famille a ses canaux, et aucune ne se montre en nombre.

**Les canaux, pour toutes.**

| Canal | Ce qu'il porte | Déjà là |
|---|---|---|
| Le récit et la plume | trois coutumes marquantes de la ville au plus, la fête du jour, la tenue des présents ; réservé au MJ quand c'est un secret | la phrase des mœurs et des usages (§14.5, §29.5 de l'histoire) ; les faits de scène de la plume (thème 15) |
| « Demander les coutumes » | les quatre coutumes les plus marquantes, plus celles auxquelles le personnage manque en ce moment ; une seconde demande donne le reste, et les fêtes à venir | l'action existe pour les usages |
| La page de la ville | les coutumes apprises (`custom:<pratique>`, comme `custom:<usage>` aujourd'hui), les fêtes connues, la fiche de singularité apprise ligne à ligne | les usages et les lois apprises |
| Le bloc « Ville » du MJ | tout : valeurs en puces, coutumes groupées par cran, portraits, fêtes de l'année, tenue, fiche de singularité | les puces des mœurs (esquisse B de V4-35) |
| La loi | les délits de coutume, avec les autres | `loiDeLaVille`, `reputation/justice.ts` |
| Les événements de la ville | une fête qui s'ouvre, des funérailles, une étrangère mise à l'amende pour sa tenue, un parjure chassé | `events.ts`, `cityWeeks.ts` |

**Ce qu'on voit, famille par famille.**

| Famille | Ce que portent ou font les présents | Les lieux qui existent | Ce qui arrive à qui y manque |
|---|---|---|---|
| Le corps et le vêtement | la tenue de chacun, dite par le récit ; une personne peu vêtue ou voilée selon la ville | des bains ou une étuve là où `nude_bathing` est admis ; une grève, une place où l'on va nu | regards, premier abord plus froid, renom entamé, ou le délit `indecency` |
| L'intime | ce que V4-49 montre déjà | la maison close selon son usage | ce que V4-49 fait déjà |
| La table | ce que l'ardoise propose et ne propose pas (V4-80 : la bête interdite n'est sur aucune carte) ; personne ne boit là où l'ivresse est punie | une taverne, ou une maison de thé ; pas de débit de boisson dans une ville ascète | le refus de servir, le scandale, ou `forbidden_fare` |
| Les morts | le signe du deuil ; un convoi, un bûcher | champ des morts, columbarium, tour d'exposition, autels | l'effroi, ou `outrage_to_dead` |
| L'hôte | le rite d'accueil, offert ou non | une maison des hôtes là où le toit est dû | le renom perdu auprès de tout le peuple, ou `breach_of_hospitality` |
| La parole et le serment | on jure sur le motif du peuple ; on marchande ou non | | un parjure n'obtient plus ni crédit ni quête ; `perjury` |
| Le sang et la force | les armes portées ou laissées à la porte ; un duel sur la place | un champ clos ; un râtelier à l'entrée de la ville | l'arme confisquée, l'amende ; ou rien, là où tout le monde est armé |
| Le temps | les échoppes fermées un jour chômé ; la foule un jour de fête | la place de la fête | l'amende, ou des regards |

**La tenue du personnage.** Pour juger le corps et le vêtement, le moteur doit savoir comment le personnage se montre. Quatre faits, déduits de son équipement et d'un seul choix : *ce que le corps montre* (nu, peu vêtu, vêtu, couvert), *la tête* (nue, couverte, visage caché), *les armes* (aucune en vue, au côté, à la main), *les marques* (lues sur ses traits, V4-31). Le choix est un geste, « Changer de tenue », avec les tenues qu'il possède ; par défaut il est vêtu comme l'était son équipement. Aucune tenue n'est gardée ailleurs que dans son équipement. Les personnes calculées ont la tenue de leur ville, à leur écart près.

**Le manquement.** `suiteDuManquement(coutume, personne, ville)`, sur le modèle de `suiteDUneLiaison` : rien, des regards, un scandale, la peine. Le moteur ne juge que **ce qu'il sait sans IA** :

| Ce que le moteur sait | La coutume jugée |
|---|---|
| la tenue du personnage en entrant dans un lieu public | `public_nudity`, `bare_head`, `veiled_face`, `body_marks`, `bear_arms`, et *se baigner vêtu* là où `nude_bathing` est dû |
| ce qu'il commande ou mange, son état d'ivresse (l'état existe : afflictions, V4-94) | `forbidden_meat`, `drunkenness`, `break_fast`, `refuse_shared_meal` |
| ses sorts lancés en public | `magic_in_public`, `raise_dead`, `speak_with_dead`, `animate_dead` |
| ses gestes de combat et leurs suites | `kill_stranger`, `kill_yielding`, `duel`, `trophies`, `strike` |
| ses achats et ses ventes un jour chômé | `work_on_rest_day` |
| une quête acceptée puis abandonnée, une dette non payée, un serment prêté en jeu | `break_oath` |
| le rite d'hospitalité accepté, puis un vol, un coup ou un mensonge prouvé chez l'hôte | `harm_guest` |
| la langue qu'il parle (réglage *par peuple*) | `foreign_tongue` |
| ce qu'il fouille | `disturb_dead`, `trespass` |

Les suites passent par ce qui existe : le premier abord (`premierAbord`), le renom et ses hauts faits (`specs/reputation.md`, un genre de fait de plus : le scandale de coutume), la justice (`reputation/justice.ts`). **Avant la peine, on prévient** : la ligne de résultat du tour (ADR 0146) dit ce que les gens regardent, et l'excuse de l'étranger (§1.3) laisse une chance. Le résultat se lit avant le récit, comme pour tout jet.

**Le rite d'hospitalité, en jeu.** Offert par qui reçoit le personnage, quand le toit est admis ou dû et que le premier abord n'est pas hostile. L'accepter pose un *lien d'hôte* avec cette personne : elle ne lui nuira pas et ne le livrera pas tant qu'il tient, l'amitié ne descend pas sous un plancher, et la maison lui est ouverte. Le rompre (`harm_guest`) coûte le lien, et le renom auprès de tout le peuple, pas de la seule ville. Le refuser est un manquement (`refuse_shared_meal`). V4-275 s'en sert pour ouvrir l'échange d'un savoir. Le lien est un fait de relation comme les autres (bloc relations), pas une donnée nouvelle.

**Les formes de l'interface** (`specs/grammaire-des-mecaniques.md`). Rien de propre pour la plupart : *le moteur applique, le journal le dit*. « Changer de tenue » est une **rangée d'action** (un verbe et un choix déplié). Le rite d'hospitalité est une **demande** (« Partager le pain et le sel » / « Passer »). Le reste est de la lecture : page de la ville, bloc « Ville ». Tout écran nouveau passe par des esquisses dans V4-271.

**Le jeu sans IA.** Tous ces faits sont des faits typés pour la plume du moteur (thème 15) : la tenue d'un présent, la fête du jour, les regards. Aucun ne demande un modèle.

**Ce que la personne qui joue peut y faire**, et la symétrie avec les PNJ :
- *observer et demander* : apprendre les coutumes avant d'y manquer ;
- *se conformer* : changer de tenue, laisser ses armes, jeûner, chômer ;
- *y manquer*, en connaissance de cause ou non, et en porter les suites ;
- *s'en servir* : le rite d'hospitalité, le prix du sang pour éviter la geôle, la fête pour passer dans la foule, le duel pour vider une querelle sans la garde, un concours ou une joute pour le renom ;
- *les changer*, quand il tient une charge : c'est une loi (V4-276, V4-298).
- **Les PNJ font de même** : une personne venue d'ailleurs garde les valeurs de sa ville d'origine (elle les recalcule de là-bas), y manque ici, se fait reprendre ou mettre à l'amende, s'adapte ou s'en va. Les événements de la ville le montrent, et V4-273 en fait un fil de vie.

**Précisions (V4-271).** Un seul manquement se relève par tour, le plus grave, et une seule fois par jour. Une tenue ou une arme se prévient une heure avant la peine ; un geste ne se prévient pas. Une pratique « punie » sans délit dans la loi fait scandale, sans garde. À l'étuve, seul le bain juge. Les échoppes ferment un jour chômé là où vendre est au moins mis au ban ; ailleurs, on vend et cela se remarque. « Vaut pour tout l'État » (§1.14) reste à faire.

### 1.13 Les garde-fous

- **Adultes seulement**, comme en V4-49 : est adulte qui a atteint la maturité de son espèce **et** dix-huit ans ; quand l'âge n'est pas connu, la personne n'est pas adulte. Ce plancher n'est pas une valeur : il ne dérive pas, aucune coutume ne le déplace, aucun réglage non plus.
- **Rien de sexuel n'est mis en scène autour d'une personne mineure, quelle que soit la coutume.** Aucune pratique de la liste ne porte sur l'intimité d'une personne mineure, et la liste est fermée.
- **La nudité n'est pas le sexe**, et le moteur les tient séparés : `modesty` et `pleasure` sont deux valeurs, une ville naturiste peut tenir le plaisir pour une affaire privée. Dans une ville où l'on va nu, **la tenue n'est dite que pour les adultes** : le récit et la plume ne reçoivent aucun fait de tenue pour une personne mineure ou d'âge inconnu, au-delà de « un enfant ».
- **Le réglage des contenus matures coupe la mise en scène, jamais les faits.** Coupé : la ville est naturiste, le personnage y est remarqué s'il est vêtu, la loi punit ailleurs, et le récit le dit en une phrase sobre, sans décrire un corps. Les jugements, les peines et les portraits ne changent pas.
- **Les contenus durs** (supplice, chair des morts, servitude, corps relevés) suivent le réglage de violence de la partie, de la même manière : le fait reste, la description se retire.
- **Un portrait n'est pas un jugement de l'auteur ni du jeu** : « pudique » et « naturiste » sont deux façons de vivre ; aucun n'a de malus caché. Les seuls effets sont ceux des tables de cette section.

### 1.14 Le MJ garde la main, et les réglages

**Où cela s'écrit.** Dans le bloc « Ville », trois champs facultatifs du même bloc (aucune table, aucune migration : c'est le contenu d'un bloc) :
- des **coutumes écrites** : pour une pratique, le cran que le MJ veut ;
- des **fêtes écrites** : un nom, un jour, une durée, ce qu'on y fait ;
- un **portrait écrit**, ou « aucun ».

Ce qui est écrit l'emporte sur ce qui est calculé, partout : la loi, le manquement, le récit, la page de la ville. Les valeurs elles-mêmes se corrigent déjà dans le bloc (les mœurs en puces) ; les dix-huit nouvelles s'y ajoutent. Pour tout un peuple, le MJ écrit dans la capitale et coche « vaut pour tout l'État » : une seule écriture, lue par ses villes.

**Les réglages du monde**, à l'écran « Nouvelle partie » et dans les réglages en cours de partie :

| Réglage | Valeurs | Par défaut |
|---|---|---|
| `coutumes` | *discrètes* : le monde d'aujourd'hui (mœurs, usages de l'intime, loi de V4-47), rien de plus ne se juge · *vivantes* : tout ce que dit cette section | *discrètes* tant que V4-271 n'est pas éprouvé ; l'auteur décidera ensuite du défaut |
| `langues` | *simples* · *comme dans les règles* · *nées du monde* (§1.10) | *simples* |

Passer de *vivantes* à *discrètes* en cours de partie ne perd rien : rien n'était gardé.

### 1.15 Le poids, le budget et le gel

**Le gel (V4-261).** C'est une **extension de la couche `moeurs`**, permise : mêmes mouvements, même passe, même place dans `COUCHES`. Aucune couche nouvelle. Les cinq lectures du §1.5 sont des lectures de plus dans des couches qui existent. Les tirages nouveaux prennent leur propre graine (`graineDeLAnnee(graine, "moeurs", année + ":valeurs")`) : aucun tirage d'aujourd'hui ne se décale, et une histoire rejouée sans les valeurs nouvelles donne les mêmes mœurs qu'avant. Rien ne se code avant le banc de partie entière (V4-262).

**Ce qui se garde, et ce que cela pèse.** Estimations sur Anteau (681 villes, 2 000 ans), à mesurer par V4-270.

| Où | Aujourd'hui | Ce qu'on ajoute | Comment on le tient |
|---|---|---|---|
| Instantané (223 ko compressés) | dix valeurs par ville | dix-huit valeurs par ville, un octet chacune : environ 12 ko avant compression | rien de plus |
| Résumé (432 ko, cible 150) | dix valeurs par ville vivante, en dixièmes | **par peuple**, les dix-huit de son départ ; **par État**, les dix-huit de sa capitale ; **par ville**, seulement celles qui s'écartent de sa capitale de deux dixièmes ou plus | une douzaine de ko au plus : les villes d'un même État diffèrent de 0,07 en moyenne (§14.6 de l'histoire), donc presque toutes les valeurs d'une ville sont celles de sa capitale |
| Bloc « Ville » | `mores`, `intimates` | `values`, dix-huit entiers | facultatif |
| Tout le reste | | rien | déduit (règle 16) |

La cible de 150 ko du résumé est déjà dépassée trois fois : ce ticket ne la rattrape pas, il s'interdit seulement de l'aggraver de plus de 12 ko, et V4-285 (ranger à part) reste le remède.

**Le temps.** La couche `moeurs` coûte 371 ms aujourd'hui pour dix axes (budget écrit : 150 ms, à récrire par V4-264). Dix-huit axes de plus au même pas la tripleraient presque. Les valeurs nouvelles passent donc **tous les dix ans**, dix années d'un coup, au lieu de cinq : elles bougent lentement, et le coût ajouté est estimé à 330 ms sur toute l'histoire, payé une fois à la création du monde. Budget proposé pour la couche entière : 750 ms sur la machine de référence. S'il n'est pas tenu, le pas des valeurs nouvelles passe à vingt ans avant toute autre mesure.

**En jeu**, tout est calcul pur à la demande, sans requête de plus : les jugements d'une ville (cinquante sommes de quatre termes) se font à l'arrivée et se gardent en mémoire le temps de la scène. Aucun sondage, aucun abonnement, aucune écriture en base hors du bloc « Ville » quand le MJ y écrit.

**Le récit.** Trois coutumes, une fête et la tenue de deux présents au plus : une soixantaine de mots de plus dans ce qu'on donne à un modèle, à compter dans le cran de V4-17. Le canal est celui des usages de l'intime aujourd'hui ; V4-263 l'inscrit à la table des couches.

### 1.16 Deux exemples

**L'exemple simple : une ville qui chôme.** Hautebrume, ville de montagne d'un peuple pieux (`piety` 0,6, `law` 0,4, `commerce` −0,2). Le jour chômé est dû ; `work_on_rest_day` y est *mis au ban*. Ce que le jeu en fait : un jour sur sept, les échoppes sont fermées, l'ardoise de l'auberge est courte, la place est pleine à l'heure de l'office. Le personnage qui veut vendre ce jour-là trouve porte close ; s'il insiste auprès d'un colporteur, celui-ci refuse ou vend plus cher, en cachette. « Demander les coutumes » le lui aurait dit. Aucun portrait : une seule coutume nette ne fait pas un nom.

**L'exemple complexe : le pays naturiste**, déroulé de bout en bout.

1. **D'où il vient.** Le peuple des Saliers naît sur une côte chaude et humide. V4-272 penche son tirage : la chaleur tire `modesty` vers le corps montré (un tiers de l'amplitude au plus). Il tire `modesty` 0,5, `pleasure` 0,2, `piety` −0,3, `purity` 0,4, et ses motifs : le sel, la vague, la lampe. Rien n'est encore un portrait : à 0,5, aller nu dans la rue est *affaire privée*, aux bains c'est *admis*.
2. **Ce qui l'accuse.** Ses villes sont sur un archipel, peu reliées : l'isolement double l'inflexion (V4-40), et `modesty` monte par à-coups. Trois siècles plus tard, un État pieux du continent, au corps couvert, prend deux de ses îles. La crainte raidit (§14.3 de l'histoire) : face à l'occupant, les îles libres n'imitent pas, elles accusent leurs différences. `modesty` passe 0,8. La pureté, haute, fait du bain un devoir : `nude_bathing` devient *dû*.
3. **Ce que les jugements disent.** À Port-Salin : `public_nudity` *admise*, `nude_bathing` *dû*, `veiled_face` *mal vu* (on se méfie de qui se cache), `bare_head` *admis*, `body_marks` *admises* (des peintures au sel). Le plaisir, à 0,2, reste *affaire privée* : ce pays est nu, il n'est pas licencieux.
4. **Le portrait.** `public_nudity` admise, `modesty` haute, `pleasure` non suspect : **naturiste**. Le journal de l'histoire n'en dit rien de plus ; le nom se déduit le jour où on le lit.
5. **Ce qu'on y voit.** La tenue : *à peine vêtu*, tête nue, peintures de corps, parures de coquilles ; un manteau de laine les jours de vent. Les lieux : des bains à chaque quartier, une grève. Une fête : « le Bain des Lampes », la nuit la plus longue, où l'on se baigne aux flambeaux. Le rite d'accueil : le bain offert. La fiche de Port-Salin : on y mange du poisson salé, on y sait tirer le sel, on y dit « qui se couvre a froid ou a honte », on y reçoit par le bain, on y fête le départ de l'occupant.
6. **Ce qui arrive à l'étranger habillé.** Le personnage débarque en armure et cape. Rien n'est puni : être vêtu n'est pas un délit. Mais `veiled_face` est mal vu et le bain est dû. La ligne de résultat dit : « On te regarde : ici, on ne se couvre que par grand vent. » Le premier abord est un peu plus froid, sauf s'il ôte son casque. S'il accepte le bain offert par son hôte, le lien d'hôte se noue ; s'il le refuse, c'est un manquement, que l'excuse de l'étranger couvre une fois. S'il entre aux bains vêtu, on le renvoie à la porte. Réglage des contenus matures coupé : les mêmes faits, « ici les gens vont peu vêtus », et rien n'est décrit.
7. **Ce qui arrive à qui en sort.** Une Salière part pour Hautebrume, ville *pudique* (`public_nudity` *punie*, `bare_head` *mis au ban*). Elle garde les valeurs de son île. Si c'est le personnage, « Demander les coutumes » ou le premier garde le prévient ; s'il passe la porte peu vêtu, la loi de Hautebrume le met à l'amende pour `indecency`, et à la geôle la seconde fois. Si c'est une PNJ, l'événement de la ville le dit (« une étrangère mise à l'amende pour sa tenue »), et son fil de vie (V4-273) choisit selon ses valeurs propres : se couvrir et se taire, se couvrir et en garder un secret (elle va nue chez elle), ou repartir.
8. **Entre les deux pays.** `scandaleEntre` compte quatre pratiques : la nudité, la tête nue, le visage voilé, le bain. La relation s'use plus vite, la prochaine guerre porte au journal la cause « ils vont nus », et les deux îles occupées gardent soixante ans de crainte au lieu de trente.

### 1.17 Les sources

- **Dwarf Fortress.** Le wiki du jeu a refusé toute lecture directe le 30 décembre (trop de requêtes), à deux reprises. Ce qui a pu être recoupé par une recherche : l'ordre des jugements d'éthique (de *acceptable* à *unthinkable*, avec *required* au sommet), le fait que les écarts d'éthique décident des relations entre civilisations (le bois des elfes, la chair des vaincus), et la fourchette des valeurs personnelles qui ne se disent pas (de −10 à +10). **La liste des trente-trois valeurs et celle des actes jugés viennent de la mémoire de Fable** : à relire sur les pages « Personality trait », « Ethic » et « Entity token » avant de valider les listes, sans que cela bloque : une valeur mal nommée chez eux ne change rien chez nous.
- **Caves of Qud** : le wiki du jeu (« Village », « Water Ritual ») et Grinblat et Bucklew, « Subverting Historical Cause & Effect », 2017, cités par le ticket ; non relus ce jour.
- **Choix maison**, à discuter ligne à ligne : toutes les valeurs « à nous », la liste des pratiques au-delà des actes de Dwarf Fortress, les seuils des portraits, le pas de dix ans, l'excuse de l'étranger, l'apprentissage d'une langue.

---

## 2. Le pouvoir, les lois et la contestation (V4-276)

*Conception du 30 décembre 2026, ADR 0200 (proposée). Code : V4-277. Se lit après le §1 : cette section n'ajoute aucune valeur, elle lit les vingt-huit de `VALEURS` et le journal.*

### 2.1 Ce qui existe, et ce qui manque

| Sujet | Déjà là | Ce qui manque |
|---|---|---|
| Qui compose une ville | Cinq parts (`worldgen/societe.ts` : qui possède, travaille, prie, porte les armes, est à l'écart), dix institutions avec leur intérêt (V4-39), jusqu'à quatre groupes d'intérêt tirés des métiers avec leur satisfaction (bloc « Régime »), les fois (V4-52), les peuples et leurs parts, la part asservie (V4-219), les bandes | Un seul sens du mot *groupe*, et des sociétés qui ne sont pas à ordres |
| Le pouvoir | Sept agrégats par ville, dont la légitimité, l'emprise, la cohésion (`regime.ts`) ; quatre lois de succession et qui peut régner (V4-44) ; les traces « conseil de la ville », « pouvoir sans partage », « charte de franchises » ; la tutelle et le tribut | Qui fait la loi, qui a voix, qui est des nôtres, comment on désigne ; d'où vient la légitimité |
| Les lois | Sept politiques d'édit par famille de denrées (V4-87), les traces qui sont des lois (V4-36), huit formes de servitude (V4-219), quatre statuts du vice (V4-217), les interdits de V4-88, neuf délits et leurs peines (V4-47), cinq délits de coutume (§1.4) | Ce qu'une loi fait à chaque groupe ; qu'un groupe la réclame |
| Leurs effets | `EFFETS_DANS_L_HISTOIRE` : trois nombres par politique, pour tout l'État ; presque tout y coûte de la stabilité et de la richesse, sans source | Des gagnants et des perdants, et des effets sourcés |
| La contestation | Les révoltes et sécessions (`sim/revoltes.ts`), pondérées par le goût de la liberté et l'écart des mœurs ; les événements cachés sous un pouvoir dur (`vie-du-monde.md` §7.3) ; les migrations | Qu'on conteste *une loi*, par degrés, et que cela finisse de plusieurs façons |
| Qui juge | Les peines, le zèle et la corruption de la garde, le privilège du rang (V4-47) | Qui juge, selon quelle procédure, et qui y échappe |
| Les droits | Qui peut régner (V4-44), l'accueil des amours (V4-49), les lois contre une minorité (V4-36), le statut de la magie en trace (« école », « interdit ») | Une table qui les rassemble |

### 2.2 Les groupes

**Un groupe** : des gens d'une ville qui portent un même intérêt. Il a un **genre**, une **clé**, un **poids**, et une **organisation**. Rien n'en est gardé : `groupesDe(ville)` les déduit de ce que le présent porte déjà.

| Genre | D'où il se lit | Organisé quand |
|---|---|---|
| `class` | les cinq parts de `societe.ts` | une institution de cette classe vit dans la ville |
| `institution` | les institutions de la ville (V4-39) | toujours : c'est une organisation |
| `trade` | les groupes d'intérêt du bloc « Régime » (un métier) | une guilde de métiers vit dans la ville |
| `faith` | les fois de la ville (V4-52), quand elle en a plus d'une | elle est admise ; une foi persécutée est organisée en secret |
| `people` | les peuples de la ville et leurs parts, quand un peuple n'est pas celui qui règne | une trace « parents au loin », un quartier, une foi propre |
| `house` | les maisons de l'histoire et les familles calculées (V4-238, §23 de l'histoire) | toujours, par le sang |
| `age_set` | une classe d'âge, dans les formes de société qui en ont (§2.3) | toujours, par le rite de majorité (§1.6) |
| `bonded` | la part asservie | presque jamais ; la trace « résistance cachée » |
| `band` | une bande ou une compagnie qui tient un lien de la ville | toujours |
| `body` | un corps de plusieurs villes : posé par V4-278 | |

Trois mesures par groupe, d'après Weber (la richesse, le rang et le parti sont trois échelles distinctes ; cité de mémoire) :
- sa **bourse** : ce qu'il possède, lu sur la richesse de la ville et sa classe ;
- son **rang** : l'honneur qu'on lui fait, lu sur la valeur `rank` et sur les droits qu'il a (§2.6) ;
- son **organisation**, de 0 à 1 : sa capacité à agir ensemble, lue sur la colonne de droite.

Son **poids** dans une décision est sa part des gens, multipliée par ce que le régime écoute (§2.4) : la bourse là où l'on achète les charges, les armes là où qui combat vote, le nombre là où tout adulte a voix.

C'est ce sens que reprennent V4-273 (qui est aimé ou haï de quel groupe), V4-275 (quel groupe cherche quel fait) et V4-278 (les corps).

### 2.3 La forme de société

Une ville n'est pas toujours faite d'ordres. `formeDeSociete(ville)` lit sa forme sur ce qui existe, jamais sur un tirage : sa taille, ses valeurs, ses parts, sa servitude, ses institutions. Huit formes, fermées ; la première dont les conditions tiennent l'emporte, dans cet ordre.

| Forme | Ce qui la fait | Les groupes qui y portent les intérêts | Ce qui y tient lieu de loi |
|---|---|---|---|
| `bands` sans rangs | moins de 400 âmes ou un peuple sans ville, `rank` basse, `freedom` haute, aucune institution | les maisons ; personne ne commande | la coutume et la raillerie ; le prestige se gagne en donnant (`mutual_aid`) |
| `lineages` à rangs sans classes | `kinship` haute, `rank` moyenne, peu de possédants | les maisons et les classes d'âge | l'arbitrage entre maisons, le prix du sang |
| `castes` | `purity` haute, `kinship` haute, `rank` haute | les métiers hérités, rangés par pureté | la coutume ; le contact réglé |
| `slave` à esclaves | la part asservie passe un cinquième, sous une forme dure | qui possède, qui est tenu | la loi des maîtres |
| `temple` tenue par un temple | `piety` haute, un ordre religieux fort, une part « qui prie » large | le clergé, les fois | la loi révélée |
| `merchant` marchande | `commerce` haute, guildes fortes, ville riche | les guildes, les métiers, les maisons marchandes | la charte, le contrat |
| `scribal` tenue par des scribes | `law` haute, `knowledge` haute, emprise haute, une école | les charges, les lettrés | la loi écrite et l'examen |
| `orders` à ordres | tout le reste : c'est la société d'aujourd'hui | les cinq parts, telles quelles | la loi du prince et la coutume |

*Lot 1 de V4-277* : « haute » veut dire 0,4 pour les mœurs et 0,2 pour les valeurs nouvelles, qui bougent dans une bande plus étroite sur Anteau ; 0,5 pour la pureté et le rang d'une société de castes, qui doit rester rare. Une société de maisons qui n'en nomme aucune en a une par cent cinquante âmes, de deux à six.

**Ce que deviennent les cinq parts.** Elles restent la **mesure** : tout ce qui les lit (la richesse, la condition des gens, les institutions) continue de les lire. La forme dit seulement **quels groupes parlent** : dans une société de lignages, une loi ne lèse pas « qui travaille », elle lèse telle maison. Les cinq parts sont donc gardées comme un cas, la société à ordres, et comme une mesure partout.

**Une société qui change avec la saison** (une hiérarchie le temps d'une chasse, l'égalité le reste de l'an) n'est pas une forme de plus : c'est un peuple sans ville en forme `bands`, dont le chef n'existe que pendant ses passages (ci-dessous). La thèse vient de Graeber et Wengrow et reste discutée : choix maison.

**Ce que ce monde ajoute.** Une espèce à longue vie donne des aînés qui pèsent : son poids dans une assemblée suit l'âge (§2.6). La magie fait des mages un groupe, par leur école ou leur cercle (une institution). Des dieux présents donnent au clergé une légitimité que personne ne discute (§2.4, la source `faith`).

**Les peuples sans ville.** Pasteurs, chasseurs, gens de mer. Ils existent **comme les bandes** (V4-216), sans couche nouvelle : trois genres de plus à la fin de la liste des genres de bande, `herders`, `hunters`, `seafarers`. Un tel peuple a un identifiant, un territoire de liens, un effectif, une graine, les valeurs de son peuple d'origine, la forme `bands` ou `lineages`. Ses liens avec les villes sont ceux qu'une bande a déjà : le troc à son passage (une transhumance, V4-215), le tribut, la razzia (les pillards), le service armé (les compagnies). Il ne prend rien sur un lien tant qu'il troque. Seize au plus par monde, comptés à part des soixante-quatre bandes. **Limite dite** : il n'a pas de pays à lui, seulement des liens ; un vrai territoire attend la contrée de la V5 (V5-11).

### 2.4 Le régime, en axes

Un régime n'est pas un mot. C'est **dix axes fermés**, par État (lus à sa capitale) et par ville libre. Les mots (« monarchie », « république ») se déduisent, comme les portraits du §1.8.

| Axe | Clé | Valeurs | Gardé ? |
|---|---|---|---|
| Qui fait la loi | `lawmaker` | une personne · un conseil restreint · des représentants · l'assemblée de tous · la coutume · la loi révélée | oui |
| Qui a voix | `voice` | personne · les chefs de maison · qui possède · qui porte les armes · les initiés · tout adulte ; restreint ou non par le genre, le peuple, l'espèce (§2.6) | oui |
| Qui est des nôtres | `belonging` | le sang · le sol · le serment · la foi · l'espèce · l'achat | oui |
| Comment on désigne | `selection` | la naissance · l'élection · le sort · la cooptation · l'épreuve · l'achat de la charge · le choix des dieux | oui ; pour un trône, c'est la loi de succession de V4-44 |
| Le peuple vote-t-il les lois | `popular_vote` | jamais · sur demande du pouvoir · sur demande du peuple · en assemblée | oui |
| Les pouvoirs | `powers` | réunis en une main · deux mains · trois · quatre (juger, armer, lever l'impôt, tenir le culte) · émiettés entre des maisons | oui |
| Le mandat | `term` | à vie · à terme · révocable · impératif | oui |
| Ce qui le dit juste | `legitimacy_source` | la tradition · la loi · une personne · la foi · la force · le peuple | oui |
| L'échelle | `scale` | ville seule · ligue · royaume · empire | non : lu sur les tutelles et les pactes (V4-278) |
| L'emprise | `reach` | laisse faire · surveille · mobilise tout le monde | non : lu sur l'agrégat `grip` du bloc « Régime » |

Huit petits entiers par État sont **gardés**, parce qu'un régime dépend du chemin : deux États aux mêmes valeurs n'ont pas le même s'ils n'ont pas vécu les mêmes faits. La légitimité et l'emprise de ce ticket sont les agrégats qui existent ; on leur ajoute seulement une **source**.

**Le départ.** `regimeDeDepart(forme, valeurs)` : une table, pas un tirage. Une société `bands` commence par la coutume, les chefs de maison, le sang, sans vote ni mandat ; `orders` à `freedom` basse, par une personne, la naissance, la tradition ; `merchant`, par un conseil coopté de qui possède ; `temple`, par la loi révélée et le choix des dieux. Un écart d'un cran sur un axe, à la graine de l'État, évite que deux États de même forme soient jumeaux.

**Ce qui le déplace : des faits du journal, et rien d'autre.** Chaque ligne écrit un événement avec sa cause.

| Fait | Ce qu'il déplace | Source |
|---|---|---|
| une révolte gagnée, une contestation qui obtient une charte (§2.9) | `powers` monte d'un cran, ou `lawmaker` passe au conseil ou aux représentants ; `legitimacy_source` vers la loi | choix maison |
| une défaite, une longue guerre | `lawmaker` vers une personne, `powers` vers une main, `term` vers à vie | choix maison |
| le trésor vide sans rente (ni mine, ni tribut) et une guerre à payer | `lawmaker` vers des représentants : qui a besoin d'un impôt consenti convoque | inspiré de Tilly et de Levi, non relus : choix maison |
| une rente (mine, tribut, monopole d'État) qui remplit le trésor | l'inverse : le pouvoir se passe d'assemblée | idem |
| des gens en armes, une ville isolée, `mutual_aid` haute | l'assemblée de tous se garde | choix maison |
| un groupe qui sert à la guerre | `voice` s'élargit à qui porte les armes | choix maison |
| le trésor vide, et des riches sans voix | `voice` s'achète : il s'élargit à qui possède, `belonging` gagne l'achat | choix maison |
| une conquête | les axes du vainqueur s'imposent, ou ceux du vaincu sont tolérés, selon la trace « usages du vainqueur » | lit l'existant |
| une purge, une persécution | `voice` et `belonging` se resserrent : un peuple, une foi perdent leur voix | lit l'existant |
| un schisme, un tribunal de la foi | `lawmaker` vers la loi révélée, `legitimacy_source` vers la foi | lit l'existant |
| une puissance qui règne (V4-42) | une personne, par la force ou par elle-même | lit l'existant |
| la mort de la personne sur qui tout reposait (`legitimacy_source` : une personne) | une crise de succession, toujours | choix maison |

*Lot 4 de V4-277* : un seul fait déplace un régime dans l'année, le plus lourd, d'un seul axe ; un fait ordinaire attend vingt ans après le précédent, mais une charte arrachée, une révolte gagnée, une puissance qui s'assied ou la mort de qui portait tout n'attendent pas. La conquête attend les tutelles (V4-278) : un État conquis n'a plus de régime à déplacer.

**Les restes.** Un régime qui change laisse un vestige : un vieux conseil sans pouvoir, une charte qu'on invoque encore, un titre vide. Trois au plus par État (l'axe, son ancienne valeur, l'année), gardés. Un vestige se réveille : un groupe qui conteste s'en réclame, et sa demande en est plus légitime.

*Lot 1 de V4-277* : quand aucun des quatorze noms ne convient (un conseil de maîtres d'esclaves, des représentants élus sans trône), le régime n'a pas de mot, et l'on dit seulement qui fait la loi et qui a voix. L'écart d'un cran au départ ne touche que les axes qui ont des crans (le vote, le nombre de mains, le mandat), et un État sur deux environ.

**Ce que chaque axe change.**

| Ce qu'il change | Comment | Source |
|---|---|---|
| **Le nombre de mains qui doivent dire oui** (`lawmaker`, `powers`, `popular_vote`) | plus il y en a, moins une loi passe et moins elle se retire : la chance d'un édit et celle de son retrait sont divisées de même | inspiré de Tsebelis (les points de veto), non relu : choix maison |
| **Pour qui le pouvoir gouverne** (`voice`) | le poids d'un groupe dans le choix d'une loi est nul s'il n'a pas voix ; plus le cercle est étroit, plus les lois servent ce cercle et plus la corruption d'équilibre est haute | inspiré de Bueno de Mesquita (le sélectorat), non relu : choix maison |
| **Où va le grief** (`popular_vote`, `lawmaker`, `voice`) | un groupe qui a voix porte son grief au vote ou à l'assemblée avant la rue : l'échelle du §2.9 commence plus bas, et finit plus souvent par une loi retirée | choix maison |
| **La vitesse** (`lawmaker`) | une assemblée répond à une crise un à trois ans plus tard qu'une main seule ; une main seule voit ses crises de succession une fois et demie plus souvent | choix maison |
| **Ce qui blesse la légitimité** (`legitimacy_source`) | la tradition : une nouveauté, une usurpation ; la loi : une charte violée ; une personne : sa mort ; la foi : un schisme ; la force : une défaite ; le peuple : une famine, un vote perdu | d'après Weber, cité de mémoire : choix maison |
| **L'usage contre la lettre** (`reach`, corruption) | quand l'emprise est haute et que la lettre promet un vote, les formes sont **vidées** : le vote se tient, le résultat est connu. La voie légale est fermée, le grief passe sous terre, et la légitimité tombe d'un coup le jour où cela se sait | choix maison |

**Les noms.** `nomDuRegime(axes, forme, faits)` déduit un mot, jamais gardé :

| Nom | Axes | Ce qui le fait naître | Ce qui le fait tomber |
|---|---|---|---|
| royauté | une personne, naissance, tradition ou foi ; `powers` dit si elle est sans partage ou tenue par des états | le départ d'une société à ordres ; une conquête | une succession disputée, une défaite, un trésor vide |
| pouvoir des maisons (ce qu'on appelle féodal) | une personne en titre, `powers` émiettés : chaque maison juge et arme chez elle ; une chaîne de serments, la terre contre le service | un centre qui ne peut plus payer ni défendre : effondrement, invasions, tutelles | un prince qui retrouve un trésor et une armée de métier |
| république marchande | un conseil, cooptation, qui possède, la loi | une ville riche à guildes fortes | une famille qui prend tout ; une ruine du commerce |
| démocratie d'assemblée | l'assemblée, tout adulte ou qui porte les armes, le sort ou l'élection, vote des lois | des gens en armes, l'isolement, l'entraide | la taille : au-delà de quelques milliers de voix, elle passe aux représentants ; une guerre longue |
| monarchie à états | une personne et des représentants, `powers` à deux ou trois mains | un trône qui a dû demander l'impôt | une rente qui dispense de demander |
| théocratie | la loi révélée, le choix des dieux, la foi | une société de temple ; un schisme gagné | une foi perdue, un schisme perdu |
| tyrannie | une personne, portée par le peuple contre les grands, légitime par elle-même | une contestation gagnée par son meneur | sa mort |
| régime de soldats | une personne ou un conseil, qui porte les armes, la force | une armée de métier, une défaite, un trône vide | une défaite de plus ; la solde impayée |
| pouvoir des mages | un conseil ou une personne, les initiés, l'épreuve | une école de magie, une magie courante, une puissance | un interdit de la magie, un désastre magique |
| pouvoir d'une espèce | `belonging` et `voice` par l'espèce | une conquête par un peuple d'une autre espèce | une révolte, le nombre |
| fédération | l'échelle « ligue », chacun gardant ses lois | des villes marchandes ou des vallées menacées (V4-278) | le plus fort qui en fait son empire |
| peuple sans chef | la coutume, les chefs de maison, aucun mandat | la forme `bands` | la taille ; une conquête |
| pouvoir d'un peuple (ce qu'on appelle nationaliste) | `belonging` par le sang ou la foi, fermé ; légitime par le peuple ; les minorités et les voisins du même peuple hors des frontières deviennent des causes de loi et de guerre | une conquête subie, une tutelle, un peuple partagé entre plusieurs États | la guerre perdue qu'il a voulue |
| régime de mobilisation (ce qu'on appelle fasciste) | une personne, légitime par elle-même et par le peuple, `reach` qui mobilise tout le monde, `belonging` fermé, un ennemi désigné au-dedans, une milice | **quatre faits ensemble** : une défaite et un serment de revanche ; une crise que le régime d'avant a subie deux fois sans répondre ; une contestation haute de qui travaille, qui fait peur à qui possède ; des soldats licenciés (une bande née de `licenciement`) que le mouvement prend pour milice | une défaite ; la mort du chef |

Le régime de mobilisation s'assemble de pièces qui existent (serment de revanche, purges et marques de V4-50, lois contre une minorité, bandes, pouvoir sans partage). Il se reconnaît à ce qu'il fait, par étapes (d'après Paxton, cité de mémoire) : un mouvement, une alliance avec qui possède, la prise du pouvoir, puis la purge. Dans le monde, il porte le nom de son mouvement, fait d'un motif du peuple (§1.6) : « la Garde du Cerf ». Le mot « fasciste » ne paraît nulle part dans le jeu.

Ces régimes pèsent sur la vie des gens et sur le personnage : qui est suspect, ce qu'on peut dire, qui a droit à quoi. Le récit les montre sans les célébrer ni les adoucir, dans le ton du réglage « Récit », et les contenus durs suivent les réglages de la partie (§1.13).

### 2.5 Qui juge

`justiceDe(ville)` déduit, des axes et des valeurs, **qui juge** et **comment** ; rien n'est gardé.

| Qui juge | Quand | Ce que cela change pour l'accusé, le personnage compris |
|---|---|---|
| le prince, ou son officier | `powers` en une main | la faveur compte ; l'aisance et le rang protègent (`privilege` de V4-47) |
| un juge nommé | `powers` séparés, `law` haute | la loi écrite s'applique ; un pot-de-vin là où la garde s'achète |
| des pairs | `voice` large, `freedom` haute | le renom du personnage auprès des gens d'ici compte (`specs/reputation.md`) |
| l'assemblée | `lawmaker` : l'assemblée | on plaide devant tous : un test d'Influence |
| le temple | la loi révélée, ou un délit de foi | la foi de l'accusé compte ; pénitence possible au lieu de la peine |
| l'épreuve ou le duel | la pratique `duel` admise ou due (§1.4), `law` basse | une sauvegarde ou un combat tranche |
| l'arbitrage entre maisons | formes `bands` et `lineages` | on paie le prix du sang (`blood_price`), ou la vendetta s'ouvre |

**Qui échappe au juge** : le rang, là où la loi a un privilège ; le clergé, devant le prince, là où le temple juge les siens ; l'hôte, tant que tient le lien d'hôte (§1.12) ; l'étranger couvert par un pacte (V4-278). Le reste, peines, zèle et corruption, est V4-47 et ne change pas.

### 2.6 Qui a quels droits

`droitsDe(ville, personne)` : une table fermée, déduite. Neuf droits : posséder, hériter, exercer un métier, témoigner, voter, tenir une charge, porter une arme, circuler, pratiquer la magie. Pour chacun, trois réponses : **plein**, **à part**, **aucun**. « À part » a quatre formes ordinaires : un métier réservé, un impôt à part, un quartier assigné, un signe à porter.

| Ce qui distingue | D'où le droit se lit |
|---|---|
| le rang d'appartenance : des nôtres, habitant, hôte, sans droit | `belonging` et `openness` ; l'étranger installé est un hôte protégé, un habitant qui paie et ne vote pas, ou rien |
| le genre | qui peut régner (V4-44), `union_choice`, `kinship`, `rank` : là où l'on arrange les unions et où la maison passe avant la personne, hériter et posséder vont à un seul genre |
| le peuple, l'espèce | la trace « lois contre une minorité », `openness`, le scandale entre les deux peuples (§1.5), l'axe `belonging` |
| l'âge | la maturité de l'espèce (V4-41) ; dans les formes `bands` et `lineages` et chez les espèces à longue vie, la voix croît avec l'âge : les aînés pèsent |
| la foi | les rapports entre fois (§25.4 de l'histoire) : admise, tolérée, persécutée |
| la servitude | la loi de servitude de l'État (V4-219) ; l'affranchi est « à part » pendant une génération |

**Le statut de la magie** est le neuvième droit : libre, soumise à un permis ou à une école, réservée au pouvoir ou au temple, interdite. Il se lit sur le délit `public_magic`, les traces « école de magie » et « interdit de la magie », et la place de la magie dans la ville (V4-42). Sa pratique cachée relève de V4-282.

Les cas propres à ce monde, tranchés ici (choix maison) : un mort relevé garde ses droits là où `raise_dead` est admis et les perd là où il est au moins mis au ban ; un ancêtre consulté (`speak_with_dead` admis ou dû) a voix dans sa maison, pas dans la cité ; un dieu présent ne vote pas, il fait la loi révélée.

Rien n'est gardé : un droit bouge parce qu'un fait a déplacé une valeur, une trace ou un axe du régime, et ce fait est au journal.

### 2.7 Une loi a des gagnants et des perdants

**Le catalogue ne grandit pas** : ce sont les lois qui existent. Les sept politiques d'édit par famille de denrées ; les traces qui sont des lois ; la succession ; les formes de servitude ; les statuts du vice ; les interdits de V4-88 ; les délits de coutume du §1.4 ; un droit donné ou retiré (§2.6) ; un axe du régime qui change (§2.4).

Chaque loi déclare, **par genre de groupe**, ce qu'elle change sur quatre échelles : la **bourse**, la **sûreté**, le **rang**, la **liberté**, de −2 à +2. C'est une table de données, discutable ligne à ligne. La règle de l'auteur : **chaque effet porte sa source ou la mention « choix maison », et un effet que la recherche conteste vaut zéro.**

Les sept politiques d'édit, pour exemple de la forme (la table complète est une donnée de V4-277, à valider ligne à ligne) :

| Politique | Qui y gagne | Qui y perd | Effet sur l'État lui-même |
|---|---|---|---|
| prix plafonné | qui achète : qui travaille, les gens à l'écart (bourse +1) | qui vend cette famille : le métier, la guilde (bourse −1) | aucune recette. Aucun effet direct sur la richesse : la pénurie que l'on prête au plafond se joue déjà, dans l'abondance (V4-84), quand le vendeur n'apporte plus |
| monopole | qui le tient : une guilde, une maison (bourse +2, rang +1) | les autres vendeurs (bourse −2), qui achète (bourse −1) | une recette (la charge se vend) |
| taxe | personne | qui vend et qui achète cette famille (bourse −1) | une recette |
| interdit | qui fraude : les contrebandiers (bourse +1) ; le groupe qui l'a réclamé (rang +1) | qui en vivait (bourse −2), qui en usait (liberté −1) | aucune recette ; un commerce de l'ombre s'ouvre (V4-88) |
| réquisition | l'armée, la ville nourrie (sûreté +1) | qui produit (bourse −2, liberté −1) | une recette en nature |
| licence | les métiers licenciés (rang +1) | qui n'obtient pas la licence (liberté −1) | une petite recette |
| régie d'État | les charges (bourse +1) | les vendeurs d'avant (bourse −2) | une recette |

**Ce que cela retire.** Les deux colonnes `stabilite` et `richesse` d'`EFFETS_DANS_L_HISTOIRE` disparaissent : aucune loi ne coûte plus de la stabilité ou de la richesse *par nature*. La stabilité bouge parce qu'un groupe lésé conteste (§2.9) ; la richesse, parce que l'abondance et le commerce ont changé. La recette reste, comme un fait de caisse. C'est la réponse au défaut que l'auteur reproche à Democracy 4.

**Une loi peut être réclamée.** Chaque année, dans chaque État, le groupe organisé de plus grand poids qui a une demande la pousse. Les demandes sont fermées, par genre : une guilde demande la licence ou le monopole de sa famille ; qui travaille, un prix plafonné en temps de cherté ; le clergé, l'interdit d'un commerce du vice ou un tribunal de la foi ; qui porte les armes, une armée de métier ; qui possède, la servitude pour dettes ou la fin d'une taxe ; une minorité, une charte ; qui n'a pas voix, la voix. Le pouvoir **donne**, **refuse**, ou **vend** (le trésor monte, la corruption aussi), selon le poids du groupe dans ce régime et le nombre de mains qui doivent dire oui. Une demande refusée devient un grief.

**Ce qui reste aux crises.** Une crise n'est plus la seule porte d'une loi, mais elle reste la plus large : famine, dette et guerre ouvrent toujours un édit (V4-87), et toute crise est une *ouverture* pour un groupe qui attendait (§2.9).

### 2.8 La loi et le personnage

Une loi qui ne touche jamais la personne qui joue n'existe pas. Par famille :

| Famille de loi | Ce que le personnage peut en subir | Ce qu'il peut en tirer |
|---|---|---|
| édits sur les denrées | un prix, un péage, une denrée introuvable, une saisie | la fraude (V4-88), une licence achetée, un convoi escorté |
| délits et coutumes | la peine, le scandale (V4-47, §1.12) | le prix du sang, le duel, l'asile du temple |
| droits | un droit qu'il n'a pas faute d'être des nôtres : posséder, témoigner, porter une arme, lancer un sort | devenir des nôtres : par le serment, l'achat, les années, l'union, selon `belonging` |
| régime | être suspect ; ne pas pouvoir dire | une voix s'il l'a ; une charge à briguer (V4-298) ; une loi à réclamer avec un groupe |
| servitude | être asservi pour dettes ou comme captif, là où la forme est admise | affranchir, racheter |
| justice | qui le juge, et comment (§2.5) | plaider, payer, combattre, fuir |

Les canaux, selon la règle du §31.5 de l'histoire : une **décision du moteur** (le droit refusé, la peine, le prix), un **événement de la ville** (un vote, une supplique, une grève, une émeute), une **nouvelle** (une loi passée, retirée, un régime tombé), une **ligne de la page** de la ville ou de l'État (son régime en mots, ses lois apprises), un **fait pour la plume**. Rien ici ne passe par le récit seul.

### 2.9 La contestation

**La chaîne**, en règles qu'un test vérifie. Pour une loi `l` et un groupe `g` d'une ville :

```
tort(g, l)      = ce que la loi lui ôte sur les quatre échelles, ramené entre 0 et 1
                  + 0,2 si la loi viole une valeur haute de la ville        (la norme violée)
                  + 0,2 si la prospérité de la ville a baissé en dix ans    (l'attente déçue)
grief(g, l)     = tort × (1 − légitimité)                     légitimité ramenée entre 0 et 1
risque(g)       = prudence du groupe × chance d'être pris     la chance suit le zèle de la garde
seuil(g)        = 0,1, abaissé par l'organisation du groupe et par une ouverture
le groupe agit  si  grief − risque > seuil
```

- `grief = tort × (1 − légitimité)` et `grief − risque > seuil` sont le modèle d'Epstein (2002, « Modeling civil violence », PNAS), **relu le 30 décembre** : grief égal à la dureté vécue fois l'illégitimité ; risque égal à l'aversion au risque fois la probabilité d'arrestation ; on agit quand la différence passe un seuil, 0,1 dans son modèle.
- **La chance d'être pris dissuade, pas la dureté de la peine** : Nagin (2013, « Deterrence in the Twenty-First Century »), **relu le 30 décembre** par ses résumés. La peine n'entre donc pas dans `risque`. Appliquée, elle s'ajoute au tort : la répression peut enflammer (choix maison).
- La **norme violée** (un prix juste rompu soulève plus qu'une disette acceptée) est inspirée de Thompson et de Scott ; l'**attente déçue**, de Gurr et de Davies ; l'**organisation** et l'**ouverture**, de Tilly. Non relus : choix maison, à 0,2 chacun, discutables.
- Une **ouverture** : une crise en cours, un trône en trouble, une guerre, une stabilité basse, ou un vestige qui donne raison au groupe (§2.4).
- **Suivre les autres** : le même groupe qui conteste dans une ville voisine abaisse le seuil (inspiré de Granovetter : choix maison).
- **La pression de trop de prétendants** (Goldstone, Turchin) est une thèse discutée : son effet vaut **zéro**, et la ligne existe dans la table pour qu'on puisse l'allumer.

**Vite ou lentement** (Epstein, relu). Une légitimité qui s'use peu à peu n'explose pas : les mécontents sont pris un à un, et l'on **cache ce qu'on pense** près de la garde. Une légitimité qui tombe d'un coup fait une flambée. Donc :
- une chute de légitimité de plus de vingt points en un an fait monter la contestation de **deux** degrés d'un coup ;
- sous une garde zélée, les degrés bas existent mais sont **cachés** : ce sont les « événements cachés » de `vie-du-monde.md` §7.3, que le personnage ne voit que s'il cherche ;
- une garde qui faiblit fait basculer, même sans grief nouveau.

**L'échelle**, fermée :

| Degré | Ce que c'est | Ce qu'on en voit en ville |
|---|---|---|
| 0 | le murmure | des propos, un sujet de conversation |
| 1 | la résistance du quotidien : traîner, cacher, frauder | des prix de l'ombre, des étals moins fournis qu'ils ne devraient |
| 2 | la supplique ; ou **le vote**, là où une voie légale existe | une délégation, un placard, une assemblée ; un jour de vote au calendrier |
| 3 | le refus de l'impôt | des collecteurs chassés ; le trésor baisse |
| 4 | la grève, la fermeture des ateliers | des échoppes fermées, une denrée qui manque |
| 5 | l'émeute | un événement violent (V4-50) ; des marques |
| 6 | la révolte | la porte qu'a déjà `sim/revoltes.ts` |
| à tout degré | **partir** | des gens qui s'en vont : les migrations existent ; la ville attirante la plus proche (§1.5) |

Un degré monte chaque année où le groupe agit sans qu'une issue soit venue ; il descend quand le grief retombe. Partir remplace monter quand on peut s'en aller et qu'une voisine attire (inspiré de Hirschman : choix maison).

**La forme de société change l'échelle.** Sans rangs (`bands`) on ne conteste pas une loi : on raille le chef, puis on le quitte ; l'échelle a trois degrés, le murmure, la raillerie publique, le départ. En `lineages`, on porte le tort devant les maisons, puis c'est la vendetta ou la scission.

**Les issues**, fermées. Chacune est un fait qui existe déjà, ou une trace :

| Issue | Quand le pouvoir la choisit | Ce qu'elle laisse |
|---|---|---|
| la concession | beaucoup de mains ; un groupe qui a voix | la loi adoucie (un interdit devient une licence) |
| la loi retirée | degré 4 ou plus, un pouvoir qui dépend du groupe | un fait au journal : « retirée après la grève de… » |
| les meneurs achetés | un trésor plein, une corruption haute | le trésor baisse, la corruption monte ; le grief reste |
| la répression | une garde forte, `reach` qui surveille ou mobilise | une marque de violence (V4-50) ; la légitimité baisse ; le degré retombe et se cache |
| la charte | une révolte gagnée, ou un pouvoir faible qui cède | la trace « charte de franchises », et le régime se déplace (§2.4) |
| la scission | un groupe d'un autre peuple, une ville loin de la capitale | la sécession, par sa porte actuelle |
| le départ | personne ne cède, la route est ouverte | une migration ; la ville perd des gens et des métiers |

**Trois bornes, posées au réglage** (V4-277, lot 3 ; choix maison). Un tort léger, sans norme violée ni attente déçue, ne dépasse pas la supplique ; une supplique sans réponse s'oublie après quinze ans ; des meneurs achetés se taisent dix ans, des meneurs pris, vingt, puis le murmure reprend. Sans elles, les mêmes villes contestaient les mêmes lois sans fin.

**Ce qui se garde** : les contestations en cours, quatre au plus par État : la ville, le groupe, la loi, le degré, l'année. Une contestation finie n'est plus qu'un fait du journal.

### 2.10 Au présent

- **Le calendrier** : là où l'on vote ou l'on s'assemble, un jour d'assemblée s'ajoute aux fêtes de la ville (§1.9).
- **Les événements de la semaine** reçoivent les degrés visibles (2 à 5), et le tamis du présent (V4-222) en fait des fils.
- **Le personnage peut s'en mêler**, par des gestes que le moteur connaît : signer ou porter une supplique, parler pour un groupe (un test d'Influence, qui ajoute à son organisation), briser ou tenir une grève, dénoncer des meneurs, les cacher, voter s'il a voix. Ces gestes remontent par la liste fermée des faits qui pèsent (V4-220), deux faits de plus : `contest_helped` et `contest_broken`.
- **La symétrie** : un PNJ est d'un groupe (ses appartenances, V4-39), en porte le grief, et fait les mêmes gestes ; V4-273 y lit une part de son fil de vie.
- **Tenir une charge, gouverner** : V4-298 lit ces axes ; cette section ne pose aucun écran.

### 2.11 Sept formes, décrites avec ces seuls axes

1. **Une démocratie d'assemblée.** Valmuet, deux mille âmes dans une vallée fermée, des gens en armes, `mutual_aid` et `freedom` hautes. L'assemblée de tous fait la loi ; a voix qui porte les armes ; des nôtres par le sol après dix ans ; les charges au sort pour un an, révocables ; quatre mains. Une taxe sur le sel y est votée, pas édictée. Les sauniers, lésés, portent leur grief à l'assemblée (degré 2) ; elle l'adoucit en licence. Personne ne descend dans la rue.
2. **Une république marchande.** Un conseil de douze maisons se coopte ; a voix qui possède ; des nôtres par l'achat ; mandat à vie. Un monopole du drap enrichit une maison et lèse les tisserands, qui n'ont pas voix : supplique refusée, ateliers fermés (degré 4), et le conseil achète les meneurs.
3. **Une monarchie à états.** Un trône par la naissance ; trésor vide et guerre à payer : les états sont convoqués, et gardent le droit de consentir l'impôt (`powers` à deux mains). Une réquisition sans leur accord viole la charte : le grief gagne 0,2, et le vestige leur donne raison.
4. **Une théocratie.** La loi révélée, le choix des dieux, des nôtres par la foi. L'interdit du vin lèse les vignerons ; contester la loi, c'est contester la foi : le risque est haut, le degré 1 dure des années, caché. Un schisme est l'ouverture.
5. **Un pouvoir d'une seule main.** Une personne, légitime par elle-même. Les lois passent vite, se retirent vite. À sa mort, crise de succession, toujours.
6. **Une fédération.** Sept villes gardent leurs lois et s'assemblent pour la guerre et les péages (V4-278). Une loi commune demande sept oui : presque rien ne passe, presque rien ne se défait.
7. **Un peuple sans chef.** Les Marche-Vent, pasteurs, forme `bands`. Personne n'ordonne ; le meilleur donneur de bêtes a la parole la plus écoutée. Quand il veut imposer une route, on le raille au feu, puis trois maisons partent de leur côté : une scission, sans loi ni révolte.

**Une société sans classes, de bout en bout** : les Marche-Vent, ci-dessus, pour la forme sans État ; pour une forme à rangs sans classes, les gens de Corvelune, en `lineages` : neuf maisons, des classes d'âge nouées par l'épreuve de majorité (§1.6). Une maison prend l'eau d'une autre : le tort se porte devant les aînés des maisons (qui juge : l'arbitrage, §2.5), le prix du sang est offert ; refusé, la vendetta s'ouvre (pratique `blood_feud`, admise ici), et finit par une union entre les deux maisons ou par le départ de l'une.

### 2.12 Ce qu'on prend aux jeux, et ce qu'on laisse

| Jeu | Ce qu'on prend | Ce qu'on laisse |
|---|---|---|
| Victoria 3 | des groupes qui pèsent selon leur poids ; un mouvement pour ou contre une loi ; la loi réclamée | une population comptée tête par tête ; ses lois modernes. Le journal de développement n° 14 n'a pas pu être rouvert ce jour : ce qu'on en dit vient du ticket |
| Democracy 4 | le graphe lisible des causes et des effets : chaque effet se montre et se discute | ses coefficients |
| Crusader Kings 3 | les lois de succession (déjà là), l'autorité de la couronne (notre axe `powers`), les factions de vassaux | l'opinion comptée personne par personne |
| Europa Universalis IV | les états qui consentent ; les réformes de gouvernement comme des faits datés | l'arbre de réformes choisi par qui joue |
| Stellaris | l'autorité et les traits de régime comme axes séparés | |
| Suzerain | le veto, la cour, une constitution qu'on réforme pièce à pièce | son récit écrit d'avance |
| Frostpunk | une loi soulage un mal et en coûte un autre, dit clairement | l'espoir comme une seule jauge |
| Tropico, Songs of Syx | rien de plus que ce qui précède | |
| Epstein, Granovetter, Turchin | le premier pour le calcul (relu) ; le second pour l'entraînement (choix maison) ; le troisième à zéro | un agent par habitant : le calcul reste par ville et par groupe |

### 2.13 La main du MJ, les réglages, le poids et le gel

**Où cela s'écrit.** Dans le bloc « Régime » de la ville, qui existe : les axes écrits par le MJ, une loi posée ou retirée, un droit donné ou ôté à un groupe. Pour un État, dans le bloc de sa capitale. Ce qui est écrit l'emporte sur le calcul, et le pas annuel part de là. Champs facultatifs du bloc : aucune migration.

**Un réglage du monde**, `politique` : *simple* (par défaut : le monde d'aujourd'hui, édits nés des crises, révoltes pondérées) ou *vivante* (cette section).

**Le gel.** Aucune couche nouvelle. `edits` lit la table des effets par groupe et les demandes ; `societe` rend les groupes et la forme ; `politique` garde et déplace les axes ; `reponses` écrit les issues qui sont des traces ; `revoltes` reçoit le degré 6 ; `bandes` porte les peuples sans ville.

**Ce qui se garde**, par État : huit axes (huit octets), trois vestiges au plus, quatre contestations au plus. Pour une centaine d'États : **moins de 3 ko** dans l'instantané, autant dans le résumé. Seize peuples sans ville au format d'une bande. Tout le reste est déduit : groupes, forme, noms, justice, droits, griefs.

**Le temps.** Le calcul est par État et par groupe organisé (une dizaine par ville au plus), une fois l'an, sur les seules villes où une loi a changé ou où une contestation est en cours. Le critère de V4-277 (pas plus de 5 % sur le pas annuel) est tenable ; à mesurer. *Mesuré à la clôture* : 9 % au réglage « vivant », une demi-milliseconde par année simulée ; rien au réglage « simple ».

**Tant que la convergence existe** (V4-265 non fait) : les régimes du passé sont libres ; celui du présent est ce que l'histoire a donné, puisque la carte ne dit rien du régime. Seules les frontières et les capitales convergent : un régime peut donc se trouver, au présent, à la tête d'un État dont la capitale a changé dans les dix dernières années ; il suit la capitale.

### 2.14 Les sources, et ce qui a été relu

| Source | État |
|---|---|
| Epstein 2002, « Modeling civil violence » (PNAS) | **relu le 30 décembre** : équations du grief, du risque et du seuil ; effets d'une chute soudaine ou lente ; dissimulation près de la garde |
| Nagin 2013, « Deterrence in the Twenty-First Century » | **relu le 30 décembre** par ses résumés (NIJ) : la certitude d'être pris dissuade, pas la sévérité |
| Victoria 3, journal n° 14 | non rouvert (la page n'a pas chargé) |
| Weber, Tilly, Levi, Tsebelis, Bueno de Mesquita, Thompson, Scott, Gurr, Davies, Granovetter, Kuran, Hirschman, Paxton, Arendt, Gellner, Anderson, Reynolds, Clastres, Graeber et Wengrow, Dumont, Duby, Manin, Goldstone, Turchin | cités de mémoire. Tout effet qui s'en réclame est marqué « choix maison » dans les tables, et se discute comme tel |

La règle tient donc ainsi : **deux effets sont sourcés** (la forme du grief, le rôle de la certitude) ; tous les autres sont des choix maison nommés ; ce qui est contesté vaut zéro.

---

## 3. Ce qui dépasse les États : pactes, ligues, corps et droit commun (V4-278)

*Conception du 30 décembre 2026, ADR 0201. Code : V4-279, fait. Suite du §2, qui traite l'intérieur d'un État.*

### 3.1 Ce qui existe, et ce qui manque

| Sujet | Déjà là (`sim/guerres.ts`, `sim/politique.ts`, §5.6, §18, §23, §25, §27, §28 de l'histoire) | Ce qui manque |
|---|---|---|
| L'entente entre deux États | une relation chiffrée entre voisins ; au-dessus de 0,6 ils sont « alliés » et l'un suit l'autre à la guerre, pour la moitié de sa force | un pacte qui a un nom, des membres, une date, des clauses et une fin |
| La soumission | la vassalité et le tribut après une défaite (0,2 année de recette par an), la tutelle | rien : ce sont déjà deux pactes, à ranger au catalogue |
| Les maisons | les mariages entre trônes, les droits sur un trône (V4-44) | rien : le mariage d'alliance est un pacte qui existe |
| Le commerce entre États | l'ouverture d'un lien (guerre, siège, port abîmé, embargo), les édits (V4-87), la monnaie et la dette (V4-48), l'abondance par ville (V4-84) | l'accord : personne ne demande, personne ne refuse, rien ne s'échange contre rien |
| Ce qui passe les frontières | les religions et leurs courants, les bandes et les compagnies, les foires et les pèlerinages, les nouvelles | des corps : une hiérarchie, des membres, un siège, un droit |
| Les institutions | dix institutions par ville (V4-39) | qu'une institution devienne un corps de plusieurs villes |
| La parole donnée entre États | les rancunes (un État garde le souvenir d'un tort) | la réputation de qui rompt un pacte |

### 3.2 Deux objets, et rien d'autre

**Un pacte** : un accord nommé entre des États (ou des villes libres). Il est gardé : son genre, ses membres, son année, sa cause (un événement du journal), sa clause propre quand il en a une (un ennemi nommé, une denrée, un lien), l'année de sa fin prévue s'il en a une.

**Un corps** : un groupe (au sens du §2.2, genre `body`) qui n'est d'aucun État. Il est gardé : son genre, son siège (une ville), les villes où il a une maison, son année et sa cause, sa force (0 à 1), sa graine (d'où sortent ses chefs, comme pour une bande).

Tout le reste se déduit : la force d'une alliance, qui suit qui à la guerre, le prix d'une denrée sous un traité, le nom en mots.

**Plafonds.** Quarante-huit pactes vivants et vingt-quatre corps par monde ; au-delà, rien ne naît tant que rien n'est mort. Un pacte fini et un corps dissous ne sont plus que des faits du journal.

### 3.3 Le catalogue des pactes

Fermé. Pour chacun : ce qui le fait naître (une condition, jamais un tirage seul ; le tirage ne choisit que l'année parmi celles où la condition tient), ce qu'il change, ce qui le finit. Tous les effets sont des **choix maison**, sauf mention : les références du ticket (Walt, Axelrod, Keohane, Ostrom) sont citées de mémoire et parlent d'États modernes.

| Pacte | Naît de | Change | Finit par |
|---|---|---|---|
| `defence` pacte de défense | deux États voisins d'un même troisième, plus fort qu'eux et brouillé avec les deux : on s'allie contre le plus menaçant | chacun entre en guerre si l'autre est attaqué : c'est ce que fait aujourd'hui le seuil de 0,6, qui disparaît pour les États liés | la menace disparue (l'ennemi vaincu, tombé, ou réconcilié) ; un membre qui ne vient pas |
| `offence` pacte d'attaque | une rancune commune contre un ennemi nommé | une guerre ouverte ensemble dans les cinq ans, et le partage des villes prises | la guerre finie ; le délai passé |
| `non_aggression` | deux États qui ont chacun un autre ennemi | aucune guerre entre eux tant qu'il tient | l'ennemi de l'un vaincu ; dix ans |
| `truce` trêve jurée | la fin d'une guerre sans vainqueur net | aucune guerre pendant sa durée (cinq à vingt ans) | son terme ; une rupture, qui coûte cher (§3.7) |
| `guarantee` garantie | un petit État entre deux grands, ami de l'un | le grand entre en guerre si le petit est attaqué ; le petit ne choisit plus ses pactes | le grand affaibli ; le petit qui s'en dégage |
| `marriage` mariage d'alliance | **existe** (V4-44) | la relation, un droit sur un trône | la mort d'un des deux, sans enfant |
| `tribute` tribut, `tutelage` tutelle | **existent** (défaite) | la recette versée ; le vassal suit son suzerain | une révolte gagnée ; le suzerain sous 0,4 de stabilité |
| `trade` traité de commerce | deux États dont l'un a en trop ce dont l'autre manque, relation positive | les liens entre eux s'ouvrent en plein, leurs taxes d'édit ne frappent pas l'autre | une guerre ; un groupe lésé qui obtient son retrait (§2.9) |
| `supply` accord d'approvisionnement | §3.6 | un flux nommé sur une route | §3.6 |
| `tolls` union de péages | trois États ou plus sur une même route fréquentée | un seul péage sur la route ; le trafic monte d'un cran | un membre au trésor vide qui reprend son péage |
| `coinage` monnaie reconnue | un traité de commerce ancien de vingt ans, une monnaie forte chez l'un (V4-48) | la monnaie faible suit la forte : son niveau des prix s'en rapproche | une dévaluation de la monnaie forte |
| `passage` droit de passage | un État qui doit traverser un voisin pour atteindre son ennemi ou son marché | l'armée ou les convois passent ; le lien reste ouvert en guerre | la guerre finie ; un abus |
| `waters` accord sur un fleuve ou un col | deux États riverains, une sécheresse ou un péage disputé | la trace « partage des eaux » étendue aux deux ; un arbitre nommé | une sécheresse longue ; l'amont qui retient |
| `extradition` remise des fugitifs | deux États de même régime, une révolte chez l'un | un banni ou un évadé n'est plus à l'abri chez l'autre (V4-47) | un changement de régime chez l'un |
| `ransom` rachat des captifs | la fin d'une guerre où il y a eu des captifs (V4-219) | les captifs reviennent contre paiement ; la part asservie baisse | l'échange fait |

**Ce qu'on prend de la recherche, comme choix maison.** On s'allie contre le plus menaçant, pas contre le plus fort (d'après Walt) : la menace est la force du voisin, multipliée par sa proximité et par la rancune qu'il inspire, et le goût de la force de sa capitale (`warlike`). On s'allie plus volontiers entre proches : un faible scandale entre les deux (§1.5), la même foi, le même régime ; **mais l'intérêt l'emporte** : la menace compte double.

*Lot 1 de V4-279* (`worldgen/pactes.ts`) : la menace est le rapport des forces (trois au plus), fois la brouille et la rancune, fois le goût de la force ; elle vaut zéro d'un voisin plus faible. On signe à partir de 0,6, et l'on n'y pense plus sous 0,3. Un État n'a qu'un pacte de défense à la fois, et un vassal n'en signe pas.

### 3.4 Les ligues

Une ligue est un pacte à trois membres ou plus qui a **une règle et un siège** : c'est un pacte et un corps à la fois (le corps est son conseil). Quatre genres :

| Ligue | Naît de | Sa règle | Ce qu'elle devient |
|---|---|---|---|
| `merchant_league` ligue marchande | trois villes marchandes (§2.3) ou plus, reliées, dont les routes sont pressées par des bandes ou par un État qui taxe | des comptoirs dans les villes des autres, avec leurs propres juges ; des prix d'achat entre membres ; **le blocus** : tous ferment leurs liens à qui lèse l'un d'eux | elle se défait quand ses villes s'appauvrissent, ou qu'un État en prend la moitié |
| `defence_league` ligue de défense | un pacte de défense à trois ou plus qui a tenu vingt ans | une caisse commune, un chef de guerre désigné | **l'empire du plus fort** : si un membre pèse plus que tous les autres, la caisse devient un tribut, et la ligue une tutelle |
| `federation` fédération | une ligue de défense de même peuple ou de même foi, sans membre dominant | chacun garde ses lois ; la guerre, les péages et la monnaie sont communs : c'est l'échelle « ligue » du régime (§2.4) | un royaume, si un trône s'impose ; ou ses membres séparés |
| `union` union de deux couronnes | un mariage d'alliance dont l'enfant hérite des deux trônes (V4-44) | un seul trône, deux lois | une succession qui les sépare ; une fusion après deux règnes |

### 3.5 Les corps qui ne sont d'aucun État

**Comment une institution devient un corps.** Une institution (V4-39) vit par ville. Quand la **même** institution est forte (au moins 0,5) dans trois villes de deux États ou plus, reliées et de même foi ou de même peuple, depuis vingt ans, elle se donne un siège (la plus ancienne des trois) : c'est un corps, écrit au journal avec sa cause. Ses institutions de ville restent ce qu'elles sont ; elles ont une tête.

| Corps | Né de | Ce qu'il fait | Ce qui le finit |
|---|---|---|---|
| `church` une Église | l'ordre religieux d'une foi qui tient plusieurs États | elle juge les siens (§2.5), arbitre entre trônes de sa foi, sacre (une source de légitimité, §2.4) ; un interdit jeté sur un État y fait baisser la légitimité | un schisme (V4-52) ; la foi perdue |
| `military_order` un ordre militaire ou hospitalier | l'ordre militaire d'une ville, une guerre de foi ou une épidémie | il tient des maisons sur les routes : la garde d'un lien monte ; il recrute ; il prête | ses biens saisis par un trône endetté ; la paix |
| `council_of_faiths` un concile | deux Églises et la trace « paix des cultes » | il se réunit à date fixe ; un courant y est admis ou condamné | un schisme de plus |
| `guild_league`, `bank` guildes et banques de plusieurs villes | les guildes marchandes de villes sous traité de commerce | le crédit passe les frontières (V4-48) ; une dette impayée ferme le crédit de tout l'État | la ruine du commerce ; l'expulsion |
| `circle` un cercle de mages, `university` une université | les écoles (magie ou savoir) de trois villes | des franchises : ses membres ne relèvent pas du juge de la ville ; les savoirs s'usent moins | un interdit de la magie ; une purge |
| `chartered_company` une compagnie à charte | un monopole d'édit donné à une maison marchande sur une route lointaine | elle tient un comptoir, arme des convois, lève sa garde | la charte retirée ; la faillite |
| `brotherhood` une confrérie de pèlerins | un pèlerinage (V4-215) vers une ville de foi ou une terre marquée | des maisons d'accueil sur le chemin ; les pèlerins sont à l'abri des bandes | le sanctuaire tombé |

Un corps est un groupe : il a un intérêt, il peut être lésé par une loi et la contester (§2.9), réclamer la sienne, être chassé.

### 3.6 Le droit commun et ses assemblées

Ce qui ressemble à un droit entre États naît **autour d'une valeur commune** et d'un garant. Cinq formes, fermées, chacune étant un corps de genre `assembly` avec son siège :

| Forme | Naît de | Ce qu'elle pose |
|---|---|---|
| la paix du sanctuaire (l'amphictyonie) | un lieu de foi ou une terre sacrée (V4-42) que plusieurs États révèrent | le lieu et ses chemins sont neutres ; qui les viole a tous les autres contre lui |
| la trêve des dieux | une Église forte, des guerres fréquentes entre ses fidèles | des jours et des saisons sans guerre (au calendrier, §1.9) ; les clercs, les marchands et les récoltes épargnés |
| la diète | une fédération ou un empire à tutelles | une assemblée des membres qui consent l'impôt commun et juge leurs querelles |
| le congrès | la fin d'une grande guerre (quatre États ou plus) ou d'un fléau qui les a tous frappés | des frontières reconnues, des trêves croisées, un rendez-vous ; il s'use quand son garant faiblit |
| l'arbitrage | un tiers que tous respectent : un temple, une cité neutre, une puissance qui protège (V4-42) | deux États portent leur querelle devant lui au lieu d'ouvrir la guerre : une chance d'éviter la guerre, selon son poids |

**Les usages de la guerre** ne sont pas un sixième objet : ce sont des pratiques au sens du §1.4, déjà jugées par chaque peuple (`kill_yielding`, `trophies`, `harm_guest`, `enslave`). Un congrès ou une trêve des dieux les rend **communes** à ses membres : le jugement le plus strict vaut pour tous tant qu'il tient. S'y ajoutent trois protections, lues sur l'existence du corps : l'immunité des hérauts et des ambassades, les foires franches (une foire sous la paix du sanctuaire ou d'une ligue ne se ferme pas en guerre), le sauf-conduit.

**Les valeurs communes** qui fondent un corps : une foi, une langue (§1.10), un ennemi, une catastrophe vécue ensemble, un interdit partagé (une pratique que tous tiennent pour impensable : relever des corps sans âme, tenir quelqu'un en servitude).

### 3.7 L'approvisionnement se négocie

Aujourd'hui une ville reçoit le surplus d'une autre selon la distance et l'ouverture des routes (V4-84). On garde ce calcul, et on pose par-dessus **l'accord**, pour les denrées qui comptent : grain, sel, fer, bois, et les denrées nommées.

**La règle, écrite pour un test.**
1. **Le besoin ouvre la demande.** Un État dont l'abondance d'une famille est sous le seuil de manque dans sa capitale ou dans un tiers de ses villes, deux ans de suite, cherche un vendeur.
2. **Qui.** Parmi les États reliés par une route ouverte dont cette famille est abondante : d'abord ceux avec qui il a un pacte, puis par relation décroissante ; un État hostile en dernier.
3. **Ce qu'il offre**, dans cet ordre, la première chose qu'il a : une famille qu'il a en trop et dont l'autre manque (le troc d'État) ; des pièces, si son trésor est positif ; une dette (V4-48) ; un droit (un `passage`, un comptoir) ; une alliance ; sa soumission (`tribute`). Qui n'a rien n'obtient rien.
4. **Qui accepte.** Le vendeur accepte si l'offre couvre le prix, majoré selon la relation (un ami vend au prix, un hostile au double) et selon le besoin (un affamé paie plus). Un vendeur au goût de la force (`warlike` haute) face à un voisin affamé et plus faible **refuse** : c'est déjà une cause de guerre du moteur (§5.6 de l'histoire).
5. **Ce que l'accord change.** Un pacte `supply` : vendeur, acheteur, famille, la route (une suite de liens), le prix, l'année. L'abondance des villes de l'acheteur le lit comme un apport, **tant que chaque lien de la route est ouvert**.
6. **Ce qui le rompt**, chacun avec sa cause au journal : un lien de la route fermé (guerre, siège, port abîmé, col sous l'hiver, bande qui le presse : V4-289) ; l'embargo (relation sous −0,5) ; une mauvaise récolte chez le vendeur, qui garde son grain ; un meilleur offrant ; un impayé (le trésor de l'acheteur négatif deux ans).
7. **La rupture vide l'étal** dans la saison : l'apport cesse, l'abondance de la famille retombe, et la raison que rend `prix.ts` nomme la cause (« la route de … est tenue par … », « … garde son grain »).

*Lot 2 de V4-279* (`worldgen/approvisionnement.ts`) : grain, sel, fer et bois ; la capitale seule cherche, tous les deux ans ; une ville ne promet sa denrée qu'une fois ; une bande arrête le convoi dès qu'elle prend 15 % de la route.

**Ce que le personnage en voit et peut y faire** : l'étal vide et sa raison, dite par les gens (un sujet de conversation) ; un convoi à escorter, une bande à déloger, un blocus à forcer, une ambassade à porter, du grain à passer en fraude (V4-88). Ces gestes pèsent par les faits de V4-220 : une route rouverte rétablit l'accord.

### 3.8 Ce qui fait tenir, et ce que coûte une rupture

- **La mémoire.** Un État qui rompt un pacte (une trêve, une défense où il n'est pas venu, un approvisionnement impayé) gagne une **marque de parjure**, gardée comme une rancune que *tous* ses voisins portent, pendant trente ans : ses pactes suivants sont deux fois plus rares. C'est l'extension des rancunes qui existent. La pratique `break_oath` (§1.4) dit à quel point son propre peuple le lui reproche : là où le parjure est impensable, la légitimité du trône tombe.
- **Une ligue donne des sanctions** : le blocus, l'exclusion. La coopération tient quand on se revoit longtemps et que la trahison se paie (d'après Axelrod et Keohane : choix maison).
- **Chaque pacte a un gagnant et un perdant à l'intérieur** : un traité de commerce lèse les métiers que l'autre concurrence ; une union de péages, les collecteurs. C'est une loi au sens du §2.7, et un groupe lésé la conteste.
- **Un garant qui faiblit** (stabilité basse, défaite) défait ce qu'il garantissait : une ligue, un congrès, une trêve des dieux.

### 3.9 Ce que l'auteur n'avait pas cité, trié

| Sujet | Où il va |
|---|---|
| les sphères d'influence, les protectorats, les États tampons | ce sont des `guarantee` et des `tutelage` : rien de plus |
| les colonies et les comptoirs | un comptoir est une maison de ligue ou de compagnie à charte (§3.4, §3.5) ; une colonie est une fondation (existe) sous tutelle |
| les blocus et les sanctions | la règle d'une ligue marchande ; l'embargo existe |
| les otages, les enfants élevés à la cour de l'autre | une clause d'une `truce` ou d'une `tutelage` : une figure de l'histoire vit chez l'autre ; à poser avec les personnes qui pèsent (V4-267) |
| les ambassades à demeure et les espions | une ambassade existe dans une capitale dès qu'un pacte lie les deux États : un lieu, deux ou trois personnes. L'espionnage est le savoir qui se vend (V4-275) : pas de mécanique de plus |
| les exilés et les gouvernements en fuite | une maison en exil existe (rancunes) ; elle vit chez qui a une `guarantee` ou un intérêt contre son vainqueur |
| les diasporas qui tiennent un commerce | la trace « parents au loin » existe : elle ouvre un peu plus les liens entre les deux villes |
| les accords contre une bande ou un monstre | un `offence` dont l'ennemi nommé est une bande ou une puissance hostile |
| les rivalités héritées | les rancunes : rien de plus |

### 3.10 Au présent du jeu

Canaux, selon le §31.5 de l'histoire :

| Ce qui existe | Ce que le personnage en voit | Canal |
|---|---|---|
| un pacte entre l'État d'ici et un autre | une ambassade dans la capitale ; une frontière qu'on passe sans péage, ou fermée | un lieu ; une décision du moteur (péage, lien fermé) |
| une ligue marchande | un comptoir avec ses propres juges : on y vend au prix des membres, on y est jugé par la ligue | un lieu ; `prix.ts` ; la justice (§2.5) |
| une union de péages, une monnaie reconnue | un prix | `prix.ts`, avec sa raison |
| un ordre, une confrérie | une maison sur la route (un relais sûr), un ordre qui recrute | un lieu ; une quête |
| un congrès, une diète, un concile | un événement daté dans la ville du siège : foule, prix, gardes | un événement de la ville ; une nouvelle |
| un accord d'approvisionnement | l'étal plein, ou vide et sa raison | `abondance.ts`, `prix.ts` |
| un pacte signé ou rompu | une nouvelle, à la vitesse des routes (V4-46) | une nouvelle |
| un sauf-conduit | un objet : il lève un droit refusé (§2.6) sur le territoire des membres | une décision du moteur |

**Les corps deviennent des factions du wiki à la découverte**, comme les institutions (V4-39) : la réputation auprès d'eux s'applique, et elle vaut dans toutes leurs villes.

**Ce que le personnage peut y faire**, et les PNJ comme lui : entrer dans un corps (une confrérie, un ordre, une guilde de plusieurs villes) et y prendre du rang ; porter une ambassade ; obtenir un sauf-conduit ; forcer ou tenir un blocus ; fonder une compagnie à charte ou signer un pacte quand il tient une charge (V4-298).

**La main du MJ.** Un pacte ou un corps s'écrit dans le bloc de la capitale ou du siège (champ facultatif), et se corrige là ; ce qui est écrit l'emporte et le pas annuel part de là.

**Un réglage du monde**, `diplomatie` : *simple* (par défaut : le seuil de relation d'aujourd'hui) ou *vivante*.

### 3.11 Quatre exemples, de bout en bout

1. **Une alliance de défense.** Le royaume d'Ostrelande grandit et se brouille avec ses deux voisins, Mirval et les Hautes-Combes. Sa menace (force, proximité, rancune) passe le seuil pour les deux : en 1 204, pacte de défense, cause « la prise de Val-Clos par Ostrelande ». En 1 211 Ostrelande attaque Mirval ; les Hautes-Combes entrent en guerre. En 1 240 Ostrelande éclate en trois : la menace a disparu, le pacte tombe, cause dite.
2. **Une ligue marchande.** Cinq ports marchands voient leurs liens de mer pressés par des pirates et taxés par un prince. En 987, la Ligue des Cinq Fanaux : comptoirs croisés, prix entre membres, blocus. Le prince saisit un navire ; les cinq ferment leurs liens à ses ports ; son étal de sel se vide en une saison ; il cède. En jeu : au comptoir de la Ligue, à Port-Salin, le personnage vend au prix des membres s'il a leur faveur, et y est jugé par eux.
3. **Un corps religieux.** L'ordre du Cerf blanc est fort dans trois villes de deux royaumes. Il se donne un siège : une Église. Elle sacre les deux rois (leur légitimité vient de la foi), juge ses clercs, et jette l'interdit sur le roi qui a rompu une trêve : sa légitimité tombe, ses états le contestent (§2.9).
4. **Une assemblée commune.** Après la guerre des Quatre Couronnes, six États se réunissent à Hautebrume, cité neutre : un congrès. Frontières reconnues, trêves croisées de vingt ans, rendez-vous tous les dix ans. Quand le plus fort des six s'effondre, le congrès suivant ne se tient pas, et les trêves tombent une à une.

Et l'accord d'approvisionnement : Mirval manque de grain deux ans ; Ostrelande en a trop et manque de fer ; accord `supply`, grain contre fer, par la route du col de Brame. L'hiver ferme le col : rupture, cause « le col de Brame sous la neige » ; à Mirval, plus de pain sur l'étal, et les gens disent pourquoi.

### 3.12 Ce qu'on prend aux jeux, et ce qu'on laisse

| Jeu | Ce qu'on prend | Ce qu'on laisse |
|---|---|---|
| Europa Universalis IV | la coalition contre qui grandit trop vite (notre menace) ; la diète et ses membres ; la ligue marchande | les points de diplomate, l'arbre de réformes |
| Crusader Kings 3 | l'alliance par mariage (déjà là), une Église qui sacre et interdit, les ordres | l'opinion personne par personne |
| Victoria 3 | l'union douanière (notre union de péages) | les blocs de puissance modernes |
| Stellaris | la fédération qui a une règle et un siège ; l'assemblée qui vote des usages communs et sanctionne | les résolutions à la carte |
| Civilization | le congrès qui se tient à date fixe | ses votes de victoire |

### 3.13 Le poids, le gel et la convergence

- **Aucune couche nouvelle.** `guerres` lit les pactes à la place du seuil ; `politique` les fait naître et finir ; `economie` et `monnaie` lisent `trade`, `tolls`, `coinage`, `supply` ; `religions` et `societe` portent les corps ; `bandes` cède devant un ordre.
- **Ce qui se garde** : quarante-huit pactes au plus (une quinzaine d'octets chacun, la route d'un `supply` comprise) et vingt-quatre corps (comme une bande) : **environ 2 ko** dans l'instantané, autant dans le résumé pour ceux du présent. Les marques de parjure vont avec les rancunes.
- **Le temps** : la naissance d'un pacte se regarde tous les cinq ans, chaque État son année ; un `supply`, chaque année, pour les seuls États en manque. Critère de V4-279 : pas plus de 5 % sur le pas annuel ; mesuré, de 7 à 14 % quand les alliances sont vivantes, rien au réglage simple.
- **Tant que la convergence existe** (V4-265 non fait) : les pactes du passé sont libres. Ceux du présent doivent rejoindre la diplomatie de la carte (§6 de l'histoire) : dix ans avant le présent, un pacte entre deux États que la carte donne pour ennemis se rompt, cause `reglement` ; deux États que la carte donne pour alliés ou suzerain et vassal reçoivent le pacte correspondant s'ils ne l'ont pas. Dans un monde sans convergence (V5), rien de cela.
- **Le récit** : un pacte de l'État d'ici et un corps présent dans la ville, une phrase chacun ; tout le reste passe par des canaux du moteur (§3.10).

---

## 4. La famille et la parenté (V4-280)

Par qui passe le nom, qui hérite, où l'on vit, combien d'unions une personne peut tenir, ce qui s'échange quand deux maisons s'allient, et ce qu'une société fait de ses enfants, de ses vieilles gens et de celles et ceux qui restent seuls. Cette section **précise** ce qui existe (les usages de V4-49, le foyer de V4-238, les lois de succession de V4-44) et ne le refait pas. Décision : ADR 0202.

### 4.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Le nombre d'unions | l'usage `couple` (`one`, `several`, `free`), déduit de la valeur `couple` (`worldgen/intime.ts`) | `several` ne dit pas *qui* a plusieurs unions, ni qui y a droit en pratique |
| Qui choisit, la séparation, les enfants nés hors union | les usages `arranged_by`, `separation`, `children` | rien : ils restent tels quels |
| Le foyer | `familleDe` (`src/core/family/family.ts`) : un couple, des parents, une fratrie, 2,3 à 3,2 enfants ; les conjoints écrits au-delà du premier sont déjà portés (`extraConjoints`) | le foyer calculé suppose partout un couple seul, la même taille et le même toit |
| L'héritier d'une maison | `heritierDe` (`family/houses.ts`) : l'aîné vivant non déshérité, partout | la règle ne change jamais d'un peuple à l'autre |
| Le trône | `LOIS_DE_SUCCESSION` (`primogeniture`, `partition`, `election`, `designation`) et `ELIGIBLES` (`all`, `men`, `women`) | le trône et la ferme ne parlent pas la même langue |
| Les âges | la maturité et la longévité par espèce (`longevite.ts`), l'âge adulte à 18 ans au moins (`family/ages.ts`) | ce qu'une société *fait* de chaque âge |
| La forme du rite de majorité | §1.6 | ce que la majorité ouvre |

Rien n'est mort dans cet existant : tout se lit en jeu. La parenté s'y ajoute comme une **lecture de plus des mêmes valeurs**, à la manière des usages.

### 4.2 La parenté d'une ville : huit axes fermés

La **parenté** d'une ville est un jeu de huit axes fermés, `PARENTE`, **déduits et jamais stockés** (règle 16), exactement comme `usagesDeLIntime` déduit les huit usages. Elle appartient à la ville, parce que les valeurs appartiennent à la ville ; deux villes d'un même peuple ont presque toujours la même, et l'écart, quand il existe, est un fait à raconter.

| Axe | Crans (identifiants) | En clair |
|---|---|---|
| `unions` | `one` · `many_wives` · `many_husbands` · `group` · `free` | le nombre : un seul lien ; un homme et plusieurs épouses ; une femme et plusieurs époux ; une union de groupe ; des liens libres |
| `descent` | `father` · `mother` · `both` | par qui passent le nom et la maison |
| `residence` | `his` · `hers` · `apart` · `longhouse` | où vit le couple : dans la maison de l'époux, de l'épouse, à part, ou sous le grand toit d'un lignage |
| `inheritance` | `eldest` · `partition` · `youngest` · `daughter` · `undivided` · `none` | qui hérite : l'aîné·e, tous à parts égales, le ou la dernier-né, la fille, personne car la maison reste indivise, personne car tout revient au groupe |
| `exchange` | `dowry` · `bridewealth` · `service` · `none` | ce qui s'échange à l'union : la dot, le prix de la fiancée, un temps de service chez les beaux-parents, rien |
| `authority` | `father` · `mothers_kin` · `elders` · `couple` | qui commande dans la maison : le père ; la mère et son frère ; les plus âgé·es ; le couple |
| `rearing` | `parents` · `mothers_kin` · `house` · `community` | qui élève les enfants |
| `union_age` | `early` · `settled` · `late` | quand on s'unit : dès la majorité ; une fois établi·e (un métier, une terre) ; tard |

**Rien n'est doublé avec V4-49.** `unions` est la précision de l'usage `couple` : `couple = one` donne toujours `unions = one`, `couple = free` donne toujours `free`, et seul `couple = several` se précise en `many_wives`, `many_husbands` ou `group`. Les usages `arranged_by`, `separation`, `children`, `acceptance` ne sont pas repris : la parenté les lit.

**Les unions entre personnes de même genre** suivent l'usage `acceptance`, inchangé. Là où il vaut `tolerated` ou `ordinary`, l'union se noue comme une autre ; les mots « épouses » et « époux » des crans ci-dessus décrivent la forme la plus courante, pas une condition. La maison se continue alors par l'adoption (§4.4).

**Les unions entre espèces de longévités différentes** ne sont pas un axe : ce sont des conséquences. Quand la longévité de l'un passe le double de celle de l'autre (`longevite.ts`), le veuvage est certain et le moteur le sait. Trois suites, toutes déduites : une ville de valeur `openness` basse les juge (le jugement de la pratique `wed_outsider`, à ajouter à la fin de la liste des pratiques du §1.3, penchants `openness −`, `purity +`, `kinship +`) ; les enfants suivent l'axe `descent` pour la maison et la règle des espèces (V4-41) pour le corps ; et l'héritage d'une personne à longue vie s'ouvre si tard que ses héritiers à vie courte meurent avant elle : le moteur passe alors à la génération vivante suivante, sans règle de plus.

### 4.3 D'où vient chaque axe

Chaque axe se lit dans une table de conditions **dans l'ordre : la première ligne vraie l'emporte**, la dernière est toujours vraie. « Haute » veut dire au-dessus de +0,3, « basse » au-dessous de −0,3, sur l'échelle des valeurs du §1.2. Les entrées sont les valeurs de la ville, sa forme de société (§2.3), sa part de chaque classe, ses terres (`terres`), ses guerres, et rien d'autre. Aucun tirage. *Réglé au banc (V4-328) : le seuil est 0,25, soit trois dixièmes une fois la valeur arrondie sur la page.*

**`unions`** (seulement quand l'usage `couple` vaut `several`) :

| Condition | Cran | Pourquoi |
|---|---|---|
| la terre manque (la ville est à saturation de ses terres depuis vingt ans) **et** `kinship` haute **et** l'héritage n'est pas `partition` | `many_husbands` | des frères partagent une épouse pour ne pas partager le domaine (Goldstein, relu, §4.14) |
| `rank` haute, ou la part des possédants (`partDesPossedants`, §5.4) passe un tiers | `many_wives` | plusieurs épouses sont une marque de rang et de richesse |
| `mutual_aid` haute et `rank` basse | `group` | une maisonnée d'adultes liés entre eux, les enfants à tous |
| sinon | `many_wives` | la forme de loin la plus répandue quand plusieurs unions sont admises (Henrich, Boyd et Richerson, relu) |

**Qui y a droit en pratique.** Une société `many_wives` n'est jamais une société où chaque homme a plusieurs épouses : il y a autant de femmes que d'hommes. La part des foyers à plusieurs épouses est **la part possédante de la ville, bornée à un foyer sur cinq** ; tous les autres foyers sont à un seul couple. Ce que cela laisse : une part d'hommes pauvres **sans épouse**, égale au nombre d'épouses en plus. Le moteur la compte (§4.7). De même en `many_husbands` : la pratique est celle des maisons qui ont une terre à garder, les autres vivent en couple, et il reste des femmes sans époux.

**`descent`** :

| Condition | Cran |
|---|---|
| `warlike` haute, ou forme `slave` ou `castes`, ou une armée de métier | `father` |
| les hommes sont au loin la moitié de l'année (une ville de gens de mer, de caravanes, de troupeaux, ou en guerre depuis dix ans) et `warlike` n'est pas haute | `mother` |
| `kinship` basse, ou forme `merchant` ou `scribal` | `both` |
| sinon | `father` |

**`residence`** : `longhouse` si l'héritage est `undivided` ou la forme `lineages` avec `kinship` haute ; `apart` si `kinship` est basse, ou la forme `merchant`, ou une ville de plus de dix mille âmes ; sinon `hers` quand la filiation est `mother`, `his` dans les autres cas.

**`inheritance`** :

| Condition | Cran | Pourquoi |
|---|---|---|
| forme `bands`, ou forme `temple` pour les terres du temple | `none` | il n'y a rien à transmettre que le groupe ne tienne déjà |
| `kinship` haute et (la terre manque, ou forme `lineages`) | `undivided` | la maison est la propriétaire ; on n'en sort pas sa part |
| filiation `mother` et `kinship` qui n'est pas basse | `daughter` | la maison passe par les filles |
| `rank` haute, ou la terre manque | `eldest` | un domaine partagé ne tient plus son rang |
| la terre abonde (une ville jeune, une frontière) et `freedom` haute | `youngest` | les aîné·es partent tôt s'établir ; qui reste garde les parents et la maison |
| sinon | `partition` | |

**`exchange`** : `none` si `union_choice` est haute et `kinship` basse ; `bridewealth` si l'union est `many_wives` (les épouses sont recherchées, les maisons se les disputent) ; `dowry` si l'héritage est `eldest` ou `partition` et la ville a des classes (formes `orders`, `castes`, `merchant`, `scribal`) : la dot est la part d'héritage de la fille, donnée d'avance (Goody, relu) ; `service` si la ville est pauvre ou de forme `bands` ; sinon `bridewealth` : la maison qui perd une personne et son travail est dédommagée.

**`authority`** : `elders` si `ancestors` est haute ou la résidence `longhouse` ; `mothers_kin` si la filiation est `mother` ; `couple` si `freedom` est haute ou `kinship` basse ; sinon `father`. Ce que chaque genre peut faire dans la maison (posséder, témoigner, quitter) reste la table des droits du §2.6 : `authority` dit qui tranche, pas qui a des droits.

**`rearing`** : `community` si `mutual_aid` est haute et la forme `bands` ou l'union `group` ; `house` si la résidence est `longhouse` ; `mothers_kin` si la filiation est `mother` et la résidence n'est pas `his` ; sinon `parents`.

**`union_age`** : `late` si la longévité de l'espèce dominante passe 150 ans, ou si l'échange est `bridewealth` et que l'union est `many_wives` ou la ville pauvre (il faut réunir le prix) ; `settled` si la forme est `merchant` ou `orders`, ou l'héritage `eldest` ; sinon `early`. **Jamais avant l'âge adulte** : `early` veut dire « dès la maturité de l'espèce et dix-huit ans au moins », la règle de V4-49, que rien ici ne peut abaisser.

**La cause est au journal.** Les valeurs bougent par pas de dix ans dans la couche `moeurs` (§1.15). À chaque pas, cette couche recalcule la parenté avec les valeurs d'avant et celles d'après ; quand un cran change, elle écrit un événement `kinship_shift` qui nomme l'axe, l'ancien cran, le nouveau, et la condition qui a basculé (« la terre manque depuis vingt ans », « les possédants tiennent le tiers de la richesse »). Rien n'est gardé pour cela : les deux états sont dans la main de la couche au moment du pas. **Au plus un axe change par ville et par pas**, le premier dans l'ordre de la table du §4.2 ; les autres attendent le pas suivant. C'est ce qui fait qu'une parenté ne se renverse pas en une nuit.

### 4.4 L'adoption, les enfants nés hors union, les secondes unions

- **L'adoption** existe partout (la relation `adopted_by` du wiki, déjà lue par le foyer). Ce qu'elle vaut pour l'héritage suit `kinship` : basse, l'enfant adopté hérite comme un autre ; haute, il ou elle hérite seulement si la maison n'a pas d'autre héritier. Une maison sans enfant en `undivided` ou `eldest` adopte **toujours** un neveu, une nièce ou un·e adulte de valeur : c'est la suite ordinaire d'une lignée qui s'éteint, avant la crise `no_heir`.
- **Les enfants nés hors union** suivent l'usage `children` de V4-49 (`outcast`, `lesser`, `equal`) : `equal` hérite, `lesser` hérite après tous les autres, `outcast` n'hérite pas et porte un tort (§4.7).
- **Qui survit à son conjoint** suit `inheritance` et `authority` : en `father` et `eldest`, la veuve dépend de l'héritier ; en `mothers_kin`, le veuf retourne chez les siens ; en `undivided`, rien ne change, la maison continue ; en `couple`, qui survit garde tout jusqu'à sa mort. Se remarier suit l'usage `separation` : là où se séparer est `forbidden`, le veuvage se porte à vie.
- **Le lévirat** (épouser la veuve de son frère) n'est pas un cran : c'est ce que fait d'elle-même une maison `father` à `bridewealth`, qui a payé et ne veut pas perdre. Le moteur le propose comme l'union arrangée la plus probable d'une veuve dans ces villes, rien de plus.

### 4.5 La loi et l'usage

La parenté est un **usage**. La loi d'un État peut le contredire, et c'est là que naissent les histoires. Quatre lois de famille entrent dans le catalogue des lois du §2.7, avec leurs gagnants et leurs perdants, réclamées et contestées comme les autres :

| Loi | Ce qu'elle impose | Qui la réclame | Qui y perd |
|---|---|---|---|
| `one_spouse` | une seule union reconnue | le clergé d'une foi qui tient le couple pour sacré ; qui travaille, dans une ville `many_wives` (les hommes sans épouse) | les possédants à plusieurs épouses (rang −1) |
| `equal_shares` | le partage forcé entre tous les enfants | les cadet·tes, qui travaille | les maisons à domaine (rang −1, bourse −1) |
| `entail` | le domaine indivisible, à un seul héritier | qui possède, la couronne (des vassaux solides) | les cadet·tes (bourse −1) |
| `no_bride_price` | ni dot ni prix : l'union ne s'achète pas | un courant d'idées à `freedom` haute | les maisons qui en vivaient (bourse −1) |

Une loi qui contredit l'usage ne change pas la parenté de la ville : elle crée un **écart**, que le moteur lit comme le §1.4 lit un délit de coutume. La seconde épouse existe toujours, mais elle n'a pas de droits devant un tribunal, ses enfants tombent sous l'usage `children`, et la chose se sait ou se cache (un secret de famille de plus pour V4-239). La loi ne finit par changer l'usage que d'une façon : **tenue trente ans** sans être abrogée, elle l'emporte au pas suivant de la couche `moeurs`, qui écrit la bascule de l'axe concerné avec sa cause, « la loi, tenue une génération » (les lois sont datées ; trente ans est un choix maison). Abrogée avant, elle ne laisse que ses secrets. Le détail de la double vie sous la loi appartient à V4-282.

**Le trône parle la même langue.** Les lois de succession ne changent pas ; la correspondance est écrite une fois : `primogeniture` est l'héritage `eldest` appliqué au trône, `partition` est `partition`, et `election` et `designation` n'ont pas d'équivalent domestique. `ELIGIBLES` se lit avec `descent` : un État né dans une ville à filiation `mother` naît avec `women`, à filiation `father` avec `men`, à filiation `both` avec `all`, **au moment de sa fondation seulement** ; ensuite la loi du trône vit sa vie (§23 de l'histoire du monde) et peut s'écarter de l'usage des maisons. Un trône `primogeniture` au-dessus de maisons `partition` est un écart comme un autre, que les maisons nobles vivent mal.

### 4.6 Les âges de la vie

Quatre axes de plus, déduits de la même façon, dans la même fonction. Les âges eux-mêmes viennent de l'espèce (`longevite.ts`) : ceci est ce qu'on en fait.

| Axe | Crans | D'où il vient |
|---|---|---|
| `childhood` | `home` · `apprenticed` · `schooled` | `schooled` si `knowledge` haute et la ville a une école ; `apprenticed` si `craft` ou `commerce` haute, ou des guildes ; sinon `home` (l'enfant apprend en aidant les siens) |
| `coming_of_age` | `rite` · `service` · `union` · `none` | `service` si `warlike` haute ou une armée de conscrits (un temps d'armes ou de corvée) ; `rite` si `ancestors`, `piety` ou `kinship` haute (la forme du rite est celle du §1.6) ; `union` si `union_age` vaut `early` et `kinship` haute (on est adulte quand on est uni) ; sinon `none` |
| `old_age` | `rule` · `honoured` · `set_aside` | `rule` si `authority` vaut `elders` ; `set_aside` si `novelty` haute et `ancestors` basse, ou une ville en disette depuis cinq ans ; sinon `honoured` |
| `care` | `kin` · `house` · `guild` · `temple` · `nobody` | qui recueille les orphelins, les veufs et les veuves, les vieilles gens sans enfants : `house` si la résidence est `longhouse` ; `temple` si `piety` haute et un temple ; `guild` si la forme est `merchant` ; `kin` si `kinship` n'est pas basse ; sinon `nobody` |

- **L'enfance ne se met pas en scène.** Un enfant est un fait du foyer : son âge, qui l'élève, ce qu'il apprend. Aucune action intime, aucune union, aucun rite d'union ne le concerne, quels que soient les réglages de contenu (règle de V4-49, répétée ici parce que `union_age` existe).
- **`coming_of_age`** donne au personnage et aux PNJ leur entrée dans la classe d'âge (`age_set`, §2.2) et, là où il vaut `service`, un passé commun avec celles et ceux de la même année.
- **`care = nobody`** est ce qui remplit la part « à l'écart » de la ville : c'est une cause, lue par la condition matérielle des personnes (V4-273), pas un effet chiffré de plus.
- **`old_age = set_aside`** est un fait et un jugement, jamais une mise à mort : la pratique d'abandonner ses vieilles gens n'entre pas au catalogue.

### 4.6 bis Les naissances (demande de l'auteur, 31 décembre ; code : V4-387)

**Ce qui existe** (vérifié le 31 décembre). Une ville croît vers ce que sa terre nourrit (`sim/population.ts`). Le rythme dépend de l'espèce : une espèce qui vit longtemps a peu d'enfants (V4-41, `worldgen/longevite.ts`). Il dépend des usages : unions arrangées et plaisir (`facteurDesNaissances`, V4-49), âge de l'union et unions à plusieurs maris (`naissancesDe`, V4-330). Deux lois existent : la loi sur les naissances (`birth_law`, croissance × 0,75) et la prime aux naissances (`birth_reward`, × 1,25). Un foyer calculé a 3,2 enfants sous mille habitants, 2,8 sous dix mille, 2,3 au-delà. L'adoption existe (§4.4), et l'enfant de deux espèces aussi (V4-34).

**Ce qui manque** : la richesse du foyer ne change rien ; les enfants morts jeunes ne sont pas comptés ; rien sur le fait de limiter les naissances ; rien sur les couples qui ne peuvent pas avoir d'enfant ensemble ; et les deux lois ont des effets posés sans source.

**1. La richesse du foyer.** Avant la baisse des naissances, les maisons aisées ont **plus** d'enfants qui survivent que les pauvres : on s'y unit plus tôt, on y nourrit mieux, on y perd moins de petits. Après, le lien se retourne ou s'efface ; l'instruction, elle, fait baisser les naissances aussi loin qu'on la mesure (Skirbekk 2008, revue de 129 jeux de données). Le moteur le dit en deux temps :

| La ville | Foyer pauvre | Foyer moyen | Foyer aisé |
|---|---|---|---|
| ordinaire (peu d'école, on meurt jeune) | × 0,85 | × 1 | × 1,2 |
| instruite et soignée (le savoir du §8 haut **et** le soin du §7 présent) | × 1,1 | × 1 | × 0,85 |

Les facteurs sont des **choix maison** bornés par le sens que donne la source ; ils portent sur les enfants **vivants** du foyer calculé. Une ville passe d'une ligne à l'autre d'elle-même, par son histoire : c'est une transition des naissances qui émerge, sans qu'on la pose.

**2. Les enfants morts jeunes.** Le foyer calculé dit, pour une mère, combien d'enfants elle a eus et combien vivent : la part perdue suit la misère de la ville, les épidémies de la génération, et baisse là où le soin existe (une sage-femme, un temple qui soigne, la magie courante du §8). Rien n'est gardé : cela se tire avec le foyer. C'est un fait de deuil pour une personne (`specs/vie-du-monde.md`), jamais un détail conté sans raison.

**3. Les politiques de naissance.** Les revues d'études d'aujourd'hui s'accordent : une aide en argent déplace surtout la **date** des naissances, avec un effet durable faible ; ce qui tient, c'est la garde des enfants (Bergsvik, Fauske et Hart 2021). Donc :
- `birth_reward` (la prime) : × 1,10 pendant dix ans, puis × 1,03. L'actuel × 1,25 est trop fort.
- une forme nouvelle de la dépense (§7), **les enfants gardés** (crèche de guilde, de temple, de quartier) : × 1,08 durable, et les mères au travail. Ce n'est pas une loi de plus : c'est un poste de dépense.
- `birth_law` (la limite) : × 0,75 reste plausible pour une loi **contrainte**, mais elle a un prix qu'on ne comptait pas : des enfants cachés (l'envers de la loi, §6), des abandons, et là où la maison passe par les fils (`descent`), moins de filles une génération plus tard. Elle n'a d'effet que selon l'emprise du régime (§2.4).
- ce qui pèse plus que toute loi : l'âge de l'union (déjà lu), l'instruction, le coût du logement (§10.4), la paix.
Changer ces coefficients **change les histoires** : attend le banc (V4-262).

**4. Limiter les naissances.** Quatre pratiques ajoutées à la liste du §1.4, chacune avec son jugement gradué et son statut dans la loi : les remèdes qui empêchent (des plantes du catalogue, `nature/usages.ts`), interrompre une grossesse, confier l'enfant (au temple, à une nourrice, à une autre maison), l'abandonner. Interdites, elles passent à l'envers de la loi (§6), avec leurs lieux et leurs risques.

**5. Avoir un enfant autrement.** Pour deux hommes, deux femmes, un couple qui ne peut pas, une personne seule. Cinq voies, toutes **possibles partout** ; ce que la ville en pense suit les usages de l'intime (V4-49) et `kinship` :

| Voie | Ce que c'est | Ce qui la règle |
|---|---|---|
| **adopter** | existe (§4.4) | `kinship` pour l'héritage |
| **porter pour d'autres** | une parente, une amie, ou une femme payée porte l'enfant | par don dans la parenté là où `kinship` est haute ; par contrat là où le commerce l'emporte ; par contrainte (une servante, une personne asservie, §5) là où la servitude existe, et c'est alors un tort |
| **un père ou une mère de naissance choisie** | un ami, un frère, un homme payé donne ; une femme porte pour elle-même avec le don d'un autre | secret ou public selon l'usage `children` ; qui a donné n'a aucun droit là où la coutume le dit, et peut en réclamer ailleurs |
| **élever à plusieurs** | deux couples, ou trois adultes, font et élèvent ensemble | les unions `group` et `free` du §4.2 |
| **par un rite** | un rite ou un sort donne un enfant à deux personnes qui ne le pourraient pas | réglage du monde : aucun, rare et cher (un temple, une puissance), courant |

L'enfant est celui du foyer qui l'élève ; son rang suit l'usage `children` (`equal`, `lesser`, `outcast`) selon que la ville reconnaît ou non cette voie. Le foyer calculé tire ces voies à graine fixe, à des fréquences qui suivent les usages de la ville : les couples de même sexe y ont des enfants sans que personne ait eu à l'écrire.

**6. Ce que le personnage voit et peut faire.** Avoir un enfant par chacune de ces voies, avec les mêmes règles qu'un PNJ ; être sollicité pour porter ou pour donner, accepter ou refuser ; un contrat dit ce que chaque partie doit. Les suites sont des intrigues ordinaires (thème 12) : celle qui a porté veut garder l'enfant, celui qui a donné revient vingt ans plus tard, un héritier conteste. **Garde-fous** : adultes seulement (la règle de V4-49), consentement dit, tout contenu dur suit les réglages de la partie, et rien de cela n'est conté sans que le moteur l'ait décidé.

**7. Les espèces.** Le rythme de chaque espèce vient déjà de sa longévité. Une espèce peut en plus avoir sa façon (des jumeaux fréquents, une saison, une couvée) : une ligne de donnée par espèce, vide par défaut, que le MJ remplit.

**Sources.** Skirbekk, « Fertility trends by social status », *Demographic Research* 18, 2008 (résumé lu ; la phrase sur l'avant-transition à relire dans le texte) ; Bergsvik, Fauske et Hart, « Can Policies Stall the Fertility Fall? », 2021 (résumé lu). De mémoire, à vérifier : Hajnal 1965 sur l'âge de l'union en Europe ; Clark 2007 sur la descendance des maisons aisées en Angleterre ; les effets de la limite des naissances en Chine sur le rapport des sexes.

**Fixé en codant (V4-387, le foyer calculé : `family/naissances.ts`, `family/naissancesEnVille.ts`).** Tout ceci ne se lit que là où la parenté vit (réglage `parente`). « Instruite et soignée » : on y lit beaucoup, ou les métiers lisent et il y a une école, et quelqu'un y soigne hors de la maison. Choix maison, tous dans `naissances.ts` : 30 % des enfants meurent jeunes (+10 points avec la misère ou la faim, +10 avec une épidémie, −10 avec le soin, −10 avec la magie courante, entre 5 et 50 %), un quart de plus chez les pauvres, un quart de moins chez les riches ; 8 % des couples ne peuvent pas avoir d'enfant ensemble ; un couple de même genre en élève selon l'accueil de la ville (5, 10, 35 ou 60 % de réprimé à ordinaire) ; une personne seule sur cinq qui élève un enfant l'a voulu ainsi. Seul le nombre des enfants perdus se dit : ils n'ont ni nom ni page. L'adoption vaut partout ; les autres voies donnent, là où la ville ne les reconnaît pas, le rang d'un enfant né hors union, et ne se disent alors qu'en confidence. Le réglage du rite est le champ `rites` du monde ; la façon d'une espèce, le champ `births` de sa fiche (`twins`, `season`, `litter`).

**Fixé en codant (V4-387, les pratiques et le personnage : `rules/enfantsDuPersonnage.ts`, `services/enfantsDuPersonnage.ts`).** Les quatre pratiques du point 4 sont `prevent_birth`, `end_pregnancy`, `entrust_child` et `abandon_child` : des affaires de foyer (`duFoyer`), donc hors des scandales et des doctrines, pour que l'histoire déjà vécue ne change pas. Interdits, les remèdes passent par la contrebande. Leur usage pèse de × 0,9 à × 1,05 sur les enfants d'un foyer (choix maison). Le personnage demande un enfant en le disant, à une personne présente, à un temple, ou à personne pour une adoption ; il y a aussi l'enfant du couple, sans détour. Un don demande une amitié de 40 (25 là où la parenté compte), un contrat vaut l'attente entière au train de vie modeste, moitié à l'accord, moitié à l'arrivée (une semaine pour qui donne) ; un rite, 100 po s'il est courant, 1 000 po s'il est rare. L'attente est de neuf mois sur douze, un mois pour une adoption. **Le personnage ne peut contraindre personne** : la voie forcée n'existe que comme un fait de la ville. On le sollicite au plus une semaine sur dix, par couple ami sans enfant. Les suites sont trois gabarits de maison : `enfant_garde` (8 % des dons, 20 % des contrats, 50 % sous la contrainte), `donneur_revient` aux vingt ans, `rang_conteste` à la mort du chef.

**Fixé en codant (V4-387, l'histoire : `politiquesDesNaissances.ts`).** Le point 3 ne vaut que là où la parenté vit ; ailleurs, les deux lois gardent leurs effets d'avant. La limite tient à moitié sous une emprise ordinaire, entière sous une main ferme, pas du tout quand le pouvoir laisse faire. Les enfants cachés sont un interdit de plus de la page (`custom:extra_child`), voulu là où la famille et la liberté comptent. Que la garde des enfants rende les mères au travail se dit, sans effet chiffré sur les gages.

### 4.7 Ce que cela change

Chaque ligne dit son canal (§31.5 de l'histoire du monde) et sa source.

| Ce qui change | La règle | Canal | Source |
|---|---|---|---|
| La taille du foyer | `longhouse` : trois à cinq couples et leurs enfants sous un toit ; `many_wives` chez les possédants : deux à quatre épouses ; `apart` : le couple et ses enfants ; `undivided` : les frères et sœurs adultes restent | écran (la famille), décision du moteur (le foyer calculé) | choix maison |
| Les naissances | un facteur de plus à côté de `facteurDesNaissances`, borné à ±10 % : `many_husbands` −10 %, `union_age = late` −8 %, `early` +5 % | décision du moteur (la démographie) | la polyandrie fait moins de naissances par maison : Goldstein, relu ; les chiffres sont un choix maison |
| Les hommes sans épouse | en `many_wives`, leur part (au plus un homme sur cinq) grossit ce qui recrute déjà : les compagnies et les pillards (`bandes`), le risque du groupe « qui travaille » dans la contestation (§2.9, risque −0,05) | décision du moteur, nouvelle | Henrich, Boyd et Richerson 2012, relu : l'effet sur la violence est leur thèse, discutée ; il vaut donc **zéro** sur la sûreté de la ville, et seul le recrutement est compté (choix maison) |
| Les cadet·tes sans terre | en `eldest` et `entail`, chaque maison donne des adultes sans part : ils et elles nourrissent le clergé, l'armée, les compagnies, la migration vers une ville jeune (les réponses aux crises existantes) et sont un vivier d'aventuriers | décision du moteur, fait pour la plume | choix maison |
| Le morcellement | en `partition`, quand la terre manque, la part « qui possède » maigrit d'une génération à l'autre au profit de « qui travaille » ; quand la terre abonde, rien | décision du moteur (les parts de classes) | choix maison |
| Qui possède | `daughter` et `mothers_kin` : les maisons sont au nom des femmes ; le droit de posséder du §2.6 se lit avec | écran (la ville, la maison) | choix maison |
| Les alliances entre maisons | `facteurDesAlliances` existe ; l'échange s'y ajoute : `dowry` rapproche des maisons de même rang, `bridewealth` et `service` laissent une dette entre deux maisons tant que le prix n'est pas payé | décision du moteur, événement de la ville | choix maison |
| Trois torts de plus | le cadet ou la cadette sans part (`eldest`, `entail`), le sort de qui survit à son conjoint (`father`), l'enfant mis à l'écart (`children = outcast`) : ce sont des torts au sens des intrigues, portés par des proches calculés | intrigue (V4-239), fait pour la plume | choix maison |
| Le fil de vie | l'âge d'union, qui élève, le service, le veuvage posent les étapes du fil de vie d'une personne | lu par V4-273 | sans objet |

**Fixé en codant (V4-330).** `many_husbands` vaut −10 % quel que soit l'âge des unions : c'est leur nombre qui borne les naissances. Le morcellement joue le temps qu'une ville sans terre quitte `partition`, ou tant que `equal_shares` l'y tient. Ces effets tiennent en trois nombres par ville dans l'instantané (`history/sim/foyers.ts`), relus une fois par génération ; la parenté reste déduite. Une loi de famille ne pèse, et ne se conteste, que là où l'usage la contredit encore. Sous `one_spouse`, les enfants des autres unions passent pour nés hors union.

**Ce qui n'a pas d'effet.** La filiation, la résidence et l'autorité ne changent **ni la richesse ni la stabilité** d'une ville. La thèse de Todd, qui lie le type familial à l'idéologie d'un pays, est discutée : elle vaut zéro, et le régime continue de se déduire du §2.4 sans lire la parenté.

### 4.8 Ce que le foyer calculé en fait

`ContexteFamilial` reçoit un champ optionnel de plus, `parente`, la parenté déduite de la ville. **Absent, le calcul d'aujourd'hui ne change pas d'un octet** : c'est ce qui garde les parties en cours.

| Ce que le calcul fait aujourd'hui | Ce qu'il fait avec une parenté |
|---|---|
| un seul conjoint tiré | `many_wives`, `many_husbands` : des conjoints en plus pour les seuls foyers qui y ont droit (§4.3), tirés à graine fixe, identifiants `kin:<ancre>:spouse:<rang>` (le rang existe déjà) ; `group` : deux à quatre adultes liés ; `free` : comme aujourd'hui, la situation de V4-49 décide |
| 2,3 à 3,2 enfants par couple | la même moyenne **par mère**, fois le facteur des naissances |
| le nom tiré d'après l'ancre (`nomDuProche`) | le nom de maison suit `descent` : celui du père, de la mère, ou les deux accolés |
| les parents de l'ancre | la résidence dit **quels** parents vivent sous le même toit : ceux de l'époux (`his`), de l'épouse (`hers`), aucun (`apart`), tout le lignage de la ligne de `descent` (`longhouse`) |
| `heritierDe` : l'aîné vivant | l'héritier selon `inheritance` : l'aîné·e ; personne en particulier (`partition`, `undivided`, `none`) ; le ou la plus jeune ; la fille aînée. En `partition`, `undivided` et `none`, la maison n'a pas d'héritier unique et les querelles d'héritier de V4-239 deviennent des querelles de partage |
| un adulte de plus dans une maison noble | inchangé |

**Fixé en codant (V4-329).** Le foyer porte le genre de chacun, là seulement où la parenté vit ; les pronoms d'une fiche l'emportent. Des coépouses sont des `coConjoints`, leurs enfants des `autresEnfants`. Les époux d'une même femme sont des frères de la même fratrie. Le toit (`toitDe`), l'héritage (`heritiersDe`), le nom et les trois torts sont dans `family/heritage.ts` ; les querelles de partage ont leur gabarit, `part_refusee`.

**Se reconnaître reste vrai** : la famille d'un proche est toujours celle de son ancre vue depuis lui. Une coépouse calculée depuis l'ancre retrouve les mêmes coépouses, parce qu'elle projette le même foyer. **Le wiki l'emporte toujours** : une relation écrite remplace la part calculée qu'elle contredit, comme aujourd'hui.

### 4.9 Ce que le personnage voit et peut faire

Le personnage et les PNJ suivent les mêmes règles : tout ce qui suit vaut pour un PNJ qui demande, hérite ou adopte, avec les mêmes fonctions.

- **Ce qu'il voit.** Le bloc « Ville » dit la parenté en une ou deux phrases, à la suite des usages (`phrasesDesUsages`), et seulement les axes **qui s'écartent des mœurs de sa ville d'origine**, comme les usages singuliers aujourd'hui. Ce qu'il sait d'une ville étrangère suit les facettes de connaissance (`facetteDeLUsage`) : on apprend les usages d'une ville en y vivant ou en le demandant. La fiche d'une personne montre sa famille avec ses mots justes : coépouse, oncle maternel, aîné·es de la maison.
- **Demander une union** (`demandeEnMariage`, V4-49) veut maintenant dire quelque chose de précis, que l'écran annonce **avant** la demande : qui répond (l'usage `arranged_by`, inchangé) et **ce qui s'échange**. `dowry` : la maison de l'épouse donne ; `bridewealth` : la maison de l'époux paie ; `service` : une saison à un an de travail chez les beaux-parents, que le jeu traite comme un emploi ; `none` : rien. Le montant vient des règles, jamais de l'IA : **un an du train de vie de la maison qui reçoit** (les trains de vie de V4-97), un choix maison. Un prix qui n'est pas payé est une dette entre deux maisons.
- **Une seconde union** est possible là où `unions` l'admet et où le personnage y a droit en pratique (§4.3) : il faut l'accord du ou des conjoints déjà là, qui se joue comme une demande (les seuils de V4-49). Être demandé·e comme second conjoint se refuse sans suite.
- **Où l'on vit** : la résidence dit quelle maison s'ouvre au personnage uni. `his`, `hers`, `longhouse` lui donnent un toit et des obligations (l'autorité de la maison peut lui demander un service) ; `apart` ne lui donne rien.
- **Hériter.** À la mort d'un parent, la règle de la ville où se tient la maison s'applique au personnage comme aux autres : en `eldest`, un personnage cadet ne reçoit rien et le sait d'avance ; en `partition`, sa part ; en `undivided`, sa place dans la maison tant qu'il y reste. Il peut contester un partage devant qui juge (§2.5).
- **Adopter et être adopté·e** : une maison sans héritier peut le proposer à un personnage adulte qu'elle estime (amitié haute, service rendu). C'est une proposition du moteur, avec ce qu'elle ouvre (un nom, un toit, un héritage) et ce qu'elle lie (les torts de la maison deviennent les siens).
- **L'étranger.** L'union se noue selon l'usage **de la ville où elle se célèbre** et la loi de son État ; ce qu'elle vaut ailleurs suit la ville d'ailleurs. Deux épouses reconnues ici, une seule là-bas : l'écart est un fait que les PNJ de là-bas jugent (§1.5).
- **Au récit**, la parenté arrive comme des faits pour la plume : « chez les Hauts-Prés, la maison passe par les filles » ; jamais une liste d'axes.

**À la mise en code (V4-331)**, choix maison : l'annonce est la première demande, la vraie est la seconde ; on paie tout le jour des noces ou l'on doit tout ; le service dure une saison, six mois ou un an selon l'aisance de la maison ; la maison attend chaque mois trois jours de travail ou le prix d'une semaine, et ferme sa porte au troisième oubli ; ce qui passe d'une maison vaut un an de son train de vie ; la fiche ne dit pas encore de quelle ville vient le personnage, la comparaison se fait donc à une parenté ordinaire.

### 4.10 Quatre sociétés, de bout en bout

**Une société à plusieurs épouses : Sarranque.** Ville de foire, riche, `rank` haute, `couple` haute (usage `several`), les possédants tiennent quatre dixièmes de la richesse. Déduit : `many_wives`, `father`, `his`, `eldest`, `bridewealth`, `father`, `parents`, `late` (le prix est lourd, les hommes pauvres attendent). Un foyer sur cinq a deux à quatre épouses ; un homme sur sept n'en aura pas. Ils s'engagent aux compagnies : la ville recrute facilement, et son groupe « qui travaille » est plus prompt à contester. Le clergé d'une foi venue du nord réclame `one_spouse` ; si la loi passe, les secondes épouses perdent leurs droits devant le tribunal, pas leur maison, et la ville compte un secret de plus par grande maison. **Le personnage**, homme sans fortune, apprend à l'écran que demander la main de la fille d'un marchand coûte un an du train de vie de cette maison ; riche, il peut demander une seconde union si la première épouse y consent ; femme, on peut la demander comme seconde épouse, et elle refuse sans suite.

**Une société à plusieurs époux : le Val d'Estène.** Haute vallée, terres à saturation depuis trente ans, `kinship` haute, usage `several`. Déduit : `many_husbands`, `father`, `longhouse`, `undivided`, `bridewealth`, `elders`, `house`, `early`. Les maisons à terre marient deux ou trois frères à une seule épouse ; le domaine ne se partage jamais ; les naissances baissent d'un dixième, et la vallée tient sur ses terres sans famine. Il reste des femmes sans époux : elles tiennent les métiers, le temple, ou partent. Un frère cadet qui trouve mieux ailleurs s'en va (la cause de rupture qu'observe Goldstein) : c'est un départ au journal de la maison. **Le personnage** qui épouse dans une maison du Val épouse aussi une place parmi des frères, sous l'autorité des aîné·es ; s'il est le cadet d'une maison, la demande de son aîné vaut pour lui, et il peut partir.

**Une société où la maison passe par les mères : les Hauts-Prés.** Ville pauvre de bergers, les hommes sont en estive la moitié de l'année, `warlike` moyenne. Déduit : `one`, `mother`, `hers`, `daughter`, `service`, `mothers_kin`, `mothers_kin`, `early`. La maison est au nom de la mère et passe à la fille aînée ; l'époux vient vivre chez elle après une saison de service ; l'oncle maternel élève et répond des enfants. L'État, lui, est né d'une conquête venue de la plaine : son trône est `primogeniture` et `men`. L'écart est là, et il se voit : un gouverneur veut traiter avec « le chef de maison » et on lui présente une femme et son frère. **Le personnage** homme qui épouse aux Hauts-Prés doit une saison de travail et n'aura pas de maison à lui ; ses enfants porteront le nom de leur mère. Veuf, il retourne chez les siens.

**Une société à maisons indivises : Corvelune** (les gens du §2.11). Forme `lineages`, `kinship` et `ancestors` hautes. Déduit : `one`, `father`, `longhouse`, `undivided`, `bridewealth`, `elders`, `house`, `early`. Neuf maisons longues, quatre couples chacune ; personne ne possède en propre ; les aîné·es tranchent ; les orphelins sont à la maison. On entre dans l'âge adulte par l'épreuve (§1.6) et l'union suit. Il n'y a pas d'héritier à déshériter : les querelles sont des querelles de place, et la seule sortie est la scission, quand une maison trop pleine en fonde une autre (un événement de la ville). **Le personnage** uni à Corvelune reçoit un toit, une table et des aîné·es à qui obéir ; ce qu'il gagne dehors, la maison s'attend à en voir une part, et le garder pour soi est un écart que la maison juge.

### 4.11 Ce qu'on prend aux jeux, et ce qu'on laisse

Cités de mémoire, non relus ce jour.

| Jeu | Ce qu'on prend | Ce qu'on laisse |
|---|---|---|
| Crusader Kings 3 | des doctrines fermées par foi et par culture (nombre de conjoints, héritage, genre des héritiers) ; le partage qui défait un domaine | le mariage comme pur outil de joueur : ici la maison d'en face décide d'après ses usages |
| Dwarf Fortress | les unions et les familles sortent des valeurs et de l'histoire, personne ne les règle | l'opacité : ici chaque bascule a sa cause au journal |
| RimWorld Ideology | des préceptes lisibles sur le couple, que les personnes jugent | des malus d'humeur fixes par précepte : ici le jugement est celui du §1.5 |

### 4.12 La main du MJ, le réglage, le poids et le gel

- **Le MJ garde la main.** Le bloc `settlement` reçoit un champ optionnel `kinship` (les douze axes, chacun optionnel) : un axe écrit l'emporte sur l'axe déduit, comme pour les usages. Aucune migration : c'est un champ optionnel d'un bloc existant. À signaler à V4-272, qui pose les mœurs de départ par milieu.
- **Un réglage de monde, `parente`** : `simple` (défaut) ou `vivante`. `simple` donne le monde d'aujourd'hui : `unions` suit `couple` sans le préciser, le foyer se calcule comme aujourd'hui, l'héritier est l'aîné. `vivante` ouvre tout ce qui précède. Les réglages de contenu de la partie coupent la **mise en scène** (l'intime), jamais les faits (qui est uni à qui).
- **Le poids.** Rien dans l'instantané, hors les trois nombres par ville de V4-330 : la parenté se déduit. Les événements `kinship_shift` vont au journal comme les autres : au plus un par ville et par pas de dix ans. **Amendé à la mise en code (V4-328)** : un axe ne bascule qu'après deux relectures de suite, à trente ans l'une de l'autre, sans quoi une ville posée sur un seuil change d'usage tous les dix ans ; il en reste environ 16 000 sur Anteau en 2 000 ans, une par ville tous les 85 ans. Le journal n'est pas gardé et la frise reste plafonnée. Le calcul : douze lectures de table par ville tous les dix ans, chaque ville étant relue une fois par génération. Mesuré : la couche `moeurs` passe de 510 à 850 ms sur Anteau quand le réglage est allumé, au-dessus des 750 ms du §1.15 ; rien ne change quand il est éteint. La page garde les seuls faits qu'elle ne peut pas retrouver (la terre, les hommes au loin, la faim), jamais un axe.
- **Aucune couche nouvelle** (gel V4-261). `moeurs` déduit la parenté et écrit les bascules ; `demographie` lit le facteur des naissances ; `societe` lit le morcellement ; `bandes` lit les hommes sans épouse et les cadet·tes ; `politique` porte les quatre lois de famille comme les autres lois.
- **Tant que la convergence existe** (V4-265 non fait) : la parenté du présent se déduit des valeurs du présent, qui convergent déjà ; rien à régler de plus.

### 4.13 Le découpage du code

Quatre tickets, qui attendent le banc V4-262 comme tout le code du thème :

- **V4-328** — la parenté déduite : `worldgen/parente.ts` (les douze axes, les tables du §4.3 et du §4.6, les phrases), la bascule au journal dans `moeurs`, le réglage de monde, le champ du MJ. Opus, tests d'abord.
- **V4-329** — le foyer suit la parenté : `ContexteFamilial.parente`, les conjoints en plus, la résidence, l'héritier par règle, les trois torts (§4.8, §4.7). Opus.
- **V4-330** — la parenté dans l'histoire : le facteur des naissances, les hommes sans épouse, les cadet·tes, le morcellement, les quatre lois de famille (§4.5, §4.7). Opus ; dépend de V4-277.
- **V4-331** — la parenté en jeu : les phrases du bloc « Ville », la demande d'union avec son échange, la seconde union, l'héritage et l'adoption pour le personnage et les PNJ (§4.9). Opus pour les règles, l'écran à Sonnet.

### 4.14 Les sources, et ce qui a été relu

- **Relu ce jour (30 décembre 2026)**, par leurs résumés en ligne : Henrich, Boyd et Richerson, « The puzzle of monogamous marriage », *Phil. Trans. R. Soc. B* 367, 2012 (environ 85 % des sociétés connues ont admis qu'un homme ait plusieurs épouses ; la monogamie imposée réduirait la concurrence entre hommes : c'est une thèse, d'où l'effet à zéro sur la sûreté) ; Goody et Tambiah, *Bridewealth and Dowry*, 1973 (la dot comme héritage donné d'avance aux filles, le prix de la fiancée comme transfert entre deux groupes de parents) ; Goldstein sur la polyandrie fraternelle au Tibet et à Limi (garder le domaine entier là où la terre manque ; les cadets partent quand une autre voie s'ouvre ; d'autres explications existent et sont discutées).
- **De mémoire, non relu** : les fréquences de l'*Ethnographic Atlas* de Murdock pour la filiation et la résidence (elles ne fondent aucun chiffre ici) ; Lévi-Strauss sur l'alliance ; Todd, dont la thèse vaut zéro (§4.7) ; les trois jeux du §4.11.
- **Choix maison** : toutes les tables de conditions du §4.3 et du §4.6, les bornes (un foyer sur cinq, ±10 % sur les naissances, un an de train de vie), et l'ordre des axes. Ce sont des points de départ, à régler au banc.

---

## 5. Le travail et la propriété (V4-281)

Qui possède la terre et l'outil, sur quel lien on travaille, qui fixe le prix du travail, ce qu'on reçoit sans travailler, qui a le droit d'exercer, et comment on prête. Cette section **relie** ce qui existe (les huit formes de servitude, les guildes, les édits, la condition matérielle, les gages) par la seule chose qui manquait : *comment on travaille ici*. Décision : ADR 0203.

### 5.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Ce que la ville produit | les métiers du bloc `settlement` (`trades`), le milieu (V4-40), dix-sept familles de denrées (`economie/familles.ts`) | à qui est le champ, la mine, l'atelier |
| La servitude | huit formes et leur loi par État, la part asservie par ville (`servitude.ts`, V4-219) | les liens de travail **libres** n'ont pas de nom |
| Les guildes | `merchant_guild`, `craft_guilds` et huit autres institutions, avec leurs effets (`societe.ts`, V4-39) | ce que la guilde ferme, et à qui |
| Les édits | sept politiques par famille de denrées (`politiques.ts`, V4-87) | la régie dit que l'État vend, pas qui travaille pour lui |
| Les classes | cinq parts par ville (`CLASSES`) | la part de la richesse que tient « qui possède » |
| La condition d'une personne | aisance, travail (`steady`, `precarious`, `none`), dette et créancier, sept pentes (`condition.ts`, V4-221) | d'où vient ce travail, et ce qui la rattrape quand il cesse |
| Gagner sa vie | train de vie, gages, travail payé du personnage (V4-97) | les gages ne changent pas d'une ville à l'autre selon la façon d'y travailler |
| Prêter | la pratique `usury` et son jugement (§1.3), la dette d'État (V4-48), la servitude pour dettes, le crédit des guildes | le prêt entre deux personnes n'a pas de règle |

### 5.2 Cinq secteurs, trois questions

Dix-sept familles de denrées sont trop fines pour dire qui possède : une ville ne change pas de régime entre le grain et les légumes. Le travail se décrit par **secteur**, une liste fermée de cinq, et chaque famille appartient à un seul :

| Secteur | Familles de denrées | Ce qu'on y possède |
|---|---|---|
| `land` | `grain`, `produce`, `meat`, `livestock` | la terre, les bêtes |
| `wilds` | `fish`, `timber` | l'eau, le bois, la pâture, la chasse |
| `mines` | `stone`, `iron`, `salt`, `precious` | le filon, la carrière, le marais salant |
| `workshops` | `cloth`, `craft`, `drink`, `remedies`, `luxury`, `drugs` | l'atelier, l'outil |
| `trade` | `spices` et tout ce qui se revend sans se faire ici | le navire, la caravane, l'entrepôt |

Pour chaque secteur présent dans une ville, **le régime de travail** répond à trois questions, par trois axes fermés, **déduits et jamais stockés** :

| Axe | Crans | En clair |
|---|---|---|
| `owner` | `self` · `house` · `temple` · `crown` · `commons` · `guild` · `company` | qui possède : chacun le sien ; un maître ou une maison ; le temple ; le prince ou l'État ; la commune ; la guilde ; une compagnie à parts |
| `bond` | `own_account` · `household` · `bonded` · `tenancy` · `apprenticeship` · `wage` · `putting_out` · `cooperative` · `service_due` | le lien : pour soi ; en famille ; asservi ; à part de fruits ou à loyer ; apprenti puis compagnon ; à gages ; à la tâche, chez soi, pour un marchand ; en coopérative ; en service dû au groupe |
| `wage_setter` | `custom` · `guild` · `crown` · `market` | qui fixe le prix du travail |

**Rien n'est doublé avec la servitude.** `bonded` ne nomme aucune forme : il dit que ce secteur tourne surtout par la part asservie, et la forme est celle que la ville a déjà (`chattel`, `serfdom`, `corvee`…, V4-219). La corvée et le servage restent donc des formes de servitude, pas des liens de plus.

Le lien d'un secteur est son lien **dominant**. Une ville `bonded` sur ses mines a aussi des contremaîtres à gages ; le moteur ne les compte pas à part.

### 5.3 D'où vient chaque axe

Comme au §4.3 : des tables ordonnées, la première ligne vraie l'emporte, aucun tirage. Les entrées sont les valeurs (§1.2), la forme de société (§2.3), les institutions, les édits, la loi de servitude et la part asservie, la taille de la ville.

**`owner`**, par secteur :

| Secteur | Dans l'ordre |
|---|---|
| `land` | `temple` si la forme est `temple` · `commons` si la forme est `bands` ou `lineages`, ou si `mutual_aid` est haute et `rank` basse · `crown` si un édit `state_run` porte sur le grain · `house` si la forme est `slave` ou `castes`, ou `rank` haute · sinon `self` |
| `wilds` | `crown` si l'emprise (`reach`) est à son plus haut · `house` si `rank` est haute (réserves, chasses gardées) · sinon `commons` : le bois, l'eau et la pâture sont à tous ceux d'ici |
| `mines` | `crown` si un édit `state_run` ou `monopoly` porte sur la famille · `company` si la forme est `merchant` · `commons` si la forme est `bands` ou `lineages` · sinon `house` |
| `workshops` | `guild` si `craft_guilds` vit dans la ville · `temple` si la forme est `temple` · `house` si la forme est `slave`, ou si `commerce` est haute sans guilde (le marchand donne l'ouvrage) · sinon `self` |
| `trade` | `crown` si un édit `state_run` ou `monopoly` porte sur la famille · `guild` si `merchant_guild` vit dans la ville · `company` si `commerce` est haute et la ville passe dix mille âmes · sinon `self` |

**`bond`**, d'après le propriétaire :

| `owner` | Dans l'ordre |
|---|---|
| `self` | `household` si `kinship` est haute · sinon `own_account` |
| `commons` | `service_due` dans les formes `bands` et `lineages` · sinon `cooperative` |
| `guild` | `apprenticeship` |
| `company` | `wage` |
| `house` | `bonded` si la part asservie de la ville passe un cinquième ou si le servage est admis et le secteur est `land` · `tenancy` sur `land` · `putting_out` sur `workshops` · sinon `wage` |
| `temple` | `bonded` si la servitude de temple est admise · `tenancy` sur `land` · sinon `service_due` |
| `crown` | `bonded` si la corvée ou le travail pénal sont admis · sinon `wage` |

**`wage_setter`** : `crown` si la loi `wage_cap` est en vigueur (§5.7) · `guild` si le lien est `apprenticeship` · `custom` si `novelty` est basse ou si le lien est `household`, `service_due`, `tenancy` ou `bonded` · sinon `market`.

**La cause est au journal.** La couche `societe` recalcule à son pas ; quand un cran change, elle écrit un événement `labour_shift` (ville, secteur, axe, ancien, nouveau, cause). **Un seul secteur change par ville et par pas.** Rien n'est gardé pour cela.

### 5.4 La part des possédants

Le moteur n'avait pas de mesure du partage. Elle se déduit, sans rien stocker : `partDesPossedants(ville)` est la moyenne, pondérée par le poids de chaque secteur dans les métiers de la ville, de ce que le propriétaire retient du fruit du travail :

| Régime du secteur | Part retenue par « qui possède » |
|---|---|
| `house` et `bonded` | 0,6 |
| `house` et `tenancy` | 0,5 |
| `house` et `wage` ou `putting_out` ; `company` | 0,4 |
| `guild` | 0,3 (aux maîtres) |
| `crown`, `temple` | 0,3, qui vont à la caisse de l'État ou du temple, pas à une classe |
| `self` | 0,15 |
| `commons` | 0,1 |

Ces nombres sont un **choix maison**. C'est cette mesure que lit le §4.3 (« les possédants tiennent plus du tiers de la richesse ») et la bourse des groupes du §2.2.

**Rien ne dérive tout seul.** Le partage change parce qu'un lien change, et un lien change par les causes du §5.6. C'est la lecture retenue de Scheidel (relu, §5.13) : les grands resserrements de l'inégalité viennent de chocs violents, pas d'une pente douce.

### 5.5 Ce qu'on reçoit sans travailler : les portes du secours

Une ville a de zéro à six **portes**, chacune déduite pour elle-même, chacune avec son public. Une personne sans revenu passe par la première qui s'ouvre **pour elle**, dans cet ordre :

| Porte | Elle existe quand | Pour qui | Ce qui la tient, ce qui la ferme |
|---|---|---|---|
| `common_share` la part de chacun | un secteur `commons` en `service_due` | qui est des nôtres (né·e ici, adopté·e, uni·e ici : §4.9) | tient tant que la commune tient (§5.6) |
| `dole` le grain distribué | l'État a une rente (tribut, mine en régie, péage, butin) qui dépasse un seuil par tête, et une voix à ménager (axe `voice` du §2.4 au-delà d'un seul) | les citoyen·nes seulement (axe `belonging`) ; les étrangers et les asservis n'ont rien | payée par la caisse chaque année ; **tombe avec la rente**. La retirer est le tort le plus lourd du §2.9 : on ne reprend pas un acquis sans émeute |
| `guild_chest` la caisse de la guilde | `craft_guilds` ou `merchant_guild` | les membres, leurs veufs et veuves, leurs orphelins | tient avec la guilde |
| `temple_share` la part du temple | `temple_order` ou `relief_house`, et `piety` qui n'est pas basse | tout le monde, les fidèles d'abord | tient avec la richesse du temple |
| `kin` les siens | l'axe `care` du §4.6 vaut `kin` ou `house` | la parenté | toujours |
| `alms` l'aumône | `mutual_aid` n'est pas basse | qui mendie ; la pratique se juge (§1.3) | toujours, et maigre |

Sans porte, la personne descend les pentes de `condition.ts` (voler, se vendre, partir…), comme aujourd'hui. Le secours n'ajoute donc pas un état : il **retarde la pression** d'autant de crans que la porte est large.

**Un revenu pour tous est possible**, et c'est la porte `dole` quand `belonging` ouvre la cité à toute personne qui y vit. Il est tenable tant que la rente par tête le paie : une mine d'argent, un tribut, un détroit à péage. Il tombe quand la rente tombe (le filon s'épuise, les tributaires se révoltent, la route se déplace), et sa chute est une crise. **Il ne change pas l'ardeur au travail** : les essais modernes de revenu garanti sont cités de mémoire et ne montrent pas d'effet net établi ; l'effet vaut donc zéro (garde-fou contre un malus posé sans preuve).

**Précisions du code (V4-332, choix maison).** Le poids d'un secteur est ce que la ville en **produit** (`productionDe`, la somme des familles du secteur), plus un cran de négoce au-delà de deux mille âmes : les cartes ne nomment presque jamais les métiers d'une ville. La régie ou le monopole d'une famille, quelle qu'elle soit, met aussi le négoce à la couronne. Ce que retiennent la couronne et le temple va à leur caisse et n'entre pas dans `partDesPossedants`. Là où chacun reçoit sa part (`common_share`), il n'y a pas d'aumône. La politique `licensed` sur une famille ferme son secteur (`guild_closed`). Le grain distribué demande une rente d'une année de pain par tête, que V4-283 calcule. La bourse des classes lit la part des possédants : les possédants gagnent l'écart à une ville ordinaire (0,2), qui travaille en perd la moitié.

**Précisions du code (V4-333, choix maison).** Les bras **manquent** quand la ville a perdu plus d'un cinquième de ses gens en dix ans (relevés tous les cinq ans), et **abondent** quand sa terre est à neuf dixièmes de sa charge. Un commun tient si la ville a moins de deux mille âmes **ou** vit en bandes ou en lignages (une commune de lignages tient quelle que soit sa taille), sauf si l'entraide y est basse ou si l'enclosure est votée. Les possédants réclament `wage_cap` quand les bras manquent et `enclosure` quand la terre manque (ville pleine et terre lasse) ; l'enclosure jette un vingtième des gens « à l'écart ». En réglage `vivant`, l'effet `richesse` des guildes vaut 1 (elles répartissent, elles n'enrichissent pas). Une bande qui razzie les routes d'une ville lui ôte un vingtième de sa récolte, faute de bêtes de trait. Chaque ville relit son travail une fois en vingt ans, ou aussitôt que ses bras ou ses lois du travail changent ; une bascule soudaine (bras, loi) se dit tout de suite, une bascule lente (valeurs, édit, guilde) doit se lire deux fois de suite avant d'entrer au journal, pour que l'usage ne batte pas au gré d'un seuil (vingt-trois mille bascules en mille ans sur Anteau sans cette règle, sept mille avec). Le grief des morts au travail et celui des maîtres à longue vie ne passent pas encore par la contestation : elle ne connaît que des lois, et un grief sans loi est une brique à venir.

### 5.6 Ce qui fait changer un régime, et ce qui le fait tenir

Tout changement a l'une de ces causes, écrite dans l'événement `labour_shift` :

| Cause | Ce qu'elle fait | Source |
|---|---|---|
| **Les bras manquent** (une épidémie, une guerre, un départ qui ôte un cinquième des gens en dix ans) | sur `land`, `bonded` et `tenancy` glissent vers `wage`, et le prix du travail monte ; les possédants réclament `wage_cap` | la Peste noire et l'ordonnance de 1349, relues : le plafond a été voté et mal tenu |
| **Les bras abondent** (la ville est à saturation) | `wage` glisse vers `tenancy` ou `putting_out` ; le prix du travail baisse | choix maison |
| **Une conquête, des captifs** | la part asservie monte : `bonded` gagne les mines et la terre | la servitude existante (V4-219) |
| **Une guilde naît ou meurt** | `workshops` passe à `guild` et `apprenticeship`, ou en sort | les institutions existantes (V4-39) |
| **Un édit** `state_run` ou `monopoly` | le secteur passe à `crown` | les édits existants (V4-87) |
| **L'enclosure** (loi, §5.7) | `wilds` et `land` en `commons` passent à `house` | choix maison |
| **L'abolition** (la loi de servitude change) | `bonded` passe à `tenancy` ou `wage` ; la part asservie devient « qui travaille » | la loi existante |
| **Les valeurs** bougent | le cran suit, au pas suivant | §1.15 |

**Les communs tiennent, à des conditions.** Un secteur `commons` reste `commons` tant que trois choses sont vraies, tirées des principes d'Ostrom (relus par leurs résumés, §5.13) : on sait **qui en est** (la ville compte moins de deux mille âmes, ou sa forme est `bands` ou `lineages`) ; ceux qui en usent **en font la règle** (`mutual_aid` n'est pas basse) ; et **l'autorité au-dessus le reconnaît** (aucune loi `enclosure`). Qu'une seule tombe, et le secteur bascule au pas suivant. **Un commun n'épuise pas la terre plus vite qu'un autre régime** : la couche `terres` ne lit pas `owner`. La « tragédie des communs » n'est pas un effet du moteur.

**Ce que fait une guilde.** Deux thèses s'opposent : pour Ogilvie (relue), la guilde sert ses membres et ferme le métier ; pour Epstein (de mémoire), elle forme et garantit. Le moteur ne garde que ce qui n'est pas discuté : la guilde **répartit** (ses membres y gagnent, ceux du dehors n'exercent pas). L'effet `richesse` des deux guildes dans `societe.ts` (1,04 aujourd'hui) est un effet contesté : en réglage `vivant`, il vaut 1 ; l'effet `credit` reste. En réglage `simple`, rien ne change.

### 5.7 La loi, et qui a le droit d'exercer

Deux lois entrent au catalogue du §2.7 ; la distribution du grain est une **dépense** et appartient à V4-283.

| Loi | Ce qu'elle impose | Qui la réclame | Qui y perd | Ce qu'elle fait vraiment |
|---|---|---|---|---|
| `wage_cap` | un prix du travail plafonné | qui possède, quand les bras manquent | qui travaille (bourse −1, liberté −1) | elle tient là où l'on ne peut pas partir ; ailleurs les gens s'en vont vers qui paie (le degré « partir » du §2.9). Elle ne rend pas les possédants plus riches : effet zéro sur leur bourse |
| `enclosure` | les communs deviennent des biens | qui possède, quand la terre manque et `rank` est haute | qui usait du commun (bourse −2) | le secteur bascule ; la part « à l'écart » grossit de ceux qui vivaient du bois et de la pâture (choix maison) |

**Le droit d'exercer** est un axe de plus par secteur, `entry` : `open`, `guild_closed` (il faut être reçu·e : un apprentissage, un droit d'entrée, un ouvrage montré), `reserved` (le métier appartient à un groupe : une caste dans la forme `castes`, un peuple, un genre ; lu sur la table des droits du §2.6). Exercer sans droit est le délit que la politique `licensed` punit déjà.

**Les métiers impurs.** Là où `purity` est haute, cinq familles de métiers sont impures, liste fermée : qui touche les morts, qui tue les bêtes, qui tanne, qui vide les fosses, qui exécute. Qui les exerce est compté dans la part « à l'écart », ne s'unit pas hors d'elle (§4) et se lit dans le jugement des PNJ. Ces métiers sont aussi les seuls où personne ne dispute la place.

### 5.8 Le crédit entre les gens

**Qui prête** : les quatre créanciers qui existent (`person`, `guild`, `temple`, `state`), sans en ajouter. `person` couvre la famille, le marchand et l'usurier ; la différence est l'intérêt.

**Le statut de l'usure** se lit sur le jugement de la pratique `usury` (§1.5), en quatre crans : `open` (admise) ; `tolerated` (mal vue : on prête, on ne le dit pas) ; `reserved` (mise au ban ou punie, mais `commerce` n'est pas basse et la ville a un peuple minoritaire ou une foi admise qui n'a pas cet interdit : le prêt lui revient, avec ce que cela lui vaut de haine, lu par §2.2) ; `forbidden` (punie, et personne pour le faire : il reste le prêt sans intérêt des siens et le prêt caché).

**Un prêt** a quatre champs, tous fermés : le créancier, le poids (`light`, `heavy`, ce que `condition.ts` garde déjà), la sûreté (`pledge` un gage remis, `surety` une caution qui répond, `word` la parole seule) et le terme (une saison, un an). L'intérêt n'est pas un nombre libre : c'est une table par créancier et par statut, de rien (la famille, le temple là où l'usure est interdite) à un cinquième par an (le marchand, `open`) et à la moitié (l'usurier caché, `forbidden`). Choix maison, bornes à régler.

**Qui ne rend pas** suit un ordre fixe : le gage est perdu ; la caution paie, et c'est une dette d'honneur envers elle (une rancune, un tort) ; puis la **saisie** par qui juge (§2.5) ; puis la **servitude pour dettes**, seulement là où la loi l'admet (`debt_bondage`, existant) ; sinon la **fuite** (la pente `leave`, existante) et une marque dans la ville quittée. Une personne à la parole haute (`oath`) rend avant de manger.

La dette d'État (V4-48) et le crédit des guildes (V4-39) ne changent pas : ce sont les mêmes mots, à l'échelle au-dessus. « Ce que tu dois » à un PNJ (V3.2-11) devient un prêt de créancier `person`, sûreté `word`.

**Précisions (V4-335).** « Mise au ban ou punie » : la réprobation de `usury` au-delà de « mal vue ». Le guichet du temple n'existe que là où il y a un ordre du temple, et la guilde ne prête qu'aux siens. Un étranger n'emprunte à un marchand sur sa seule parole que là où `oath` est haute. Un prêt caché n'a pas de juge : qui ne le rend pas est marqué, jamais saisi. La saisie prend la bourse, puis les bêtes. La servitude pour dettes du personnage se compte en journées, au prix d'une journée sans métier. Une ardoise (V3.2-11) se lit comme un prêt sur parole et reste gardée où elle l'était. Les nombres sont des choix maison, dans le ticket.

### 5.9 Les bêtes, et ce que D&D ajoute

**Les bêtes** sont trois choses, sans objet nouveau :
- **une richesse** : dans une ville de pâtures (le milieu, V4-40), la bourse d'une maison se dit en têtes, et c'est en bêtes que se paient le prix de la fiancée (§4.3) et le prix du sang (§2.5) ;
- **un outil** : les bêtes de trait font partie de ce qu'on possède sur `land` ; une ville qui perd son bétail (une épizootie de `nature`, une razzia) perd sur sa récolte suivante, un choix maison à brancher sur l'abondance de `livestock` qui existe ;
- **un bien** : une bête se vole (le délit `theft`, et la razzia des bandes, existants), s'hérite selon le §4.3, se saisit pour dette. La monture et la bête de compagnie du personnage suivent les mêmes règles que celles d'un PNJ.

**Le troupeau qui croît** (demande de l'auteur, 31 décembre ; code : V4-385). Le troupeau possédé (§12.3) se compte **en têtes, par saison**, jamais bête par bête : c'est léger, et cela suffit pour le tenir comme un atelier.

| Espèce | Petits élevés par mère et par an | Naissances | Adulte à | Petits perdus par an | Adultes perdues par an | Ce qu'elle donne |
|---|---|---|---|---|---|---|
| vache | 0,8 [H, F] | printemps | 3 ans (maison ; 4 ans [F]) | 22 % [F] | 7 % [F] | lait, bête sur pied |
| brebis | 1,2 [F] | printemps | 1 an | 27 % [F] | 12 % [F] | laine, lait, bête sur pied |
| chèvre | 1,5 [F] | printemps | 1 an | 28 % [F] | 12 % [F] | lait, bête sur pied |
| truie | 3,5 par portée, deux portées [H], la moitié sevrée (maison) | printemps et automne | 1 an | 20 % (maison) | 10 % (maison) | bête sur pied |
| jument | 0,65 [relevés] | printemps | 3 ans et demi (maison) | 15 % (maison) | 5 % (maison) | bête sur pied |
| poule | 7 [H] | printemps | 6 mois | 20 % (maison) | 25 % (maison) | œufs (115 par an [H]) |

Sources : [H] *The Anonymous Husbandry*, XIIIe siècle, trad. E. Lamond, 1890 (<https://sites.uwm.edu/carlin/the-anonymous-husbandry/>) ; [F] Otte et Chilonda, *Cattle and small ruminant production systems in sub-Saharan Africa*, FAO, 2002 ; [relevés] mises bas de 61 à 68 % des juments, études finlandaises et sud-africaines. La viande et le cuir sont dans le prix de la bête vendue. Sous les tropiques, « printemps » se lit « première saison des pluies ». La table qui fait foi est `TABLE`, dans `src/core/economie/troupeau.ts`. Une espèce du monde qui n'y est pas (un lézard géant, un chameau) prend la ligne de l'espèce la plus proche par la taille, par un tirage fixé pour le monde.

À chaque saison : **les naissances** (à la saison de l'espèce, lue dans le climat du lieu comme la réserve, `nature/reserve.ts` : pas de printemps sous les tropiques, mais une saison des pluies), **les pertes** (l'hiver sans fourrage, la sécheresse, les prédateurs quand la réserve de `predators` est haute, l'épizootie de `nature`, la razzia, le vol), **ce qu'on retire** (vendre des jeunes, abattre avant l'hiver ce qu'on ne peut pas nourrir, tondre, traire). La terre borne le troupeau : au-delà de ce que la pâture porte (`land`, sa charge), il faut acheter du fourrage au prix du lieu ou perdre des têtes. Un troupeau sans berger ni chien se perd plus vite ; qui le garde est une personne employée (§12.8 pour le confier).

**La symétrie** : le troupeau d'une maison PNJ croît par la même règle, et l'abondance de `livestock` d'une ville, qui existe, lit la somme au lieu d'un nombre posé, **sans changer les histoires déjà tirées** tant que le banc ne l'a pas mesuré. **Le sauvage** garde ses crans (rien ne naît bête par bête) : la saison des naissances y devient seulement une chose à voir et à raconter (des faons en mai, une louve et ses petits), et un fait pour la chasse là où la coutume ou la loi l'interdit en cette saison.

**Ce que la magie change au travail**, en quatre faits déduits, chacun rare :
- **Les morts au travail** : possible là où la pratique `animate_dead` est au plus « mal vue » (§1.5) et où quelqu'un sait le faire. Ils comptent comme une part asservie qui ne se révolte ni ne fuit ; ils prennent la place de qui travaillait, et le grief de « qui travaille » monte comme pour un édit qui lui ôte son pain (bourse −2).
- **Les constructs** : la même chose, dans une ville riche à `craft` et `knowledge` hautes, sans le jugement sur les morts.
- **Les sorts qui remplacent des bras** : une école et `knowledge` haute rendent l'eau, la lumière, les soins courants moins chers ; cela appartient au prix des services (V4-288), cité ici pour mémoire.
- **Les maîtres à longue vie** : dans une guilde tenue par une espèce qui vit trois siècles, la maîtrise ne se libère pas. Les compagnons d'une espèce à vie courte ne passent jamais maîtres : c'est un tort porté par le groupe `trade`, et la cause ordinaire d'une guilde rivale ou d'un départ.

### 5.10 Ce que cela change

| Ce qui change | La règle | Canal (§31.5) | Source |
|---|---|---|---|
| La bourse des groupes | lue sur `partDesPossedants` et le lien du secteur | décision du moteur (§2.2) | choix maison |
| Le prix du travail | les gages de V4-97, fois un facteur borné à ±30 % : les bras qui manquent ou abondent, et qui fixe le prix (`guild` : plus haut pour les membres ; `crown` avec `wage_cap` : plafonné ; `custom` : ne bouge pas) | décision du moteur, écran (l'offre de travail) | la hausse après une mortalité : relue ; les bornes : choix maison |
| Le travail d'une personne | `travail` de `condition.ts` se lit sur le lien de son secteur : `wage` à la journée et `putting_out` donnent `precarious` ; `apprenticeship`, `tenancy`, `household`, `service_due`, `cooperative` donnent `steady` ; `bonded` suit la servitude | décision du moteur (la condition), lu par V4-273 | choix maison |
| Qui perd son revenu | passe par les portes du §5.5 avant les pentes | décision du moteur | choix maison |
| Les formes du grief | l'échelle du §2.9 ne change pas ; le lien lui donne son visage : `wage`, la grève (degré 4) ; `tenancy`, la redevance refusée (degré 3) ; `putting_out`, la malfaçon et l'outil brisé (degrés 1 et 5) ; `apprenticeship`, les compagnons qui s'en vont ensemble (partir) ; `bonded`, la fuite et la trace « résistance cachée » | événement de la ville, nouvelle | choix maison |
| Les prix des denrées | rien de neuf : `guild` et `crown` passent par les politiques `licensed`, `monopoly` et `state_run` qui existent | sans objet | sans objet |
| Les classes | l'abolition, l'enclosure et le manque de bras déplacent des gens d'une part à l'autre | décision du moteur (`societe`) | choix maison |

**Ce qui n'a pas d'effet.** Aucun régime de propriété n'est « plus productif » qu'un autre : la récolte et l'abondance ne lisent ni `owner` ni `bond`. Le salaire plancher et le revenu garanti n'ôtent pas d'emplois (Card et Krueger, les essais de revenu de base : de mémoire, effet discuté, donc zéro). Le moteur répartit ; il ne juge pas.

### 5.11 Ce que le personnage voit et peut faire

Tout vaut pour un PNJ, par les mêmes fonctions.

- **Ce qu'il voit.** Le bloc « Ville » dit en une phrase comment on travaille ici, pour le ou les secteurs qui font vivre la ville (« la terre est aux maisons et se travaille à part de fruits ; les ateliers sont à la guilde »), et les portes du secours qui existent. L'offre de travail d'un lieu dit le lien avant qu'on l'accepte.
- **Gagner sa vie**, selon le lien du secteur :

| Lien | Ce que le personnage peut y faire |
|---|---|
| `wage` | s'embaucher à la journée ou à l'année, comme aujourd'hui (V4-97), au prix du travail d'ici |
| `own_account`, `household` | exercer son métier à son compte si `entry` est `open` ; vendre ce qu'il fait |
| `apprenticeship` | être reçu·e par la guilde : montrer un ouvrage (un jet avec la maîtrise d'outil, DD posé par le moteur) et payer le droit d'entrée ; sinon travailler comme compagnon chez un maître, ou exercer sans droit et risquer la peine |
| `putting_out` | prendre de l'ouvrage chez un marchand, payé à la pièce |
| `tenancy` | prendre une terre à part de fruits : hors du jeu d'aventure, dit en une phrase et renvoyé à V4-292 (tenir un bien) |
| `service_due`, `cooperative` | rien sans en être : un étranger reçoit l'hospitalité (§1.7), pas une part. On en devient par l'union, l'adoption (§4.9) ou l'accueil de l'assemblée |
| `bonded` | ce que la loi de servitude permet déjà au personnage, inchangé (V4-219) |

- **Emprunter et prêter.** Le personnage emprunte à qui prête ici, à l'intérêt de la table, contre un gage, une caution ou sa parole (un PNJ ne prête sur parole qu'à qui il estime). Il peut prêter, et sa pratique se juge selon le statut de l'usure. S'il ne rend pas, l'ordre du §5.8 s'applique à lui comme à tous.
- **Recevoir.** Les portes du secours s'ouvrent au personnage aux mêmes conditions : la caisse de sa guilde s'il en est, la part du temple, le grain s'il est citoyen.
- **Posséder.** Acheter un atelier, une part de compagnie ou une terre suit le droit de posséder du §2.6 et appartient à V4-292 ; ici, seule la règle : on n'achète pas ce que le régime ne vend pas (un commun, un bien de la couronne, une maîtrise fermée).
- **Au récit**, des faits pour la plume : « ici, rien ne se forge sans le sceau de la guilde ».

### 5.12 Quatre villes, de bout en bout

**Une ville à esclaves : Port-Cendre.** Forme `slave`, la part asservie fait trois dixièmes sous la forme `chattel`, des guerres heureuses depuis quarante ans. Déduit : `land` et `mines` à `house`, `bonded`, `custom` ; `workshops` à `house`, `bonded` ; `trade` à `self`. La part des possédants : 0,55. Portes du secours : les siens, l'aumône. Qui est libre et pauvre n'a presque pas d'ouvrage, puisque les asservis le font : la part « à l'écart » est large, et c'est elle, pas les asservis, qui fait les émeutes. Vingt ans de paix : plus de captifs, la part asservie fond, les bras manquent, et la ville glisse vers `tenancy`. **Le personnage** y trouve peu de travail à gages, sauf comme garde, contremaître ou marin ; il peut acheter et affranchir selon la loi ; s'il s'endette, la servitude pour dettes est admise et le créancier le sait.

**Une ville de guildes : Brumeval.** Forme `merchant`, `craft` et `commerce` hautes, `craft_guilds` et `merchant_guild` vivantes. Déduit : `workshops` à `guild`, `apprenticeship`, prix fixé par `guild`, `entry` fermée ; `trade` à `guild` ; `land` à `self`. Portes : la caisse de la guilde, la part du temple, l'aumône. Les maîtres sont des nains qui vivent trois siècles : aucun compagnon humain n'est passé maître depuis soixante ans, et le grief du métier a monté jusqu'au départ d'un tiers des compagnons vers la ville voisine, cause au journal. **Le personnage** forgeron ne vend rien sans être reçu : il montre un ouvrage et paie, ou travaille chez un maître, ou vend sous le manteau et risque l'amende. Reçu, il a un prix garanti et une caisse s'il tombe malade.

**Une commune qui partage : les Aulnes.** Mille deux cents âmes, forme `lineages`, `mutual_aid` haute, `rank` basse. Déduit : `land` et `wilds` à `commons`, `service_due`, `custom` ; `workshops` à `self`, `household`. La part des possédants : 0,12. Portes : la part de chacun, les siens. Personne n'y a faim tant que la récolte tient, et personne n'y est riche. Les trois conditions tiennent ; si l'entraide y retombait, ou si l'État au-dessus votait l'enclosure pour ses fidèles, les communs basculeraient à `house` au pas suivant, avec la cause écrite. **Le personnage** de passage est nourri trois jours par l'hospitalité et ne peut rien y gagner : il n'y a pas de gages. Uni ou adopté, il doit ses journées à la commune et reçoit sa part ; ce qu'il gagne dehors, on s'attend à ce qu'il le mette au pot.

**Une ville de régie d'État : Kharsel.** Forme `scribal`, emprise haute, `novelty` basse, un édit `state_run` sur le sel et le grain, des salines riches. Déduit : `mines` et `land` à `crown`, `wage` (la corvée n'est pas admise), prix fixé par `custom` ; `trade` du sel à `crown`. La rente du sel par tête passe le seuil et le régime écoute ses citoyens : la porte `dole` existe, le grain est distribué à qui est inscrit. Les étrangers, un quart de la ville, n'ont rien : c'est le grief qui couve. Le jour où une saline rivale ouvre et que le prix du sel tombe, la caisse ne paie plus ; retirer le grain met les citoyens à l'émeute en deux ans. **Le personnage** étranger travaille aux salines à gages fixes, sans grain ; il ne peut ni vendre du sel ni en sortir sans la régie (le marché noir existe, V4-88). Citoyen par une charge ou une union, il est inscrit et reçoit.

**Précisions (V4-334).** Une journée est gagnée quand minuit trouve le personnage dans la ville de son emploi, sans service armé ni corvée. Le métier d'un personnage se lit sur sa fiche : les outils qu'il maîtrise, et la compétence qui sert au secteur. « Reçu » vaut pour un secteur d'une ville. « Uni ou adopté » se lit au toit qu'il y tient (§4.9) ; l'assemblée accueille aussi qui a passé trente nuits d'affilée dans la ville. Un propriétaire écrit par le MJ fait relire les autres axes du secteur. Les nombres sont des choix maison, dans le ticket.

### 5.13 Ce qu'on prend aux jeux, le réglage, le poids, les sources

**Aux jeux** (de mémoire) : à Victoria 3, l'idée que *qui possède le bâtiment* décide de qui reçoit, et qu'une loi économique a des gagnants ; on laisse ses bonus de production par loi. À Songs of Syx et Dwarf Fortress, le travail comme fait de chaque personne. À Frostpunk, la loi votée sous la contrainte, qui soulage aujourd'hui et se paie plus tard ; on laisse son compteur d'espoir.

- **Le MJ garde la main** : un champ optionnel `labour` du bloc `settlement` (par secteur, chaque axe optionnel), sans migration.
- **Un réglage de monde, `travail`** : `simple` (défaut : le monde d'aujourd'hui, aucun axe lu, gages inchangés, effets des guildes inchangés) ou `vivant`.
- **Le poids** : rien dans l'instantané. Cinq secteurs, quatre axes, les portes : une soixantaine de lectures de table par ville et par pas de `societe`. Les événements `labour_shift` : au plus un par ville et par pas, **moins de 1 ko** au journal. Les prêts du présent sont ceux que `condition.ts` déduit déjà ; seuls les prêts **du personnage** sont gardés, avec sa partie.
- **Aucune couche nouvelle** : `societe` déduit et écrit les bascules ; `servitude`, `edits`, `politique` restent les sources ; `bandes` reçoit les fuyards comme aujourd'hui.
- **Le code** : V4-332 (le régime de travail déduit), V4-333 (le travail dans l'histoire), V4-334 (le travail en jeu), V4-335 (le crédit entre les gens).

**Les sources.** Relus ce jour (30 décembre 2026) par leurs résumés en ligne : les huit principes d'Ostrom (*Governing the Commons*, 1990) ; Ogilvie, « The Economics of Guilds », *Journal of Economic Perspectives* 28(4), 2014 ; Scheidel, *The Great Leveler* (guerre de masse, révolution, effondrement de l'État, grande épidémie) ; l'ordonnance de 1349 et le statut de 1351 (plafond voté, mal tenu ; l'ampleur de la hausse des salaires est discutée). De mémoire, non relus : Polanyi, Finley, Patterson, Epstein, Card et Krueger, les essais de revenu de base, les quatre jeux. **Choix maison** : toutes les tables de conditions, les parts retenues du §5.4, les intérêts, les bornes.

---

## 6. L'envers de la loi (V4-282)

Ce n'est pas parce qu'une loi l'interdit que cela n'existe plus. Une loi ne supprime pas une pratique : elle en change **le prix, le lieu, le risque et les gens qui la tiennent**. Le moteur le fait déjà par morceaux, chacun avec sa règle ; cette section pose **une seule règle** pour tout interdit, et dit comment chaque morceau s'y range sans changer. Décision : ADR 0204.

### 6.1 Ce qui existe, et ce qui manque

| Morceau | Ce qu'il fait | Sa règle aujourd'hui |
|---|---|---|
| Le marché noir d'une denrée (V4-88, `economie/marcheNoir.ts`) | dit s'il existe, son prix, le DD pour le trouver, la chance d'être pris, la porte qu'on passe en douce | `forceAuNoir`, `ddDuMarcheNoir`, `chanceDEtrePris`, d'après le zèle de la garde |
| Les lieux du vice (V4-217, `lieuxDuVice.ts`) | quatre commerces, cinq statuts ; interdits, seuls certains les indiquent | le statut `banned` |
| Les façades d'une personne (`specs/vie-du-monde.md`) | elle vit autre chose que ce qu'elle montre | par personne |
| La « résistance cachée » (trace `hidden_resistance`, §15 de l'histoire) | une ville conquise garde une opposition | une trace |
| La compagnie de l'ombre (institution `smugglers`, cachée) | tient le recel et la fraude | une institution |
| Les contrebandiers (genre de bande) | tiennent un lien | une bande |
| Les événements cachés sous un régime dur | un fait existe et ne se sait pas | l'emprise |
| La délation (pente `inform` de `condition.ts`) | une personne pressée vend ce qu'elle sait | la pression |
| Le zèle et la corruption de la garde (`loiDeLaVille`) | de 0 à 1 | l'emprise, les traces, la corruption |

**Ce qui manque** : une même réponse, pour *tout* interdit, à quatre questions. Combien il en reste ; où cela vit ; comment on y entre ; ce que l'on risque. Et ce qui n'a aucun morceau aujourd'hui : un culte proscrit, un peuple persécuté, une façon d'aimer réprimée, un savoir interdit, une opposition, une personne en fuite.

### 6.2 Treize genres d'interdit

Un **interdit** est une chose que la loi d'ici punit. La liste des genres est fermée, et chacun se lit là où le moteur le garde déjà : **cette section n'ajoute aucune loi**.

| Genre | Ce qui est interdit | Où la loi se lit |
|---|---|---|
| `goods` | une denrée | la politique `ban` sur sa famille (V4-87) |
| `substance` | une drogue | le statut `banned` du commerce `drugs` |
| `vice` | le jeu, les maisons closes, les fosses | le statut `banned` des trois autres commerces ; l'usage `sex_work` |
| `faith` | un culte | une foi non admise (V4-52) |
| `current` | un courant religieux ou d'idées | un courant condamné (`courants.ts`) |
| `magic` | la magie, ou une école | le droit de magie (§2.6), le délit `public_magic` |
| `custom` | une coutume | une pratique au cran « punie » (§1.4), l'usure (§5.8), un métier exercé sans droit (§5.7) |
| `union` | une union | le délit `forbidden_union` ; la seconde union sous `one_spouse` (§4.5) |
| `love` | une façon d'aimer | l'usage `acceptance` au cran `repressed` |
| `knowledge` | un livre, un savoir | posé par V4-284 ; ici, seule la place |
| `dissent` | s'opposer au pouvoir | le régime (§2.4) : aucune voie légale, emprise haute |
| `people` | être d'un peuple | un droit d'appartenance refusé (§2.6), une trace de persécution |
| `flight` | fuir une servitude, une peine, une dette | la loi de servitude, le délit `jailbreak`, la fuite pour dette (§5.8) |

### 6.3 La règle : ce qu'il en reste

`enversDe(ville, interdit)` est une fonction pure. Elle lit trois grandeurs, toutes déjà là, et **ne garde rien**.

- **La demande** `d`, de 0 à 1 : ce que les gens veulent vraiment. Pour une pratique, c'est le jugement que la ville en aurait **sans la loi** (§1.5, calculé sur les valeurs seules : « due » vaut 1, « impensable » 0). Pour une denrée, le manque sur l'étal. Pour une foi, un peuple, la part des gens qui en sont. Pour l'opposition, le grief du groupe le plus lésé (§2.9).
- **Le soutien** `s`, de 0 à 1 : la part du poids des groupes (§2.2) qui ont réclamé l'interdit ou y gagnent.
- **Le zèle** `z` : celui de `loiDeLaVille`, qui compte déjà l'emprise et la corruption.

*Précision de V4-336* : le soutien se compare entre groupes d'un même genre (les classes entre elles, les institutions entre elles), chacun pesé par son organisation, et le genre le plus favorable l'emporte ; sinon la même personne compterait trois fois, et le clergé ne porterait jamais une loi. L'âge de l'interdit, quand on ne le connaît pas, est ancien.

La **pression** est `p = z × (0,5 + 0,5 × s)`. Un interdit que personne ne soutient ne tient qu'à moitié, même sous une garde zélée : c'est une loi de papier. Un interdit que la ville approuve n'a pas besoin de garde, parce que `d` y est déjà basse.

**Le reste** est ce qui se pratique encore : `d × (1 − 0,7 × p)` pendant les dix premières années de l'interdit, puis `d × (1 − 0,35 × p)`. L'interdit mord fort, puis l'usage remonte : c'est ce que mesurent Miron et Zwiebel pour l'alcool (relu, §6.13 : tombé au tiers, remonté aux deux tiers). Les deux coefficients sont un choix maison calé sur cet ordre de grandeur.

**Ce qu'on est ne se réprime pas.** Pour `faith`, `people`, `love` et `dissent`, le reste dit ce qui se **montre**, pas ce qui existe : les gens ne disparaissent pas, ils se taisent. La part qui ne se montre plus vit au dernier degré de l'ombre.

### 6.4 Où cela vit : cinq degrés de l'ombre

| Degré | Identifiant | Ce que c'est | Quand |
|---|---|---|---|
| 1 | `open_secret` | toléré au grand jour : la garde ferme les yeux | `p` sous 0,25 |
| 2 | `district` | un quartier, une rue où c'est su | `p` sous 0,4, et la ville passe deux mille âmes |
| 3 | `front` | un lieu à double usage : l'arrière-salle, l'étuve, la confrérie pieuse qui est autre chose | `p` sous 0,6 |
| 4 | `network` | des personnes, sans lieu | `p` sous 0,8 |
| 5 | `inward` | le for intérieur : on croit, on aime, on est, et on se tait | au-delà |

Une petite ville n'a pas de quartier : elle saute du premier au troisième degré. Le degré dit **le type de lieu** que le moteur matérialise à la découverte (un lieu de type existant pour 1 à 3, comme `lieuxDuVice.ts` le fait ; aucune page de lieu pour 4 et 5, seulement des personnes) et **le DD** pour le trouver.

### 6.5 Ce que cela coûte, et ce que cela rapporte

| Effet | La règle | Source |
|---|---|---|
| Le prix | pour une denrée, `facteurAuNoir` ne change pas ; pour tout le reste, ce qui se paie (une dose, une passe, un livre, un passage) coûte `1 + p` fois son prix | la hausse du prix sous interdit : Miron, relu ; le facteur : choix maison |
| La qualité | la chance qu'une marchandise soit altérée (`economie/alterees.ts`, existant) croît avec `p` | choix maison |
| La violence | personne ne juge un litige de l'ombre : les règlements de comptes sont des événements de la couche `violences`, d'autant plus fréquents que `reste × p` est haut | Miron 1999, relu : plus on réprime une prohibition, plus l'homicide monte |
| Le chantage et la délation | qui sait peut vendre : la pente `inform` existe ; un secret d'interdit est un fait qui se vend (V4-275) | choix maison |
| La corruption | un interdit à fort reste paie la garde : il pèse sur l'agrégat de corruption de la ville, borné | choix maison |
| La garde | elle coûte : une dépense de l'État, comptée par V4-283 | sans objet |
| Qui le tient | dans l'ordre : le groupe lui-même s'il en est un (une foi, un peuple : « organisé en secret », §2.2) ; la compagnie de l'ombre si elle vit dans la ville ; une bande de contrebandiers qui tient un lien ; sinon des personnes seules | l'existant |

### 6.6 Les refuges

Sept genres, fermés, tous déduits sauf un :

| Refuge | Ce que c'est | Quand il existe |
|---|---|---|
| `franchise` | un quartier réservé, une cité franche | le statut `regulated` d'un commerce du vice (existant) ; un peuple admis avec un quartier (§2.2) |
| `sanctuary` | l'asile d'un temple | une institution `temple_order` et `piety` qui n'est pas basse ; la garde n'y entre pas (la coutume d'asile du §2.8) |
| `border` | la frontière qu'on passe | un lien vers un autre État, à moins de trois jours |
| `neighbour` | la ville voisine où c'est permis | la plus proche sur les liens où `enversDe` ne trouve pas d'interdit ; on y voyage, et ces voyages sont des passages (V4-215) |
| `wilds` | la montagne, le marais, la forêt où le pouvoir ne monte pas | un lien mal tenu de la ville (ce que `bandes` lit déjà : `route_mal_gardee`) |
| `ship` | le navire | une ville de port |
| `maroon` | le village de fugitifs | **gardé** : c'est une bande de genre `fugitifs`, ajouté à la fin des genres de bande |

**Le village de fugitifs** naît d'une cause : une ville dont la part asservie passe un cinquième sous une forme dure, ou dont un peuple est persécuté, avec un refuge `wilds` à portée. Il a ce qu'a une bande (origine, effectif, graine, cause au journal), compte dans les soixante-quatre bandes, et vit de ce qu'une bande vit. **Il peut devenir un lieu du monde** par la porte qui existe : une bande assez forte prend la plus petite ville faible de son territoire et fonde un État (`sim/bandes.ts`). **Limite dite** : le moteur ne crée pas de ville nouvelle, les sites viennent de la carte ; un village de fugitifs reste un repaire (une page de lieu à la découverte, comme `bandeAuPresent.ts`) tant qu'il n'a pas pris un site.

### 6.7 Comment on y entre

**La confiance** d'un milieu envers une personne a quatre crans : `outsider`, `introduced`, `tested`, `trusted`. Elle vaut pour le personnage comme pour un PNJ ; celle des PNJ se déduit (qui en est, qui en vit), celle du personnage est gardée avec sa partie, par ville et par interdit rencontré.

| Par où | Ce que c'est | Ce que cela donne |
|---|---|---|
| un contact | quelqu'un qui en est vous y mène ; il répond de vous | `introduced` ; si vous trahissez, il paie aussi |
| le renom | ce que le groupe pense de vous (la réputation par groupe, V4-273) | `introduced` sans contact au-delà d'un seuil |
| un signe | un mot, un vêtement, un geste : les motifs du §1.8, que l'on connaît ou non (une facette de connaissance) | reconnaît qui en est ; ouvre la porte d'un lieu `front` |
| une compétence | chercher, faire parler : `ddDuMarcheNoir` généralisé, DD 10, 12, 15, 18 du premier au quatrième degré | trouve le lieu ou une personne, sans confiance |
| le hasard | être là quand il ne fallait pas | un fait vu ; on vous achète, on vous menace, ou on vous prend |

- **Le cinquième degré ne se trouve pas** : il se confie. Une personne dit ce qu'elle tait à qui elle aime ou estime assez (les seuils d'amitié existants), jamais à une compétence.
- **Qui en est** entre autrement : un personnage de cette foi, de ce peuple, de cet usage part de `introduced` dès qu'il se fait reconnaître, et risque ce que risquent les siens.
- **L'épreuve** : passer de `introduced` à `tested` demande un acte que le milieu choisit dans une liste fermée (porter quelque chose, cacher quelqu'un, se taire devant la garde, payer). Passer à `trusted` demande du temps et aucune faute.
- **Ce qui la fait perdre** : être vu avec la garde, parler, une rafle après votre passage (le milieu ne cherche pas la preuve), une dette. La confiance tombe d'un cran ou de tous.

### 6.8 Qui protège, qui dénonce, et ce qui remonte au jour

- **Couvrent** : les groupes dont la demande est haute, ceux qui en vivent, la garde achetable (`gardeAchetable`, existant). **Livrent** : les groupes qui ont réclamé l'interdit, un rival, une personne sous pression (la pente `inform`).
- **La rafle, le procès, la purge** sont des événements de la couche `violences`, qui les fait déjà (arrestations, persécution, purges). Ils reçoivent une cause de plus : l'interdit visé, et ce qui a déclenché (une délation, un nouveau maître, un édit). Une rafle fait descendre l'envers d'un degré pour dix ans.
- **Desserrer** : quand la loi tombe ou que le zèle s'effondre, ce qui était caché **sort au jour en un pas**, événement `coming_to_light`. **Serrer** : l'envers descend d'un degré par pas, jamais plus.
- **La cascade.** Sous une emprise haute, un groupe lésé ne montre que le premier degré de l'échelle du §2.9, le murmure ; son grief, lui, continue de monter. Quand l'emprise tombe, l'échelle saute d'un coup à son vrai degré. C'est ce qui rend un régime dur stable longtemps, puis fragile d'un seul coup : la lecture retenue de Kuran et du « texte caché » de Scott (relus, §6.13). Choix maison pour la règle ; elle précise le §2.9 sans y ajouter de degré.
- **Dans l'histoire** : rien n'est gardé de plus, parce que rien n'a été effacé. La foi proscrite garde sa part dans la ville, le peuple persécuté aussi, les valeurs continuent de dire ce que les gens veulent. Un culte, une langue, une coutume **reviennent** donc d'eux-mêmes quand la pression tombe, avec leur cause au journal. Une chose ne meurt vraiment que si sa demande tombe à zéro : par les valeurs qui changent, ou par les gens qui partent ou sont tués.

*Précision de V4-338* : l'histoire suit deux villes par État, la capitale et celle qui cache le plus de gens, et relit leurs interdits tous les quinze ans ; les autres villes n'ont que l'envers lu sur leur page. On se tait, au sens de la cascade, là où personne n'a de voix sous une emprise qui surveille au moins, ou là où une résistance se cache déjà. Un village de fugitifs naît là où un chemin voisin est mal tenu ; s'il prend un bourg, l'État qu'il fonde interdit toute servitude.

### 6.9 En jeu, et ce qui n'est jamais envoyé

Six gestes, pour le personnage comme pour un PNJ : **chercher** (une compétence, §6.7), **être introduit**, **être mis à l'épreuve**, **fréquenter** (acheter, prier, aimer, apprendre : chaque visite a sa chance d'être pris, `chanceDEtrePris` généralisée, et sa peine lue sur la loi du lieu, V4-47), **protéger** (cacher quelqu'un, payer la garde, mentir), **trahir** (livrer contre de l'argent, une grâce ou un rang : le milieu s'en souvient, et la marque suit le personnage dans les villes où ce milieu a des liens).

**Rien de caché n'est envoyé à qui n'y est pas entré** (règles 5 et 11) :
- un lieu de l'ombre, une appartenance cachée, un secret d'interdit sont des blocs ou des segments au `visibility_level` du MJ ; ils ne passent à la vue du personnage que par une découverte, écrite comme les autres ;
- le bloc « Ville » ne dit d'un interdit que la loi (ce qui est puni, de quelle peine), jamais l'envers ;
- la narration reçoit l'envers d'un lieu dans sa part réservée au MJ, avec la consigne de ne jamais le dire (ADR 0117) ; la marque `spoiler` n'y a aucun rôle (règle 6) ;
- un PNJ qui en est ne le dit pas dans un dialogue tant que la confiance n'y est pas : c'est une décision du moteur, pas une retenue du modèle.

**Précision (V4-339).** Le bloc « Ville » porte l'histoire dont l'envers se déduit (les fois cachées, la résistance, les rafles). Son niveau de visibilité ne suffit donc pas : le serveur en retire l'envers pour quiconque n'est pas MJ, même quand le MJ montre le bloc (`enversCache.ts`). Un refus, un silence et une absence se disent avec les mêmes mots.

Les canaux (§31.5 de l'histoire) : décision du moteur (le prix, le DD, le risque, la confiance), événement de la ville (la rafle, la sortie au jour), nouvelle (un procès), fait pour la plume (seulement ce que le personnage a découvert).

### 6.10 Les morceaux existants, rangés

| Morceau | Sa place dans la règle | Ce qui change dans son code |
|---|---|---|
| le marché noir | le genre `goods` ; `forceAuNoir` est son `reste`, `ddDuMarcheNoir` son entrée par compétence | rien en réglage `simple` ; en `vivante`, le DD lit le degré |
| les lieux du vice | les genres `vice` et `substance`, aux degrés 2 et 3 | rien ; ils gagnent les degrés 4 et 5 |
| les façades | le degré 5 d'une personne | rien : elles deviennent la forme générale |
| la résistance cachée | le genre `dissent` | la trace reste ; la cascade la lit |
| la compagnie de l'ombre, les contrebandiers | « qui le tient » (§6.5) | rien |
| les événements cachés | la règle de visibilité du §6.9 | rien |

*Précision de V4-337* : le premier seuil valait 0,2, et aucune ville tirée n'y descendait ; à 0,25, une loi sans soutien se pratique au grand jour dès que la garde est moins zélée que l'ordinaire. Le marché noir d'une ville se lit sur sa denrée interdite la moins serrée. Un lieu du vice garde `reste ÷ demande` de ses maisons, aucune aux degrés 4 et 5. Parmi les façades, seule celle d'une foi pourchassée est un envers ; celles qui viennent des normes de la ville ne changent pas.

### 6.11 Trois cas et un refuge, de bout en bout

**Une substance interdite : la cendre-bleue à Kharsel.** La régie (§5.12) interdit la drogue : statut `banned`. Les valeurs seules la jugeraient « privée » (`d` = 0,6). Le clergé et les charges ont réclamé l'interdit : `s` = 0,5. La garde est zélée : `z` = 0,8. Donc `p` = 0,6 : le reste vaut 0,35 les dix premières années, puis 0,47. Degré 4, `network` : aucune fumerie, des personnes. Le prix est à 1,6 fois ; une dose sur trois est coupée. La compagnie de l'ombre tient le commerce, et deux règlements de comptes en dix ans sont au journal. Refuges : la ville voisine, à deux jours, où cela se fume au grand jour. **Le personnage** peut chercher (DD 18), se faire introduire par un saunier qu'il a aidé, acheter au risque de la prison, ou livrer le réseau à la régie contre une inscription au grain : les sauniers de trois villes le sauront.

**Une minorité persécutée : les gens de la Rive à Sarranque.** Un peuple venu d'ailleurs, un huitième de la ville, à qui un nouveau maître retire le droit de posséder et de témoigner. `d` est leur part ; ce qu'ils sont ne se réprime pas. `s` est haut (les marchands rivaux ont réclamé la loi), `z` moyen : `p` = 0,5, degré 3. Ils tiennent des échoppes au nom d'un prête-nom, une confrérie de secours qui est leur conseil, un signe au seuil des portes. Qui couvre : leurs clients, leurs débiteurs. Qui livre : leurs créanciers pressés. Une rafle, cause « une délation après une dette », descend tout au degré 4 pour dix ans ; un quart part pour la ville voisine. Trente ans plus tard le maître change, la loi tombe : la confrérie rouvre au grand jour, événement `coming_to_light`. **Le personnage** qui est de la Rive est reconnu au signe et part de `introduced` ; étranger, il peut cacher une famille pendant la rafle (la confiance monte, le risque est la peine du lieu) ou la vendre.

**Un culte proscrit : les Veilleurs de Corvelune.** Une conquête impose la foi du vainqueur ; l'ancienne devient non admise. `d` = 0,9 (presque toute la ville), `s` presque nul, `z` haut : `p` = 0,45, une loi de papier. Degré 3 : le culte vit dans les maisons longues, sous couvert des veillées des morts que le vainqueur tolère. Personne ne livre. Soixante ans plus tard l'État vainqueur se défait ; le culte sort au jour en un pas, intact, et le journal dit pourquoi. **Le personnage** étranger voit des veillées ; il n'apprend ce qu'elles sont que si une maison le lui confie.

**Un refuge qui devient un lieu : les Hautes-Sagnes.** Les mines de Port-Cendre (§5.12) tournent à la servitude dure, et un marais mal tenu borde la route. Cause réunie : une bande de genre `fugitifs` naît, quatre-vingts âmes. Elle vit de troc avec les villages et de coups de main sur les convois. Port-Cendre monte deux expéditions, au journal. En quarante ans la bande passe quatre cents âmes et prend le bourg le plus faible de la vallée : un État naît, par la porte des bandes, dont la loi interdit toute servitude. **Le personnage** asservi qui s'enfuit a un endroit où aller, à condition de le trouver (un contact parmi les asservis, ou trois jours de marais) ; un chasseur de primes peut le vendre.

### 6.12 Ce qu'on prend aux jeux, le réglage, le poids et le code

**Aux jeux** (de mémoire) : à Crusader Kings 3, la foi cachée et le secret qui se découvre et se monnaie ; à Dwarf Fortress et Caves of Qud, des cultes et des sociétés qui vivent sans que personne les règle ; à Cultist Simulator, l'entrée par degrés ; à Disco Elysium, le ton : on apprend l'envers d'une ville par les gens, jamais par un panneau. On laisse les compteurs de « suspicion » globaux : ici le risque est par visite, lu sur la loi.

- **Le MJ garde la main** : il peut écrire un lieu de l'ombre comme n'importe quel lieu, avec sa visibilité ; le lieu écrit l'emporte sur le lieu déduit.
- **Un réglage de monde, `ombre`** : `simple` (défaut : les morceaux existants, tels quels) ou `vivante` (la règle vaut pour les treize genres). Les réglages de contenu coupent la mise en scène, jamais les faits.
- **Le poids** : rien dans l'instantané pour la règle. Les villages de fugitifs sont des bandes, dans leur plafond. La confiance du personnage : quelques octets par milieu rencontré, avec sa partie. Les rafles et les sorties au jour sont des événements des couches existantes : moins de 1 ko au journal.
- **Aucune couche nouvelle** : `violences` porte les rafles et les règlements de comptes, `bandes` les fugitifs, `politique` la cascade, `moeurs` la demande.
- **Le code** : V4-336 (la règle), V4-337 (les morceaux existants la lisent), V4-338 (l'envers dans l'histoire), V4-339 (l'envers en jeu).

### 6.13 Les sources, et ce qui a été relu

- **Relus ce jour (30 décembre 2026)** par leurs résumés en ligne : Miron et Zwiebel 1991 (la consommation d'alcool tombe à environ 30 % de son niveau d'avant la Prohibition, puis remonte à 60 ou 70 %) : **le ticket disait « baisse peu l'usage », ce qui est trop fort** ; la règle retient une forte baisse, puis une remontée. Miron 1999 (l'application d'une prohibition va avec plus d'homicides). Kuran, *Private Truths, Public Lies* (ce qu'on pense et qu'on tait ; les retournements soudains). Scott, le texte public et le texte caché.
- **De mémoire, non relus** : Scott sur Zomia et les montagnes où l'on fuit l'État ; l'histoire du marronnage, des cultes cachés et des quartiers réservés ; les jeux.
- **Choix maison** : la formule de la pression, les deux coefficients du reste, les seuils des cinq degrés, les DD, le facteur de prix, les crans de confiance.

---

## 7. L'impôt, la dépense et l'armée (V4-283)

Ce que le pouvoir prend, sur qui, ce qu'il en fait, et qui porte les armes. Le moteur tient déjà les **comptes** (un trésor, une dette, une monnaie) ; cette section dit **sur qui** pèse la recette, **à quoi** sert le surplus et **qui** se bat, sans toucher aux comptes en réglage `simple`. Décision : ADR 0205.

### 7.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Le trésor | par État, en **années de recette**, de −2 à 10 ; chaque année +1, moins l'armée (0,6 en paix, 1,15 en guerre) et 0,2 par crise (`sim/economie.ts`) | la recette n'a pas d'assiette : personne ne la paie |
| La dette, la monnaie | l'emprunt à une ville marchande, l'altération des pièces, le défaut, la révolte contre l'impôt (`sim/monnaie.ts`, V4-48) | rien : inchangé |
| Ce qui rapporte | les édits (taxe, monopole, régie : V4-87), le tribut et la tutelle (`sim/guerres.ts`), les péages et la fouille aux portes (V4-88) | qui perçoit |
| La dépense | l'armée, et rien d'autre ; le reste s'entasse | à quoi sert le surplus |
| Ce qu'un pouvoir rend | des **traces** : greniers publics, quarantaine, médecine, armée de métier, portes closes (`reponses.ts`) ; des institutions : maison de secours, ordre militaire | une trace ne coûte rien et ne s'éteint pas faute d'argent |
| La force à la guerre | `forceDe(population, trésor, stabilité)` (`sim/guerres.ts`) | qui se bat ne compte pas |
| Les soldats | la part « qui porte les armes » ; les compagnies de mercenaires qu'un État au trésor plein engage ; les bandes nées d'un `licenciement` ; la garde sans solde quand le trésor est vide (`sim/garde.ts`) | le mode de levée, et à qui l'armée obéit |
| Consentir à l'impôt | le §2.4 : le trésor vide sans rente ouvre une assemblée ; une rente la ferme ; qui sert à la guerre gagne voix | rien : cette section en donne les entrées |
| Les suites de la guerre | sacs, massacres, purges (`violences`) ; les captifs (servitude `war_captives`) ; le pacte de rançon (§3.3) ; les migrations ; les trente ans de crainte d'une ville conquise | l'occupation n'a pas de durée ni de règle |

### 7.2 Ce qu'on prélève : trois axes par État

**Le régime fiscal** d'un État est trois axes fermés, **déduits et jamais stockés** de son régime (§2.4, gardé), de sa forme de société, de ses lois et de ce qu'il tient.

| Axe | Crans | En clair |
|---|---|---|
| `base` | `heads` · `land` · `harvest` · `gates` · `sales` · `trades` | l'assiette principale : les têtes ; la terre ; la récolte (la dîme) ; les portes et les péages ; les ventes ; les métiers |
| `form` | `coin` · `kind` · `labour` | en pièces, en nature, en journées |
| `collector` | `agents` · `farmed` · `houses` · `communes` | perçu par des agents du prince ; affermé à des fermiers d'impôt ; levé par les maisons ; levé par les communes |

**D'où ils viennent** (la première ligne vraie l'emporte) :

- **`base`** : `gates` si l'État tient un col, un détroit ou un nœud de routes (ce que `routes` sait), ou si sa forme est `merchant` · `harvest` si sa forme est `temple` · `land` si la terre est aux maisons (§5.3) · `trades` si des guildes de métiers vivent dans sa capitale · `sales` si `commerce` est haute · sinon `heads`.
- **`form`** : `labour` si la corvée est admise par sa loi de servitude · `kind` si la monnaie est altérée sous 0,7 (les pièces ne valent plus : `sim/monnaie.ts`) ou si la forme est `bands`, `lineages` ou `temple` · sinon `coin`.
- **`collector`** : `houses` si les pouvoirs sont émiettés entre des maisons (axe `powers`) · `communes` si l'assemblée fait la loi, ou la forme est `lineages` · `agents` si l'emprise est haute ou la forme `scribal` · sinon `farmed` : un pouvoir qui n'a pas d'agents vend la perception.

**Précisions (V4-340).** « Émiettés entre des maisons » ne vaut ni pour des bandes ni pour des lignages, dont les pouvoirs sont émiettés entre tout le monde. Aucun fait de l'histoire n'émiettant encore les pouvoirs d'un royaume, la même chose se lit aussi à sa cause : la terre est aux maisons, `kinship` est haute, et l'emprise est négative. « Emprise haute » veut dire un pouvoir qui surveille ou qui mobilise (§2.4). `all_adults` demande aussi que les charges n'aillent pas à un seul genre (§2.6).

**Sur qui cela pèse.** Chaque assiette est une ligne de la table des lois du §2.7, par genre de groupe. Qui est **exempt** se lit sur la table des droits (§2.6) : le rang exempte.

| Assiette | Qui paie (bourse) | Qui y échappe | Source |
|---|---|---|---|
| `heads` | tout le monde autant : lourd pour qui travaille et qui est à l'écart (−2), léger pour qui possède (0) | qui a un rang, le clergé | choix maison |
| `land` | qui possède la terre (−1) ; mais là où le lien est `tenancy` (§5.3), la charge descend sur qui la travaille (−1) | les terres du temple, celles des exempts | choix maison |
| `harvest` | qui travaille la terre (−1), en proportion : une mauvaise année, on paie moins | personne | choix maison |
| `gates` | qui commerce (−1), et les étrangers d'abord | qui est d'ici, souvent | l'existant (V4-88) |
| `sales` | qui achète (−1) | personne | l'existant : la politique `tax` |
| `trades` | les métiers et leurs guildes (−1) | les métiers sans guilde, qui fraudent | choix maison |

**Qui perçoit change le grief, pas la recette de papier.** La recette reste **1 par an** : c'est l'unité des comptes. Le percepteur donne un rendement et un poids sur le tort (§2.9) :

| Percepteur | Rendement | Tort ressenti | Ce qui en naît |
|---|---|---|---|
| `agents` | 1,1 | × 1 | des charges à tenir (V4-298) |
| `farmed` | 1 | × 1,5 : le fermier a payé d'avance et se rembourse sur les gens | des fermiers d'impôt riches et haïs : un groupe `trade` de plus, cible ordinaire d'une émeute |
| `houses` | 0,9 | × 1 | les maisons gardent leur part, et leur rang |
| `communes` | 0,9 | × 0,7 : on se taxe soi-même | rien |

Tous ces nombres sont un **choix maison**, bornés pour que le trésor de dix graines reste dans son couloir.

**Ce qui n'a pas d'effet.** L'impôt n'appauvrit pas une ville *par nature* et ne l'enrichit pas quand on le baisse : la courbe de Laffer et le multiplicateur de la dépense sont des débats modernes, donc zéro. L'impôt agit par deux portes seulement : le **tort** qu'il fait à un groupe (qui conteste, §2.9, ou part) et ce que la **dépense** rend.

### 7.3 Ce qu'on en fait : huit postes

Aujourd'hui, une fois l'armée payée, le reste s'entasse. En réglage `vivantes`, le surplus de l'année **sert** : l'État finance des postes dans un ordre de priorité, à **0,1 année de recette par poste et par an**, tant qu'il reste du surplus. Ce qui n'est pas dépensé va au trésor, comme aujourd'hui.

| Poste | Ce qu'il change, et qui le lit | Qui le veut |
|---|---|---|
| `war` l'armée et les murs | déjà compté : c'est le coût de l'armée (§7.5) ; la trace « murailles » | qui porte les armes |
| `guard` la garde | le zèle de `loiDeLaVille` : sans ce poste, la garde est « sans solde » (`sim/garde.ts`, existant) | qui possède |
| `granaries` les greniers et les secours | tient la trace `public_granaries` et l'institution `relief_house` : sans ce poste dix ans, la trace s'éteint, cause « faute d'argent » | qui travaille, qui est à l'écart |
| `roads` les routes et les ponts | la tenue des liens, que lisent `routes` et les bandes (`route_mal_gardee`) | qui commerce |
| `splendour` le faste et les temples | la légitimité, **seulement** quand sa source est la tradition, la foi ou une personne (§2.4) ; les chantiers sont des lieux et des emplois | le clergé, la cour |
| `dole` le grain distribué | ouvre la porte `dole` du §5.5 | les citoyen·nes |
| `care` le soin | tient les traces `quarantine` et `medicine` ; ouvre une porte du soin (§7.7) | tout le monde, en temps d'épidémie |
| `childcare` la garde des enfants (V4-387, là où la parenté vit) | les naissances × 1,08 tant qu'on paie (§4.6 bis) | les métiers, les guildes d'artisans, un ordre du temple |
| `debt` le service de la dette | déjà compté par `sim/monnaie.ts` | la ville créancière |

**L'ordre des priorités** se déduit : `debt` et `war` d'abord (les comptes existants), puis les postes voulus par les groupes **qui ont voix** (axe `voice`), par poids décroissant (§2.2). Un pouvoir où seul·es les possédant·es ont voix paie la garde et les routes avant le grain ; une assemblée de tous paie les greniers d'abord. C'est la règle du §2.4 (« pour qui le pouvoir gouverne »), appliquée à la dépense.

**Couper.** Quand le trésor passe sous zéro, les postes tombent dans l'ordre inverse. Un poste coupé est un **acquis retiré** : un tort pour le groupe qui le voulait, au poids le plus lourd du §2.9. C'est ainsi qu'une dette devient une émeute, sans règle de plus.

**Un pouvoir se juge à ce qu'il rend.** Le tort d'un impôt, pour un groupe, est diminué d'un cran par poste financé qu'il voulait. C'est la lecture retenue de Levi (relue par ses résumés, §7.10) : on paie de meilleur gré quand le pouvoir tient sa part. Choix maison pour le cran.

### 7.4 Consentir, ou se passer de consentement

Rien à ajouter au §2.4, qui porte déjà la règle ; cette section en fixe les **entrées** :
- **« Le trésor vide »** : sous zéro depuis cinq ans.
- **« Une rente »** : plus de la moitié de la recette vient de ce qui ne se négocie avec personne : un édit `state_run` ou `monopoly` sur une mine, un tribut reçu, une assiette `gates` sur un col ou un détroit. Un État rentier ne convoque pas ; il n'a pas besoin de ses sujets, et ses sujets n'ont pas de prise sur lui tant que la rente dure.
- **« Des riches sans voix »** : la part des possédants (§5.4) passe un tiers et l'axe `voice` ne les compte pas.

### 7.5 Qui porte les armes

**Le régime des armes** d'un État est deux axes fermés, déduits.

| `levy` | Qui se bat | Quand |
|---|---|---|
| `raised` | des créatures, des morts ou des constructs | une puissance règne (V4-42), ou la pratique `animate_dead` est admise et le pouvoir a des mages |
| `slave_soldiers` | des asservis armés, élevés pour cela | forme `slave`, ou une part asservie d'un cinquième et l'axe `voice` à « personne » |
| `caste` | une part née pour les armes | forme `castes`, ou `rank` et `warlike` hautes |
| `sworn` | des obligés d'un serment, levés par leurs maisons | les pouvoirs émiettés entre des maisons |
| `mercenaries` | des compagnies payées le temps d'une guerre | forme `merchant`, ou `warlike` basse et un trésor au-dessus de trois années |
| `paid` | des soldats de métier, payés en paix | la trace `standing_army`, ou l'emprise haute |
| `all_adults` | tout adulte, sans égard au genre | `freedom` haute, et la table des droits (§2.6) ne ferme pas les armes |
| `all_free` | toute personne libre à qui la table des droits ouvre les armes | sinon : c'est la levée d'aujourd'hui |

| `command` | Qui commande | Quand |
|---|---|---|
| `paymaster` | le capitaine qu'on paie | `levy` vaut `mercenaries` |
| `order` | un ordre militaire | l'institution `military_order` vit dans la capitale |
| `houses` | les grandes maisons | `levy` vaut `sworn` ou `caste` |
| `captains` | des chefs élus ou reçus par l'épreuve | l'assemblée fait la loi, ou `selection` vaut l'élection ou l'épreuve |
| `ruler` | qui règne | sinon |

**Ce que chaque levée coûte, vaut, et fait au régime.** Le coût remplace les deux constantes d'aujourd'hui (0,6 et 1,15), qui restent celles de `paid` et du réglage `simple`.

| `levy` | Coût paix / guerre | Force (facteur de `forceDe`) | À qui elle obéit | Ce qu'elle fait au régime |
|---|---|---|---|---|
| `all_free`, `all_adults` | 0,3 / 1,0 | 1 ; 0,8 au-delà de deux ans de guerre (les champs attendent) | à l'assemblée ou à la coutume : elle ne tire pas sur les siens (la répression d'une révolte y vaut la moitié) | qui se bat vote : la ligne du §2.4 « un groupe qui sert à la guerre » |
| `paid` | 0,6 / 1,15 | 1,1 | à qui la paie, **tant qu'elle est payée** ; deux ans sans solde : une mutinerie | permet de réunir les pouvoirs en une main ; le trésor vide en fait une faiseuse de princes |
| `mercenaries` | 0,2 / 1,4 | 1,1, et 0 si le trésor ne suit plus | au contrat | ne donne voix à personne ; licenciée, elle devient une bande (l'existant), parfois chez son ancien maître |
| `sworn` | 0,2 / 0,8 | 0,9 ; une maison lésée ne vient pas (elle ôte sa part) | à sa maison d'abord | garde les pouvoirs émiettés ; le prince ne peut rien contre ses grands |
| `caste` | 0,4 / 0,9 | 1,1 | à son rang | ferme `voice` à qui n'en est pas |
| `slave_soldiers` | 0,5 / 1,0 | 1,1 | à son corps | peut prendre le trône : quand le prince est faible (légitimité basse), le coup de force vient d'elle |
| `raised` | 0,3 / 0,6 | 1 | à qui la lève, et à personne après sa mort | dispense de tout consentement, comme une rente ; les voisins la jugent (§1.5) |

Sources : que la part des gens armés élargisse la voix est une thèse d'Andreski ; que l'armée de métier impayée fasse et défasse les princes, de Finer. Les deux sont citées **de mémoire** : les lignes sont des choix maison qui s'en inspirent, et les nombres sont à régler au banc.

**Le coup de force** n'est pas un événement de plus : c'est l'issue « le pouvoir tombe » du §2.9, dont l'auteur est l'armée quand trois choses sont vraies : elle n'obéit pas d'abord à qui règne (colonne « à qui elle obéit »), elle a un tort (la solde, un rang refusé), et la légitimité est basse. La cause est écrite.

**Un soldat sans guerre.** La paix licencie : c'est déjà la première cause des bandes (`licenciement`). S'y ajoutent, sans objet nouveau : en `paid`, rien (on les garde, et ils coûtent) ; en `all_free`, ils rentrent aux champs ; en `mercenaries`, la bande. Un vétéran est une personne de la part « qui porte les armes », avec sa condition (V4-221) et ses pentes.

### 7.6 Les suites de la guerre

| Suite | Ce qui existe | Ce que cette section ajoute |
|---|---|---|
| Le sac, le massacre | événements de `violences`, marques sur la ville | rien |
| L'occupation | la ville prise change de maître ; trente ans de crainte | une **garnison** tant que dure la crainte : la loi du vainqueur s'applique, le zèle y est celui du vainqueur plus 0,1, et l'opposition y vit sous la règle de l'envers (§6, genre `dissent`). Rien n'est gardé : la durée se lit sur l'année de la prise |
| Les captifs | la forme `war_captives` et sa loi | là où un pacte `ransom` lie les deux États (§3.3), les captifs de rang sont rendus contre 0,2 année de recette du vaincu, au journal ; sans pacte, ils suivent la loi de servitude du vainqueur |
| Les soldats démobilisés | les bandes par `licenciement` | §7.5 |
| Les réfugiés | les migrations (`sim/migrations.ts`) | la ville qui reçoit les compte dans sa part « à l'écart » pendant dix ans, sans droits d'ici tant que `belonging` ne les ouvre pas (§2.6) : c'est un groupe `people`, avec son grief |

**Précisions (V4-341).** Un État relit son impôt, son armée et l'ordre de ses postes tous les dix ans ; entre deux, l'histoire garde ce qu'il a décidé. Il paie autant de postes que son surplus en couvre, et tous si son trésor passe deux années de recette. Un pouvoir que personne n'écoute paie sa garde et son faste. Un groupe ne se plaint d'un impôt au grand jour qu'à partir d'un tort de 0,3. Le trésor mesuré : médiane de 4,8 à 9,6 années selon la graine, sous zéro 3 à 12 % du temps. Détail dans le ticket.

**Précisions (V4-342).** Habiter, c'est tenir un logis depuis quatre-vingt-dix jours : l'impôt annuel, la levée et le serment ne visent que qui habite ; les portes et les ventes restent le péage et la taxe qui existent déjà. Refuser l'appel ou quitter le service est le délit de désertion, jugé par la loi du lieu. Le soin annonce son prix avant de se donner. Les nombres sont des choix maison, dans le ticket.

### 7.7 Le soin

**Qui soigne** : cinq portes, fermées, chacune déduite pour une ville, comme les portes du secours (§5.5).

| Porte | Elle existe quand | Pour qui | À quel prix |
|---|---|---|---|
| `kin` les siens | toujours | la parenté | rien ; soigne le courant |
| `healer` une guérisseuse, un rebouteux | la ville a le métier (bloc `settlement`) | qui paie | un jour de son train de vie par soin |
| `temple` le temple | `temple_order` ou `relief_house` | les fidèles d'abord ; tous si `mutual_aid` est haute ; une offrande | une offrande, ou rien |
| `school` l'école | la trace `medicine` ou l'institution `school` | qui paie ; gratuit si le poste `care` est financé | trois jours de train de vie |
| `magic` un sort payant | quelqu'un sait le lancer (V4-97, existant) | qui paie, et à qui la loi de la magie l'ouvre (§2.6) | les prix de V4-97, inchangés |

Les prix en « jours de train de vie » sont un choix maison ; rien ne vient d'un modèle. **Ce que la porte soigne** suit les règles du jeu (repos, soins, sorts) : cette table dit qui, pour qui et combien, pas ce qui guérit.

**Une épidémie** garde ses règles (les traces `quarantine`, `closed_gates`, `medicine` naissent des crises, V4-36). Deux précisions : ces traces sont **tenues** par le poste `care` (sans lui dix ans, elles s'éteignent) ; et pendant l'épidémie, la quarantaine est une loi qui pèse sur qui commerce (bourse −1, liberté −1), contestable comme une autre.

### 7.8 Ce que le personnage voit et peut faire

Tout vaut pour un PNJ.

- **Ce qu'il voit.** Le bloc « Ville » dit en une phrase ce qu'on paie ici et à qui (« on paie aux portes, à des fermiers »), qui porte les armes, et ce que la ville rend (ses greniers, son école, sa garde payée ou non). Jamais un chiffre de trésor : le personnage voit des effets, une garde qui mendie, un grenier vide.
- **Payer.** Le péage et la taxe sur une vente existent. S'y ajoute, pour un personnage qui **habite** (un logis tenu plus d'une saison) : l'impôt de l'assiette d'ici, une fois l'an, sur son train de vie ; en `labour`, des journées dues, qu'il fait ou qu'il rachète. S'il a un rang ou une exemption, il ne paie pas. Frauder est le délit `fraud`, existant.
- **Être levé.** En `all_free` ou `all_adults`, un personnage qui est des nôtres peut être appelé quand la guerre vient : il sert, paie un remplaçant là où l'usage l'admet (`commerce` haute), ou part, et c'est un délit. Étranger, on ne l'appelle pas.
- **S'engager.** En `paid`, à la solde (un emploi stable, §5) ; en `mercenaries`, dans une compagnie (V4-216, existant) ; en `sworn`, par un serment à une maison, qui lie (la valeur `oath`).
- **Percevoir et gouverner** : tenir la ferme d'un impôt ou une charge est le sujet de V4-298.
- **Se faire soigner** : les portes du §7.7, avec leur prix annoncé avant ; un étranger n'a pas la porte du temple là où elle est aux fidèles.
- **Dans une ville occupée** : la loi du vainqueur, une garde plus dure, et un envers à trouver (§6).

Les canaux (§31.5 de l'histoire) : décision du moteur (ce qu'on doit, l'appel, le prix du soin), écran (le bloc « Ville »), événement de la ville (une levée, une mutinerie, un poste coupé), nouvelle (une assemblée convoquée), fait pour la plume.

### 7.9 Quatre États, de bout en bout

**Une cité de citoyens en armes : Marenque.** L'assemblée fait la loi, `freedom` haute, `warlike` moyenne, un nœud de routes. Déduit : assiette `gates`, en `coin`, levée par les `communes` ; `levy` `all_adults`, `command` `captains`. Coût de l'armée 0,3 : il reste 0,7 de surplus, que l'assemblée met aux greniers, aux routes, au soin, à la garde. Le tort de l'impôt est faible (on se taxe soi-même, et la ville rend). Sa faiblesse : une guerre de plus de deux ans vide ses champs, et sa force tombe. **Le personnage** citoyen est appelé à la guerre et vote ; étranger, il paie aux portes plus que les autres et n'est pas appelé.

**Un royaume à soldats payés et à fermiers d'impôt : le Brannois.** Une personne fait la loi, emprise moyenne, pas d'agents, la trace « armée de métier » depuis une vieille guerre. Déduit : `heads`, `coin`, `farmed` ; `paid`, `ruler`. L'armée coûte 0,6 ; le reste va au faste, parce que la légitimité y vient de la tradition et que seule la cour a voix. La capitation pèse sur qui travaille, et les fermiers en rajoutent : le tort est à son plus haut. Une guerre longue : le trésor passe sous zéro, l'emprunt, puis l'altération des pièces (l'existant). Le faste est coupé le premier, puis la solde manque deux ans : mutinerie, et l'armée fait un prince, cause au journal. **Le personnage** qui y habite paie sa tête à un fermier qu'on peut acheter, haïr ou voler ; il peut s'engager à la solde, et se retrouver dans la mutinerie.

**Une cité marchande à mercenaires : Brumeval** (§5.12). Forme `merchant`, un détroit, une emprise haute sur son port. Déduit : `gates`, `coin`, `agents` ; `mercenaries`, `paymaster`. Le détroit est une **rente** : le conseil ne convoque personne et ne doit rien à ses artisans. En paix l'armée ne coûte presque rien, et le trésor s'emplit. En guerre il loue deux compagnies ; à la paix il les licencie, et l'une d'elles tient désormais la route du nord, la sienne. **Le personnage** peut s'engager dans la compagnie, ou escorter les convois contre elle un an plus tard.

**Un pays de maisons jurées : la marche d'Orsène.** Pouvoirs émiettés, terre aux maisons, lien `tenancy`, une monnaie altérée dont personne ne veut. Déduit : `land`, `kind`, `houses` ; `sworn`, `houses`. Le prince reçoit peu et ne commande rien sans ses grands ; l'impôt de la terre descend sur les tenanciers. Une maison lésée ne vient pas à l'appel, et la force du pays baisse de sa part. Pas de coup de force ici : des refus. **Le personnage** peut jurer à une maison, et la suivre quand elle refuse l'appel du prince.

### 7.10 Ce qu'on prend aux jeux, le réglage, le poids, le code, les sources

**Aux jeux** (de mémoire) : à Crusader Kings 3, les levées contre les hommes d'armes, et les vassaux qui ne viennent pas ; à Europa Universalis IV, le mercenaire cher et sûr tant qu'on paie ; à Victoria 3, l'impôt qui pèse sur un groupe et la dépense qu'un groupe réclame ; à Songs of Syx, l'armée comme des gens qu'on retire du travail. On laisse les curseurs de taux : ici personne ne règle un pourcentage.

- **Le MJ garde la main** : un champ optionnel `fiscal` et un champ `arms` du bloc de l'État (ou de la faction qui le porte), chaque axe optionnel, sans migration.
- **Un réglage de monde, `finances`** : `simple` (défaut : les comptes d'aujourd'hui, à l'octet) ou `vivantes`.
- **Le poids** : rien dans l'instantané. Cinq axes par État, déduits d'axes déjà gardés ; l'ordre des postes se recalcule chaque année pour chaque État, une dizaine de lectures. Les événements (mutinerie, poste coupé, levée) vont au journal : moins de 1 ko.
- **Aucune couche nouvelle** : `economie` porte les postes et le coût de la levée, `guerres` le facteur de force, `politique` le coup de force et le consentement, `reponses` l'extinction d'une trace faute d'argent, `bandes` les licenciés.
- **Le code** : V4-340 (le régime fiscal et les armes, déduits), V4-341 (la dépense et la levée dans l'histoire), V4-342 (l'impôt, l'appel et le soin en jeu).

**Les sources.** Relus ce jour (30 décembre 2026) par leurs résumés en ligne : Levi, *Of Rule and Revenue* (un impôt intrusif ne tient que par un consentement « quasi volontaire », qui suppose que le pouvoir tienne sa part) ; Tilly, *Coercion, Capital, and European States* (la guerre de plus en plus chère, et des cités marchandes là où dominent le capital et les marchands). Les résumés lus ne décrivent pas le marchandage entre prince et contribuables dans le détail : la ligne du §2.4 reste un choix maison inspiré d'eux. De mémoire, non relus : Scheidel sur l'impôt, Finer, Andreski, les jeux. Laffer et le multiplicateur : écartés. **Choix maison** : toutes les tables, les rendements, les coûts par levée, le prix d'un poste.

---

## 8. Le savoir (V4-284)

Ce qu'un peuple sait faire, qui le sait, qui sait lire, et comment une technique passe d'une ville à l'autre ou se perd. Le moteur a déjà le bon mécanisme : **les traces** de la famille « inventer », qu'une ville garde d'une crise, qui s'usent et qui passent aux voisines. Cette section **allonge la liste**, dit ce que chaque savoir exige, qui le tient et par où il voyage. Elle ne crée ni arbre ni époque. Décision : ADR 0206.

### 8.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Les savoirs | onze traces de la famille `inventer` (`worldgen/reponses.ts`) : `medicine`, `crop_rotation`, `irrigation`, `sturdy_building`, `fortification`, `new_trades`, `terraces`, `healing_circle`, `conjured_bread`, `called_rain`, `magic_school` ; chacune a un effet que le moteur compte | rien sur les navires, le métal, l'écrit, les comptes, les routes |
| Leur naissance | une réponse à une crise, tirée d'après les valeurs, la richesse, la magie de la ville, et les savoirs déjà là (`apres` : un savoir en amène un autre) | un savoir ne naît jamais d'une rencontre |
| Leur usure | 0,005 par pas ; doublée quand la ville a perdu la moitié de ses gens ; ralentie par les institutions (l'école : × 0,35 ; le tribunal de la foi : × 1,3) (`sim/reponses.ts`) | la perte ne dit pas pourquoi |
| Leur voyage | une ville prend une trace d'une voisine toute proche aux mêmes goûts ; le conquérant apporte ses lois | tout passe de la même façon : il n'y a pas de secret |
| Huit traces au plus par ville | `TRACES_MAX` | voir §8.9 |
| L'école | institution `school` | qui y entre |
| La magie | le niveau de magie d'une ville (0 à 1), les écoles et les ordres (V4-42), les puissances (`puissances.ts`) | ce que la magie courante change à la justice, à la guerre, aux nouvelles |
| Les langues | une langue par peuple et par État (`langue.ts`, V4-37) | qui lit, et dans quelle langue |
| Les ruines | V4-43 | ce qu'on y retrouve |
| Fabriquer | V4-89 | ce qui se fabrique *ici* |

### 8.2 Seize savoirs, et pas un de plus

Les onze qui existent, et **cinq nouveaux**, ajoutés **à la fin** de `TRACES` (l'ordre gardé ne change jamais). Chacun change une grandeur que le moteur compte déjà, et **exige** quelque chose : sans cela il ne naît pas, et il se perd (§8.5).

| Savoir | Ce qu'il change (qui le lit) | Ce qu'il exige |
|---|---|---|
| `crop_rotation`, `irrigation`, `terraces` *(existants)* | la récolte, la sécheresse, la terre | des champs ; pour `irrigation`, une eau à retenir |
| `sturdy_building`, `fortification` *(existants)* | les catastrophes, le siège | de la pierre ou du bois à portée (`stone`, `timber`) |
| `medicine` *(existant)* | la virulence, la contagion | une ville de 2 000 âmes |
| `new_trades` *(existant)* | la richesse | une ville de 3 000 âmes |
| `healing_circle`, `conjured_bread`, `called_rain`, `magic_school` *(existants)* | le soin, la faim, la sécheresse, la richesse | de la magie dans la ville, et une loi qui l'admet (§2.6) |
| **`shipwrights`** les charpentiers de marine | les liens de mer de la ville : ce que `routes` et le commerce en tirent, et la portée d'une flotte en guerre | un port, du bois (`timber`) |
| **`fine_metal`** le beau métal | la force à la guerre (l'effet `guerre` des traces) et ce qui se forge ici (V4-89) | du fer (`iron`), du bois ou du charbon, une ville de 1 000 âmes |
| **`writing`** l'écrit | l'usure de tous les autres savoirs de la ville (comme une école) ; ouvre la forme `scribal`, la loi écrite, le contrat (§5.8) | une ville de 1 000 âmes, ou un temple |
| **`accounts`** les comptes | le crédit de la ville (l'effet `credit` qu'ont déjà les guildes) et la perception par des agents (§7.2) | `writing` ; un commerce |
| **`road_building`** l'art des routes | la tenue des liens de terre que lit `routes`, et par elle les bandes | de la pierre (`stone`), un État qui tient deux villes |

**Les exigences des onze anciens sont nouvelles** : elles ne valent qu'en réglage `vivants` (§8.9) ; en `simple`, les onze naissent et durent comme aujourd'hui.

**Pourquoi ces seize et pas vingt.** Un savoir entre dans la liste si, et seulement si, une couche existante lit ce qu'il change. La poudre, l'imprimerie, la vapeur n'y entrent pas : le monde reste celui de D&D.

**Les effets des cinq nouveaux** sont des facteurs du même ordre que les anciens (entre 0,9 et 1,1 sur la grandeur lue), un **choix maison** à régler au banc.

**Précisions du code (V4-343).** Les effets : `shipwrights` porte les liens de mer et `road_building` les liens de terre (× 1,1 sur le volume du lien, le bout qui tient le savoir l'emporte) ; `fine_metal`, l'effet `guerre` (× 1,1) ; `writing`, l'usure des autres savoirs (× 0,9) ; `accounts`, le crédit (× 1,1). Le réglage se nomme `savoirs`, de crans `simple` et `alive` (comme les autres réglages du code). En `alive`, l'exigence vaut aussi pour ce qu'une voisine transmet et pour ce que des colons emportent. Une eau à retenir est une rivière ; un commerce, deux mille âmes ou un port ; un temple, un ordre du temple ; le bois tient lieu de charbon.

**Précisions du code (V4-344, choix maison).** L'école porte à une ville à deux étapes au plus (pour « dix jours ») ; le temple, à la première ville de la même foi qui ne sait pas le savoir, parmi vingt tirées d'un point de la carte. Chaque ville relit l'école, le temple et l'usage de ses savoirs une fois en vingt ans, à son tour ; à son tour, l'école envoie une fois sur deux, le temple deux fois sur cinq ; un porteur fait passer une fois sur deux, le savoir le plus vif qu'il peut emporter. Un peuple a son quartier à partir d'un dixième de la ville. La mémoire de « depuis quand ce qu'il exige manque » vit hors de l'instantané : une histoire reprise recompte les vingt ans. Une ville refondée retrouve le savoir de sa ruine à la moitié de sa force passée. La magie courante : des mages connus et pas d'interdit ; un souverain se rappelle une fois par règne, quatre fois sur dix (magie connue) ou six (partout), et vit de trois à dix ans de plus ; le rappel n'est tenté que là où il est au plus « mal vu ». La vérité contrainte ôte le privilège de l'argent, pas celui de la naissance, et ajoute 0,2 à la réprobation de la torture pour savoir. La page le lit d'un drapeau `knowledge` du résumé, posé seulement au réglage vivant.

### 8.3 Qui sait

Pour chaque savoir d'une ville, **qui le tient** est un axe fermé, `keeper`, déduit (rien n'est gardé de plus que la trace) :

| `keeper` | Quand (la première ligne vraie) | Ce que cela change |
|---|---|---|
| `state` un savoir d'État | le secteur qui en vit est à la couronne (§5.3), ou la forme est `scribal` et le savoir est `writing`, `accounts`, `fortification` ou `road_building` | ne passe pas aux voisines ; se donne par un pacte (§3) |
| `guild_secret` le secret d'une guilde | le secteur est à la guilde, pour `fine_metal`, `shipwrights`, `new_trades`, `sturdy_building` | ne passe pas aux voisines ; s'apprend en étant reçu·e (§5.11) |
| `clergy` le clergé | la forme est `temple`, ou une institution `temple_order` et le savoir est `medicine`, `writing`, `called_rain` | passe de temple en temple de la même foi, même loin |
| `people` un peuple, une espèce | la ville a un peuple minoritaire à quartier (§2.2) arrivé avec ce savoir (la cause de la trace le dit) | part avec lui s'il est chassé |
| `trade` un métier | le savoir fait vivre un métier de la ville | passe aux voisines, lentement |
| `everyone` tout le monde | sinon | passe aux voisines comme aujourd'hui |

**Qui tient le savoir tient un pouvoir** : un savoir `guild_secret` ou `state` est un fait qui se vend (V4-275) et un interdit du genre `knowledge` (§6.2) quand on le sort : le livrer est un délit là où il est gardé.

**Qui lit.** `lettres(ville)` est un cran déduit, parmi quatre : `none` (personne : pas de `writing` à portée) ; `few` (le clergé ou les scribes : `writing` tenu par `clergy` ou `state`) ; `trades` (qui commerce et qui a un métier : forme `merchant`, ou `accounts`) ; `many` (une école, `knowledge` haute, et `writing` à tous). **En quelle langue** : celle du peuple, ou une **langue savante** quand le savoir est venu d'ailleurs ou tenu par un clergé (la langue de l'État ou celle de la foi, que `languesDesEtats` connaît). En réglage `langues` « simples », tout le monde lit la même.

Ce que lire change : le contrat et le gage écrits (§5.8), la charte qu'on invoque (un vestige, §2.4), le placard et la supplique (le deuxième degré du §2.9 demande au moins `few`), les livres, et la vitesse des nouvelles (V4-287).

### 8.4 Comment un savoir naît et voyage

Un savoir naît de **deux** façons, jamais d'une troisième :
- **d'un besoin** : la réponse à une crise, comme aujourd'hui (`reponses.ts`). Les cinq nouveaux reçoivent leur crise : `shipwrights`, un naufrage ou un blocus ; `fine_metal`, une défaite ; `writing`, une succession disputée ou une dette qu'on ne peut prouver ; `accounts`, un défaut ; `road_building`, une famine dans une ville que ses voisines ne pouvaient pas ravitailler ;
- **d'une rencontre** : il arrive d'ailleurs, par l'un des porteurs ci-dessous.

| Porteur | Ce qui le déclenche (l'existant) | Ce qu'il porte |
|---|---|---|
| le voisinage | la règle d'aujourd'hui | les savoirs `everyone` et `trade` |
| un exil | une migration, une persécution (`sim/migrations.ts`, la trace `diaspora`) | tout savoir que tenaient ceux qui partent, secrets compris |
| des captifs | une ville prise, la forme `war_captives` | un savoir `trade` ou `guild_secret` de la ville prise |
| une union entre maisons | un mariage d'alliance (§16.3 des intrigues, §4) | un savoir `guild_secret`, avec la personne |
| un pacte | un pacte `trade`, une ligue, une tutelle (§3) | un savoir `state`, parce qu'on le donne |
| une école | l'institution `school` dans une ville : « on vient de loin y apprendre » | tout savoir non secret de la ville, vers les villes à dix jours |
| une conquête | la trace `conqueror_ways` | les savoirs `state` du vainqueur |
| un temple | une même foi dans les deux villes | les savoirs `clergy` |
| un livre | un livre sorti d'une ruine ou volé (§8.6) | un seul savoir |

Chaque passage écrit un événement `knowledge_passed` (le savoir, d'où, vers où, par quel porteur). **Un savoir n'arrive que là où ce qu'il exige est réuni** : l'art des navires n'entre pas dans une ville sans port.

**Ce qui freine** : `novelty` basse (on se méfie de ce qui vient d'ailleurs), `openness` basse (on se méfie de qui l'apporte), un tribunal de la foi. **Ce qui aide** : une école, `knowledge` haute, un commerce. Cela se lit sur les poids qui existent ; Mokyr (cité de mémoire) dit la même chose en d'autres termes, sans fonder un chiffre.

### 8.5 Comment un savoir se perd

- **L'usure** d'aujourd'hui reste : un savoir que rien n'entretient s'efface, moins vite avec une école ou l'écrit.
- **Il ne sert plus** : ce qu'il exige n'est plus là depuis vingt ans (le filon vide, le port ensablé, la ville tombée sous sa taille). Il s'efface au pas suivant, cause écrite. C'est la cause de perte la mieux établie.
- **Ceux qui le tenaient sont partis** : un savoir `people`, `guild_secret` ou `clergy` suit ses porteurs quand ils sont chassés, tués ou s'en vont.
- **La ville meurt** : ses savoirs meurent avec elle, sauf ceux qu'un exil a portés ; la ruine en garde **un**, celui de plus grande force, à retrouver (V4-43).

**Le doublement de l'usure quand la ville a perdu la moitié de ses gens** existe dans le code. Il s'appuie sur une thèse (Henrich, la Tasmanie) que la recherche **conteste** (Read 2006, relu par son résumé : la perte tient plutôt à un changement dans la façon de vivre qu'au nombre). Selon la règle de l'auteur, un effet contesté vaut zéro : en réglage `vivants`, ce doublement disparaît, et la règle « il ne sert plus » le remplace. En réglage `simple`, rien ne change.

**Le garde-fou, mesuré.** Pas d'arbre, pas d'époque : la liste est fermée, aucun savoir n'en « débloque » un autre au sens d'un palier (`apres` ne fait que doubler une chance), et le monde ne monte pas. Critère pour le banc : sur dix graines, **le nombre moyen de savoirs par ville ne croît pas** sur les trois derniers siècles simulés. S'il croît, c'est un défaut à régler, pas un progrès.

### 8.6 Les livres, les ruines, les écoles

- **Un livre** n'est pas un objet nouveau du moteur : c'est un objet du jeu (V4-89) qui porte l'une de trois choses, un **savoir** de la liste, une **recette**, ou un **fait** (V4-275). Il a une langue. Qui ne la lit pas ne peut que le vendre.
- **Une ruine** garde un savoir (§8.5). Le retrouver et le rapporter dans une ville qui réunit ce qu'il exige le fait renaître là : événement `knowledge_recovered`, cause « un livre sorti de telle ruine ». C'est la seule façon qu'un savoir perdu partout revienne.
- **Une école** (`school`) est le lieu où l'on apprend sans être du métier, contre paiement ; **une école de magie** (`magic_school`) garde ses règles de V4-42. Une bibliothèque n'est pas une institution de plus : c'est le lieu d'une école ou d'un temple qui a `writing`.
- **Un livre interdit** est un interdit du genre `knowledge` (§6.2), dans trois cas fermés : il porte un courant condamné, une école de magie que la loi refuse, ou un savoir `state` ou `guild_secret` sorti de chez lui. L'envers s'y applique sans règle de plus.

### 8.7 Ce que la magie courante change

La magie existe déjà comme niveau par ville, comme traces et comme droit (§2.6). Ce qui manquait : ce qu'elle fait à la justice, à la guerre, aux nouvelles. Six usages, liste fermée ; chacun n'existe que si la ville a de la magie, que la loi l'admet, et que quelqu'un paie.

| Usage | Qui y a accès | Ce que cela change | Qui le lit |
|---|---|---|---|
| le soin | qui paie (V4-97), ou tous là où un `healing_circle` est tenu | l'existant | les épidémies ; la porte `magic` du soin (§7.7) |
| le pain créé | la ville, en disette | l'existant (`conjured_bread`) | la faim |
| la pluie appelée | la ville | l'existant (`called_rain`) | la sécheresse |
| rappeler un mort | les riches seulement : le prix de V4-97 le dit | la mort d'un grand n'est plus sûre. Trois suites : une succession ne s'ouvre qu'à l'échec ou au refus du rappel ; un meurtre dont la victime est rappelée se juge comme une blessure là où la loi le dit (la pratique `raise_dead` se juge, §1.11) ; l'héritage attend sept jours | la succession (§23 de l'histoire), la loi (V4-47), la parenté (§4) |
| le message au loin | les États et les grandes maisons | une nouvelle entre deux capitales qui ont un mage arrive le jour même ; le reste du pays l'apprend par ses routes | les nouvelles (`heuresDesNouvelles`, V4-344) |
| la vérité contrainte | qui juge (§2.5), là où la magie est admise | un témoignage peut être éprouvé : le privilège des riches devant le juge (`privilege` de `loiDeLaVille`) tombe d'un cran ; la pratique `torture_truth` est jugée plus durement, puisqu'on peut s'en passer | la loi (V4-47), les jugements (§1.5) |

- **À la guerre**, rien de neuf ici : la levée `raised` est au §7.5, les puissances sont dans `puissances.ts`, et un cercle de mages ne change pas la force d'un État tant qu'aucune source ne dit de combien.
- **Dans l'économie**, le pain créé ne nourrit pas une ville à l'année : il vaut pour une disette, comme aujourd'hui. Aucun de ces usages ne fait baisser un prix *par nature* ; le prix des services magiques appartient à V4-288.
- Tous ces effets sont un **choix maison**, tenus petits : la magie courante corrige une crise, elle ne refait pas la société.

### 8.8 Ce que le personnage voit et peut faire

Tout vaut pour un PNJ.

- **Ce qu'il voit.** Le bloc « Ville » dit déjà les traces en une phrase chacune (« ses remparts sont savants ») ; il dit en plus, pour un savoir secret, seulement **qu'il existe** (« on y forge un acier que personne d'autre ne sait faire »), jamais le secret. Il dit qui lit, et en quelle langue.
- **Apprendre.** `enseignantsDe(ville, savoir)` rend qui peut enseigner ici, d'après `keeper` : un maître du métier (être pris en apprentissage : du temps, un prix en train de vie) ; la guilde (être reçu·e, §5.11) ; l'école (payer) ; le temple (en être) ; un livre (le lire). Ce qu'apprendre donne **au personnage** se lit sur les règles : une maîtrise d'outil, une langue, une recette de fabrication (V4-89), un fait (V4-275). Le temps et le coût viennent d'une table, jamais d'un modèle. L'apprentissage auprès d'un maître des règles sans classes de l'auteur se branchera sur cette même fonction.
- **Fabriquer.** Ce qui se fabrique ici dépend des savoirs d'ici : un navire s'achète là où il y a des `shipwrights`, une arme de maître là où il y a `fine_metal`.
- **Porter un savoir.** Le personnage est un porteur comme un autre : un livre sorti d'une ruine, un secret appris puis vendu à une ville rivale, un maître convaincu de partir. Si la ville d'arrivée réunit ce que le savoir exige, il y naît, avec le personnage pour cause au journal ; la guilde ou l'État lésé s'en souvient (une rancune, un délit).
- **Lire.** Un personnage qui ne lit pas la langue d'ici paie un scribe là où il y en a (cran `few` et plus).

Les canaux (§31.5) : décision du moteur (qui enseigne, à quel prix, ce qui se fabrique), écran (le bloc « Ville »), événement de la ville (un savoir arrive, se perd), fait pour la plume.

**Précisions du code (V4-345, choix maison).** Une leçon par nuit passée dans la ville, cinquante pour un savoir ou une langue ; l'outil du SRD gagné est dans `OUTIL_DU_SAVOIR`. Ce qu'un livre porte n'est écrit nulle part avant d'être lu. Un savoir porté en jeu vit dans la scène (`etudes.portes`) et se pose sur la ville comme une trace venue d'ailleurs ; une ville pleine cède sa trace la moins vive. `issueDuPassage` sert l'exil dans l'histoire et le personnage.

### 8.9 Trois histoires, le réglage, le poids, le code, les sources

**Un secret de guilde qui s'en va.** Brumeval (§5.12) tient `fine_metal` en `guild_secret` : il ne passe à aucune voisine depuis un siècle. Les compagnons qui ne passent jamais maîtres s'en vont (§5.9) ; un tiers s'installe à Marenque, qui a du fer et du bois. Événement `knowledge_passed`, porteur « un exil », cause : le départ des compagnons. Brumeval perd son avantage à la guerre, pas son acier.

**Un savoir perdu et retrouvé.** Port-Cendre s'ensable ; vingt ans sans port, `shipwrights` s'efface, cause « il ne sert plus ». La ville voisine, tombée à la peste, gardait dans sa ruine un traité de charpente. Trois siècles plus tard, un personnage le sort et le porte à une ville de port : le savoir renaît là, cause au journal. S'il ne lit pas la langue du traité, il lui faut un scribe, ou un acheteur.

**Un savoir tenu par un clergé.** Dans une ville de forme `temple`, `writing` et `medicine` sont tenus par `clergy` : le cran de lecture est `few`, la langue savante est celle de la foi. Les deux savoirs passent de temple en temple à cent lieues, et pas au village d'à côté. Le jour où un schisme chasse le clergé, la ville garde ses malades et perd ses médecins.

- **Le MJ garde la main** : une trace écrite au bloc `settlement` l'emporte, comme aujourd'hui ; un champ optionnel dit qui tient un savoir.
- **Un réglage de monde, `savoirs`** : `simple` (défaut : les onze traces, leur usure et leur voyage d'aujourd'hui) ou `vivants`.
- **Le poids** : cinq clés de plus dans une liste qui existe ; rien d'autre n'est gardé (`keeper` et `lettres` se déduisent). **Une tension à mesurer** : une ville garde huit traces au plus, tous genres mêlés ; cinq savoirs de plus se disputent ces huit places avec les lois et les souvenirs. Le banc dira si des savoirs chassent des souvenirs ; si oui, la limite passe à dix (deux octets de plus par ville, environ 1,4 ko pour un monde de 680 villes), décision à prendre alors, pas avant.
- **Aucune couche nouvelle** : `reponses` porte les naissances, les passages et les pertes ; `routes`, `guerres`, `monnaie` lisent les effets des cinq nouveaux.
- **Le code** : V4-343 (les cinq savoirs, ce qu'ils exigent, qui les tient, qui lit), V4-344 (les porteurs, la perte, les ruines, la magie courante), V4-345 (apprendre, lire, fabriquer et porter un savoir en jeu).

**Les sources.** Relus ce jour (30 décembre 2026) par leurs résumés en ligne : Henrich 2004 sur la Tasmanie (la perte de savoirs liée au nombre de gens) et la critique de Read 2006 (le modèle ne s'accorde ni aux fouilles ni à l'ethnographie) : thèse **contestée**, d'où le §8.5. De mémoire, non relus : Mokyr, Goody sur l'écrit, Diamond et ses critiques, les jeux (Dwarf Fortress pour les savants et les livres ; Caves of Qud pour les secrets et les recettes ; Civilization pour ce qu'il ne faut pas faire : un arbre qui monte). **Choix maison** : la liste des cinq nouveaux, leurs exigences, leurs effets, les tables de `keeper` et de `lettres`, les six usages de la magie.

---

## 9. L'information et la parole (V4-287)

Qui dit quoi dans une ville, qui tient chaque voix, ce que le pouvoir fait de la parole, et quelle version d'un fait arrive au personnage. Le moteur fait déjà voyager les nouvelles, les déforme avec la distance et les corrige ; il garde la version de chaque peuple et la rumeur sur le personnage. Il manque **qui parle** : une nouvelle arrive aujourd'hui de nulle part. Décision : ADR 0207.

### 9.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Les nouvelles | leur délai par les routes, l'hiver, la guerre, l'épidémie ; quatre versions selon la distance (`fidele`, `exageree`, `attenuee`, `mauvais_lieu`) ; la correction une à trois semaines après ; qui arrive avant elles peut les annoncer (`worldgen/nouvelles.ts`, V4-46) | une nouvelle n'a pas de bouche : personne ne la dit, personne ne la tait |
| Les récits des peuples | la version que chaque peuple garde d'un fait ancien, les conteurs (`history/recits.ts`, V4-45) | rien : c'est la règle à étendre au présent |
| La réputation | hauts faits, rumeur qui grossit, se déforme et précède le personnage, surnoms (`src/core/reputation/`) | ce qu'un pouvoir en fait |
| Ce que chacun sait | `npc_knowledge`, les façades | rien |
| Les événements cachés sous un régime dur | l'emprise | une règle : *quoi* est tu, et par qui |
| Le placard, la supplique | le deuxième degré de l'échelle du §2.9 | la voix n'existe pas comme objet |
| L'écart entre le dit et le pensé | la cascade du §6.8 | sa lecture dans ce que les gens disent |
| Les langues | la langue de commerce d'une région, le réglage `langues` (§1.10) ; qui lit (§8.3) | une nouvelle passe aujourd'hui toutes les langues |
| Les faits qui pèsent | ce qui se passe en jeu revient dans la simulation (V4-220) | le bruit lancé par quelqu'un |

**La règle qui ne change pas** (V4-45) : le moteur garde **le fait vrai**, au journal. Toute version est une **vue calculée** à partir de lui, jamais un second fait.

### 9.2 Sept voix

Une **voix** est une façon qu'a une ville de dire les choses. La liste est fermée ; chaque voix existe ou non dans une ville (déduit), a quelqu'un qui la **tient** (un groupe du §2.2) et un public.

| Voix | Elle existe quand | Qui la tient | Qui l'entend | À quelle vitesse |
|---|---|---|---|---|
| `crier` le crieur du pouvoir | la ville a un maître (toujours, sauf forme `bands`) | qui règne | tout le monde, dans la langue du pouvoir | la nouvelle officielle ; le jour même entre deux capitales qui ont un mage (§8.7) |
| `sermon` le prêche | un temple, une foi admise | le clergé de cette foi | ses fidèles | de temple en temple de la même foi |
| `market` le marché et la taverne | toujours | personne : c'est la voix de qui travaille et de qui passe | tout le monde | le délai des routes (l'existant) |
| `pedlars` les colporteurs, les bardes, les conteurs | un lien de route ouvert | les gens de la route ; un barde payé parle pour qui le paie | qui les comprend (la langue de commerce) | le délai des routes ; ils portent le plus loin |
| `letters` les lettres et les livres | `lettres` au moins `few` (§8.3) | qui lit et écrit : le clergé, les charges, les marchands | qui lit | le délai des routes ; fidèle, parce qu'écrit |
| `placards` les murs | `lettres` au moins `trades` | qui veut, de nuit : c'est la voix d'un groupe sans voix | qui lit ; les autres se le font lire | dans la ville seulement |
| `stage` le théâtre, la fête | une ville de 3 000 âmes, ou une fête au calendrier (§1.9) | qui paie la troupe : le pouvoir, une guilde, une maison | tout le monde, lettré ou non | lent ; ce qu'il dit dure |

**La langue est une barrière.** En réglage `langues` « par peuple », une voix n'atteint que qui la comprend : le crieur parle la langue du pouvoir, le prêche celle de la foi, le marché celle du peuple d'ici, les colporteurs la langue de commerce. Un quartier d'un autre peuple reçoit une nouvelle par le marché des siens, plus tard et autrement. Un interprète est une personne ; il a son intérêt.

### 9.3 Ce que le pouvoir fait de la parole

**Le régime de la parole** d'un État est trois axes fermés, déduits (rien n'est gardé) de son emprise (`reach`), de sa légitimité et de son régime (§2.4).

| Axe | Crans | D'où il vient |
|---|---|---|
| `censorship` taire | `none` · `topics` (des sujets interdits) · `licensed` (rien ne se dit ni ne s'écrit sans permis) | `licensed` si l'emprise est à son plus haut ; `topics` si l'emprise est moyenne **ou** la légitimité basse ; sinon `none`. Une charte de franchises (trace `charter`) ramène d'un cran |
| `proclamation` faire dire | `none` · `announcements` (le crieur dit la loi et les faits du pouvoir) · `official_story` (fêtes, statues, récit officiel) | `official_story` si la source de la légitimité est une personne, la foi ou la force, et que le poste `splendour` est financé (§7.3) ; `announcements` dès qu'il y a un crieur ; sinon `none` |
| `watch` surveiller | `none` · `informers` (des délateurs) · `opened_letters` (les lettres sont ouvertes, les étrangers suivis) | `opened_letters` si l'emprise est haute et le poste `guard` financé ; `informers` si un tribunal de la foi ou une trace `strong_rule` ; sinon `none` |

**Les sujets interdits** sont une liste fermée de six, et un État en `topics` tait ceux qui le blessent là où sa légitimité est fragile (la ligne « ce qui blesse la légitimité » du §2.4) : la personne qui règne ; la succession ; une défaite ; une disette ; la foi ; un peuple ou un culte proscrit (§6).

**Le délit.** Dire ce qui est interdit est un délit de plus, `sedition`, ajouté **à la fin** de `DELITS`, avec sa peine dans la loi de la ville comme les autres (V4-47). Parler contre la foi reste `sacrilege`, existant. C'est la seule loi que cette section ajoute.

### 9.4 Quelle version arrive, et par quelle voix

Un fait du journal a un **intérêt** : qui il sert et qui il blesse, lu sur ses acteurs (un État vainqueur ou vaincu, une foi, un peuple, une maison). C'est une table par genre d'événement, sans tirage.

Chaque voix donne au fait un **biais**, parmi cinq, fermés :

| Biais | Ce que la voix en fait |
|---|---|
| `plain` | elle le dit comme il lui est arrivé |
| `official` | à l'avantage du pouvoir : la victoire est grossie, la défaite devient un repli, la disette une année difficile |
| `pious` | lu par la foi : un châtiment, un signe, un miracle |
| `hostile` | contre le pouvoir : la défaite est une trahison, la disette un accaparement |
| `silent` | elle n'en dit rien |

| Voix | Son biais |
|---|---|
| `crier` | `official` ; `silent` sur un sujet interdit |
| `sermon` | `pious` ; `hostile` quand cette foi a un grief contre le pouvoir (§2.9) |
| `market` | `plain`, tant qu'on ose : sous `watch`, le marché dit `official` à un inconnu et `plain` à qui il fait confiance (§6.7) |
| `pedlars` | `plain` ; le biais de qui paie, pour un barde payé |
| `letters` | `plain`, et sans la déformation de la distance ; `silent` sous `opened_letters` pour un sujet interdit |
| `placards` | `hostile` : on ne placarde pas pour approuver |
| `stage` | celui de qui paie la troupe |

**La version qui arrive** au personnage est donc le produit de deux choses qui existent ou s'ajoutent : la **déformation de la distance** (`versionDeLaNouvelle`, inchangée) et le **biais de la voix** qui la lui dit. `versionPar(fait, ville, voix)` est une fonction pure ; la phrase se compose comme aujourd'hui (`phraseDeLaNouvelle`), avec une tournure par biais. La correction qui suit une nouvelle déformée existe ; elle arrive par une voix `plain`, ou n'arrive pas là où tout est `official` ou `silent`.

**La règle écrite pour un test.** Pour un même identifiant de fait : le crieur d'une capitale vaincue et les colporteurs d'un port neutre rendent **deux phrases différentes** ; l'événement du journal, lui, est **le même octet pour octet** avant et après ; et aucune version n'est écrite nulle part.

**Ce qui est tu arrive quand même**, plus tard : un sujet interdit ne passe ni par le crieur ni par les lettres, il arrive par le marché et les colporteurs, au **double** du délai des routes (choix maison). Une ville isolée sous censure peut ignorer une défaite pendant une saison.

**Précisions du code (V4-346, choix maison).** Une légitimité est basse sous −20 (sur −100 à 100). La loi ne craint aucun des six sujets : une charte violée n'est pas une nouvelle. Le proscrit se tait là où la trace `persecution` est posée. La sédition vaut une amende sous des sujets interdits, la geôle sous permis (le bannissement sans geôle), un cran de plus sous un tribunal de la foi ou un pouvoir sans partage. Le théâtre d'une fête et le barde payé prennent le biais de qui paie ; sans payeur, la troupe dit la version officielle et le colporteur dit vrai.

### 9.5 Le dit et le pensé

L'écart entre ce qui se dit et ce qui se pense n'est pas une grandeur de plus : c'est la **cascade** du §6.8, vue d'en bas. Sous `watch`, la voix `market` rend la version officielle à qui n'a pas la confiance des gens ; le grief, lui, monte sans se montrer. Trois conséquences, sans règle nouvelle :
- un personnage étranger entend une ville contente, et se trompe ; un personnage de confiance entend autre chose ;
- le pouvoir lui-même ne sait pas ce qu'on pense : sous `licensed`, la légitimité qu'il **croit** avoir est celle que disent ses voix, et il réagit trop tard (la vitesse de réponse du §2.4 s'allonge d'un an) ;
- le jour où la surveillance tombe, le marché dit `plain` d'un coup : c'est ce que le §6.8 appelle la cascade (Kuran et Scott, relus au §6.13).

### 9.6 La rumeur sur le personnage, sous un pouvoir

La réputation ne change pas (`src/core/reputation/`). Ce qui s'ajoute : **par quelle voix** un haut fait voyage.
- **Un pouvoir que le personnage sert** (une charge, un service rendu) : le crieur annonce le fait, avec le biais `official`. La rumeur va à la vitesse du pouvoir et arrive grossie ; le surnom donné vient d'en haut.
- **Un pouvoir qui le craint** : son nom devient un sujet interdit. Le crieur se tait ou le dit coupable ; la rumeur ne passe plus que par le marché et les colporteurs, plus lente, et `hostile` au pouvoir, donc souvent favorable au personnage. Un placard peut porter son signalement : c'est le pouvoir qui use des murs.
- **Un personnage sans lien avec le pouvoir** : comme aujourd'hui, par le marché.

**Précisions du code (V4-347, choix maison).** Une affaire en cours dans cet État (la garde l'attend, le cherche, l'a banni) le fait craindre ; sinon, un service rendu notable dans une de ses villes le fait crier. Craint, son nom met le double du délai ; crié, la moitié, et le fait gagne un cran de gravité.

La version vraie d'une nouvelle dite officiellement se confie dans une conversation, à la couche « réservée ». La barrière de la langue (§9.2) vaut au réglage `langues` *par peuple* (V4-375, `src/core/rules/langues.ts`).

### 9.7 Ce que le personnage peut faire

Tout passe par des **faits qui pèsent** (V4-220), jamais par un texte de l'IA ; tout vaut pour un PNJ et pour un groupe, par les mêmes fonctions.

| Geste | Par quelle voix | Ce qu'il faut | Ce que le moteur en fait |
|---|---|---|---|
| faire courir un bruit | `market` | un jet (Tromperie ou Persuasion, DD posé par le moteur d'après ce que les gens croient déjà) | un **bruit** : un fait qui pèse, avec son auteur, son sujet, et s'il est vrai, gardé par le moteur. Il voyage comme une nouvelle, avec le biais `plain` |
| payer un crieur, un barde, une troupe | `crier` (si le pouvoir y consent), `pedlars`, `stage` | le prix d'une table, en jours de train de vie ; qui tient la voix refuse ce qui le blesse | le fait voyage avec le biais de la voix |
| placarder | `placards` | savoir écrire la langue d'ici, ou payer un scribe ; une nuit | atteint qui lit ; la chance d'être pris est celle du §6.9, la peine celle de `sedition` si le sujet est interdit |
| prêcher, faire prêcher | `sermon` | en être, ou convaincre un prêtre | le biais `pious` |
| démentir | la voix par laquelle le bruit est venu | une preuve (un fait que le moteur tient pour vrai) ou un jet | une correction, par le mécanisme qui existe (`phraseDeLaCorrection`) |
| faire taire | la personne, pas la voix | payer, menacer, enlever, tuer : des gestes du jeu, avec leurs suites | la voix perd sa bouche pour un temps ; un bruit qu'on a voulu étouffer et qui se sait pèse double (choix maison) |
| écrire | `letters` | lire et écrire ; un porteur | fidèle ; ouverte sous `opened_letters` |

**Ce qu'il risque à dire une chose** : `risqueDeDire(ville, sujet, voix)`. Nul si le sujet n'est pas interdit. Sinon, la chance d'être dénoncé est le cran de `watch` fois la part de ceux qui écoutaient et ne lui font pas confiance ; la peine est celle de `sedition` dans la loi d'ici. L'écran le dit **avant** que le personnage parle en public d'un sujet interdit qu'il sait interdit ; s'il ne le sait pas, il l'apprend à ses dépens.

**Les groupes font de même.** Un groupe lésé au deuxième degré du §2.9 placarde ; une foi qui a un grief prêche contre ; un pouvoir en `official_story` paie des fêtes. Ce sont les mêmes gestes, déclenchés par la contestation.

### 9.8 Deux faits, de bout en bout

**Une défaite, en deux versions.** Le Brannois (§7.9) perd une bataille au col. Au journal : une défaite, mille morts. Régime de la parole du Brannois : légitimité basse après la mutinerie, donc `topics`, `announcements`, `informers` ; la défaite est un sujet interdit. À la capitale, le crieur n'en dit rien pendant six jours, puis annonce « un repli en bon ordre ». Au marché, on dit la même chose devant un inconnu. À Marenque, port neutre à huit jours, les colporteurs arrivent avec la nouvelle `exageree` par la distance : « l'armée du Brannois est détruite ». Un personnage qui passe de l'une à l'autre entend deux histoires, et l'aubergiste de la capitale, s'il lui fait confiance, lui dit la troisième : son fils n'est pas rentré. Le fait au journal n'a pas bougé.

**Un bruit lancé.** À Brumeval, le personnage veut ruiner un maître de guilde : il fait courir au marché que son acier casse. Le moteur pose le DD (la guilde est estimée : il est haut), le jet réussit : un bruit naît, faux, d'auteur connu du moteur seul. Il passe aux colporteurs et atteint Marenque en huit jours. Le maître fait démentir par un barde payé et cherche d'où cela vient : s'il remonte au personnage (une enquête de PNJ, avec ses jets), c'est une rancune, et là où la loi le punit, une `fraud`.

### 9.9 Ce qu'on prend aux jeux, le réglage, le poids, le code, les sources

**Aux jeux** (de mémoire) : à Dwarf Fortress, la rumeur qui passe de bouche en bouche et se sait par qui ; à Crusader Kings 3, le secret qui devient scandale quand il sort ; à Papers Please et Orwell, la surveillance vue par qui la subit, et la peur de dire. On laisse la « propagande » comme bonus de stabilité : ici elle ne change que ce que les gens entendent.

- **Le MJ garde la main** : une nouvelle écrite par lui passe telle quelle ; un champ optionnel du bloc de l'État fixe un axe de la parole.
- **Un réglage de monde, `parole`** : `simple` (défaut : les nouvelles d'aujourd'hui, sans voix ni biais) ou `vivante`.
- **Le poids** : rien dans l'instantané ; les voix, le régime de la parole et les versions se calculent à la demande, pour la ville où est le personnage. Les bruits lancés sont des faits qui pèsent (V4-220), dans leur plafond. Les douze nouvelles sues du personnage (`NOUVELLES_SUES_MAX`) gagnent un champ : la voix par laquelle il l'a sue, un octet.
- **Aucune couche nouvelle** : rien ne tourne dans l'histoire ; tout est du présent.
- **Le code** : V4-346 (les voix, le régime de la parole, les versions), V4-347 (la parole au présent : ce qui arrive au personnage, le risque de dire), V4-348 (lancer un bruit, payer une voix, démentir).

**Les sources.** Kuran et Scott : relus le 30 décembre par leurs résumés (§6.13). Darnton sur la circulation des nouvelles avant les journaux, Eisenstein et ses critiques sur l'imprimé : de mémoire, non relus ; ils inspirent la liste des voix sans fonder un chiffre. **Choix maison** : les sept voix, les cinq biais, les tables des trois axes, le doublement du délai d'une nouvelle tue, les prix.

---

## 10. Le logement et le prix des services (V4-288)

Les denrées ont un prix qui suit la ville ; les services, non : une nuitée, un repas servi, une journée de gages et un train de vie sortent de la table des règles, la même partout. Aucun loyer n'existe. Cette section dit comment ces prix **sortent de la ville**, sans rien stocker, et ce qui arrive à qui ne paie plus son toit. Décision : ADR 0208.

### 10.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Le prix des denrées | par ville et par famille, de 0,5 à 3 fois le prix des règles, d'après l'abondance (`economie/prix.ts`), les édits, le marché noir | rien |
| Les services | la table des règles (`data/srd/services-2024.json`, `rules/servicesSrd.ts`) : sept paliers de train de vie, les gages qualifiés ou non, les sorts payants ; seule la taille du lieu compte (`village`, `bourgade`, `ville`) | le même prix dans une ville riche et une ville ruinée |
| Le train de vie | le dû s'accumule par jour et se règle à la septième nuit ; une bourse trop courte fait vivre au palier qu'elle paie (`rules/trainDeVie.ts`) | rien : la mécanique reste |
| Les gages | engager quelqu'un pour porter, garder, guider, fabriquer (`rules/gages.ts`) | le gage ne dépend pas d'ici |
| La condition d'une personne | cinq aisances, un travail, une dette (`condition.ts`) | elle ne dit pas où la personne dort |
| Les quartiers | le plan d'une ville et ses genres de quartier (`ville/quartiers.ts` : `slum`, `craftsmen`, `merchant`, `patriciate`, `market`, `temple`, `administration`, `military`, `castle`, `gate`, `farm`…) | un quartier n'a pas de prix |
| Les récompenses | la récompense d'une quête se négocie (V3.2-116) | elle ne regarde pas la bourse de qui l'offre |
| Qui possède, le prix du travail | §5.3, §5.10 | les murs |

### 10.2 Un seul facteur pour les services

`facteurDesServices(ville, service, quartier, jour)` multiplie le prix des règles. Il se calcule à la lecture et ne se garde pas (ADR 0186). Il est **borné de 0,6 à 2** : plus serré que les denrées (0,5 à 3), parce qu'un service est surtout du travail et un toit, et que les prix de D&D doivent tenir.

C'est le produit de cinq termes, chacun borné, chacun lu sur ce qui existe :

| Terme | D'où il vient | Bornes |
|---|---|---|
| la richesse | la richesse de la ville rapportée à la moyenne du monde | 0,8 à 1,3 |
| la taille | la taille du lieu, que les règles lisent déjà | village 0,9 · bourgade 1 · ville 1,1 |
| les vivres | la moyenne des facteurs de prix des familles de vivres d'ici, **amortie** (racine carrée) : une disette monte le repas, pas d'autant | 0,7 à 1,7 |
| l'affluence | une foire, un pèlerinage, une armée de passage (les passages de V4-215), une fête (§1.9) : les lits manquent | 1 à 1,3 |
| le quartier | la table ci-dessous | 0,7 à 1,5 |

Chaque service lit les termes qui le concernent :

| Service | Richesse | Taille | Vivres | Affluence | Quartier |
|---|---|---|---|---|---|
| la nuitée | oui | oui | non | oui | oui |
| le repas servi | oui | non | oui | oui | oui |
| le train de vie | oui | oui | oui | non | oui, par le toit (§10.4) |
| le bain, l'étuve | oui | oui | non | non | oui |
| l'écurie | oui | non | oui (le fourrage : `grain`) | oui | non |
| le passage (bac, barque, porte de nuit) | oui | non | non | oui | non |
| un sort payant | **non** : les prix de V4-97 restent ceux des règles ; ce qui change est qui en lance ici (§8.7) | | | | |

| Quartier (`WardKind`) | Facteur | Palier de vie qu'on y mène |
|---|---|---|
| `slum`, `gate`, `farm` | 0,7 | misérable ou pauvre |
| `craftsmen`, `military` | 0,9 | pauvre ou modeste |
| `market`, `temple` | 1 | modeste |
| `merchant`, `administration` | 1,2 | confortable |
| `patriciate`, `castle` | 1,5 | riche et au-delà |

**Une crise en cours** ne demande pas de terme de plus : un siège ou une disette passent par les vivres, une épidémie par l'affluence qui tombe à 1 et par des auberges fermées (la quarantaine existe).

**Les objets ne sont pas concernés.** Une épée suit la règle des denrées qui existe, pas ce facteur.

### 10.3 Les gages : un seul chiffre pour trois usages

`gageDuJour(ville, qualifié ou non)` est **le** prix d'une journée de travail ici : le gage des règles, fois le terme de richesse (0,8 à 1,3), fois le facteur du prix du travail du §5.10 (les bras qui manquent ou abondent, qui fixe le prix : ±30 %). Borné, au total, de 0,6 à 1,6.

Ce même chiffre sert à trois endroits, et à eux seuls :
- **la personne que le personnage engage** (`rules/gages.ts`) ;
- **le personnage qui travaille** à la journée (V4-97, §5.11) ;
- **la condition d'un PNJ** : ce que gagne quelqu'un qui vit de ses bras ici.

**Le rapport de vie.** `rapportDeVie(ville)` est le gage non qualifié d'ici divisé par le coût, ici, d'une journée au palier « pauvre ». Dans la table des règles il vaut 1 : une journée de manœuvre paie tout juste une journée de vie pauvre. C'est la mesure qu'emploie Allen (le rapport entre ce qu'on gagne et ce que coûte de vivre ; relu par ses résumés, §10.8), ramenée à une personne et à un jour. En ville :
- au-dessus de 1,3, qui travaille vit modestement et met de côté ;
- entre 0,8 et 1,3, on tient ;
- sous 0,8, une journée de travail ne paie plus une journée de vie : l'aisance de qui vit de ses bras descend d'un cran dans `condition.ts`, et les portes du secours (§5.5) s'emplissent.

C'est par ce rapport, et par lui seul, qu'une disette ou une chute des gages atteint les gens : aucun autre effet sur la condition n'est ajouté. Les seuils sont un choix maison.

*Fait (V4-349) :* `economie/services.ts` ; la ville garde au présent (`history_present.services`) sa richesse, ses vivres et le prix du travail, rapportés à l'ordinaire du monde ; tout prix s'en déduit à la lecture. Le prix du travail se rapporte à celui de la ville du milieu : *mesuré* sur Anteau, neuf villes sur dix d'un vieux monde sont pleines, et sans cela presque toutes auraient payé moins que la table. L'aisance d'une personne qui vit de ses bras suit ce rapport **à la place** de la richesse de la ville et de la disette, pour qu'aucune ne compte deux fois ; au-dessus de 1,3 elle monte d'un cran, jusqu'à « juste assez ». L'embauche et la condition lisent le gage d'ici ; le travail du personnage le lira avec V4-334, les cartes de prix et le train de vie avec V4-351.

### 10.4 Le logement

**À qui sont les murs** : un axe fermé par ville, `landlord`, déduit comme les axes du §5.

| `landlord` | Quand (la première ligne vraie) |
|---|---|
| `kin` | la résidence est `longhouse` (§4.3), ou la forme est `bands` ou `lineages` : on loge chez les siens, il n'y a pas de loyer |
| `commons` | la terre est en `commons` (§5.3) : la commune attribue les maisons |
| `crown` | l'emprise est à son plus haut, ou la ville est une place forte : on loge où l'on vous met |
| `temple` | la forme est `temple` |
| `houses` | la part des possédants (§5.4) passe un tiers, ou la ville passe cinq mille âmes : des maisons louent |
| `self` | sinon : chacun a la sienne |

**Sept façons d'avoir un toit**, liste fermée, de la plus sûre à la moins sûre :

| Toit | Ce que c'est | Ce que cela coûte |
|---|---|---|
| `own` | sa maison | rien par jour ; l'impôt d'ici (§7.8) |
| `kin` | chez les siens, selon la résidence du §4 | des obligations envers la maison |
| `hall` | la maison de la guilde, du temple, de l'ordre, la caserne | en être ; un service |
| `rent` | un loyer | le tiers du train de vie des règles au palier du quartier, fois les termes de richesse, de taille et de quartier (pas les vivres : un loyer ne suit pas le prix du pain) |
| `lodger` | une chambre chez l'habitant | le quart ; pas de porte à soi |
| `inn` | l'auberge, à la nuit | la nuitée |
| `street` | dehors | rien ; le froid, le vol, et ce que la ville en pense |

**Le loyer ne double pas le train de vie.** Le train de vie des règles couvre déjà le gîte : qui paie un loyer voit sa journée de train de vie diminuée d'autant, exactement comme une nuit payée à l'auberge l'est aujourd'hui (`logementPaye`). Le tiers et le quart sont un choix maison.

**Dormir dehors** n'est pas un délit de plus : c'est une pratique qui se juge (mendier et vagabonder, §1.3), punie seulement là où la coutume la met au cran « punie » (§1.4), et chassée la nuit là où la trace « portes closes » existe.

**Qui ne paie plus.** L'ordre est fixe, pour le personnage comme pour un PNJ, et chaque marche est un fait que le fil de vie (V4-273) lit :
1. un mois d'arriérés : le propriétaire réclame ; une dette de créancier `person` (§5.8) ;
2. deux mois : l'expulsion, par qui juge (§2.5) ; là où personne ne juge, par la force ;
3. le toit descend d'une marche : de `rent` à `lodger`, puis à `hall` si une porte du secours s'ouvre pour cette personne (§5.5), sinon à `street` ;
4. à la rue, la pression de `condition.ts` monte de quinze, comme pour qui est sans travail, et les pentes font le reste.

`toitDe(personne)` se **déduit** pour un PNJ (son aisance, sa parenté, son métier, le `landlord` de la ville) ; seul le toit **du personnage** est gardé, avec sa partie (où il loge, ce qu'il doit).

**Acheter.** Une maison vaut **quinze ans de son loyer** (choix maison), au facteur du quartier. Il faut le droit de posséder ici (§2.6), et un vendeur : on n'achète rien là où `landlord` vaut `kin`, `commons`, `crown` ou `temple`. Tenir un bien, le louer à son tour, l'entretenir : V4-292.

*Fait (V4-350) :* `economie/logement.ts` ; le toit d'un PNJ se lit dans sa condition, celui du personnage se garde dans la scène (`logis`). Une place forte est une citadelle dans un bourg de moins de mille âmes (choix maison). La ville ne garde qu'une chose, et seulement quand la page ne sait pas la déduire : la terre à la commune, ou un trône au plus haut de son emprise (`history_present.services.walls`). *Mesuré* sur Anteau : un journalier sur douze dort dehors. Choisir son toit, en acheter un et rendre son arriéré viennent avec V4-351.

### 10.5 Les récompenses

La négociation existante (V3.2-116) garde la main. Ce qui s'ajoute est un **plafond**, lu sur qui paie : `bourseDuCommanditaire`.

| Qui offre | Ce qu'il peut mettre au plus |
|---|---|
| une personne | un mois de son propre train de vie, d'après son aisance (`condition.ts`) ; une personne « dans la gêne » offre un service, un objet, un toit, pas des pièces |
| une maison | une saison du train de vie de la maison |
| une guilde, un temple, un ordre | une saison, fois sa force (l'institution) |
| une ville, un État | une part de son trésor : rien quand il est sous zéro (§7.3), et alors une charge, un droit, une exemption |

Une récompense au-delà du plafond n'est pas refusée par le moteur : elle est **promise et non payée**, ce qui est un fait de jeu (une dette du commanditaire envers le personnage, §5.8). L'expérience gagnée ne change pas.

### 10.6 Ce que le personnage voit et peut faire

Tout vaut pour un PNJ.

- **Ce qu'il voit.** Les prix affichés d'un lieu sont déjà multipliés ; la phrase de la ville dit pourquoi quand le facteur s'écarte (« tout est cher ici depuis la foire », « on loge pour rien, la moitié des maisons sont vides »). Le prix écrit à la main par le MJ sur une carte de prix **l'emporte toujours**, sans facteur.
- **Se loger** : les sept toits, avec leur prix annoncé avant. Louer au mois dans un quartier ; prendre une chambre chez l'habitant (il faut que quelqu'un l'estime assez, ou payer d'avance) ; la maison de sa guilde ou de son temple s'il en est ; dormir dehors et en porter les suites.
- **Choisir son quartier** change son train de vie, et le regard des PNJ comme le palier vécu le fait déjà.
- **Travailler** au gage d'ici (§5.11) ; **engager** au même gage.
- **Ne plus payer** : l'ordre du §10.4, annoncé à la première marche.
- **Acheter une maison**, là où cela se vend.
- **Négocier une récompense** : le commanditaire ne peut pas promettre plus que sa bourse sans s'endetter, et le moteur le sait.

Les canaux (§31.5 de l'histoire) : décision du moteur (tous les prix, le plafond, l'expulsion), écran (les cartes de prix, le logis), fait pour la plume (la phrase de la ville).

*Fait (V4-351) :* `economie/carteDesServices.ts`, `seLoger.ts`, `recompense.ts` ; l'écran est la carte « Te loger ». Un loyer se dit en compte rond. Une dette de récompense prend le chemin des dettes de la parenté (cause `reward`) : elle se rend d'un tiers du train de vie de qui doit, par mois. Le trésor d'une ville ne borne pas encore ses annonces.

### 10.7 Deux villes, les mêmes services

Les prix des règles, pour l'exemple : une nuitée modeste 5 pa, un repas modeste 3 pa, une journée de manœuvre 2 pa, une journée de vie pauvre 2 pa.

| | **Brumeval**, riche, une foire en cours, quartier marchand | **Port-Cendre après l'ensablement**, ruinée, à moitié vide, quartier des portes, vivres rares |
|---|---|---|
| Facteur de la nuitée | 1,3 × 1,1 × 1,3 × 1,2 = 2,2, **borné à 2** : 1 po | 0,8 × 1 × 1 × 0,7 = **0,6** (borne) : 3 pa |
| Le repas | 1,3 × 1 (vivres ordinaires) × 1,3 × 1,2 = 2 : 6 pa | 0,8 × 1,4 (vivres rares, amortis) × 1 × 0,7 = 0,8 : 2 pa 4 pc |
| La journée de manœuvre | 2 pa × 1,3 × 1,1 (la guilde tient les prix) = 2 pa 9 pc | 2 pa × 0,8 × 0,8 (les bras abondent) = 1 pa 3 pc |
| Une journée de vie pauvre (richesse, taille, vivres) | 2 pa × 1,3 × 1,1 × 1 = 2 pa 9 pc | 2 pa × 0,8 × 1 × 1,4 = 2 pa 2 pc |
| Le rapport de vie | 1 : on tient | 0,6 : une journée de travail ne paie plus une journée de vie |
| Le loyer d'un mois, quartier du marché | le tiers de trente journées modestes, × 1,3 × 1,1 : environ 14 po | × 0,8 : 8 po, et des maisons vides |

À Brumeval le personnage paie cher et gagne bien. À Port-Cendre il loge pour presque rien et ne trouve pas à vivre de ses bras ; les gens qu'il y croise sont un cran plus bas dans l'aisance, et la maison de secours est pleine.

### 10.8 Ce qu'on prend aux jeux, le réglage, le poids, le code, les sources

**Aux jeux** (de mémoire) : à Kingdom Come Deliverance, le lit qu'on loue et la réputation qui change les prix ; à Mount and Blade, les prix qui suivent la prospérité d'une ville ; à Songs of Syx, le logement comme besoin de chacun. On laisse les prix qui flottent au jour le jour : ici un prix ne bouge que si la ville a changé.

- **Le MJ garde la main** : tout prix écrit par lui l'emporte ; un champ optionnel du bloc `settlement` fixe le facteur des services ou le `landlord`.
- **Un réglage de monde, `services`** : `simple` (défaut : la table des règles, comme aujourd'hui) ou `vivants`.
- **Le poids** : rien dans l'instantané, rien dans l'histoire ; tout se calcule à la lecture, pour la ville où l'on est. Avec la partie : où loge le personnage et ce qu'il doit, quelques octets.
- **Aucune couche nouvelle.**
- **Le code** : V4-349 (le facteur des services, le gage du jour, le rapport de vie), V4-350 (le logement : à qui sont les murs, les toits, qui ne paie plus), V4-351 (les prix, le logis et les récompenses en jeu).

**Les sources.** Relu ce jour (30 décembre 2026) par ses résumés en ligne : Allen 2001, « The Great Divergence in European Wages and Prices » (le *welfare ratio* : ce qu'on gagne en un an, à 250 jours de travail, divisé par le coût d'un panier de subsistance pour une famille ; ses paniers sont discutés). On en prend l'idée d'un rapport, pas ses chiffres. De mémoire, non relus : Braudel, les séries de Beveridge, les jeux. **Choix maison** : les bornes, les cinq termes, les facteurs de quartier, le tiers et le quart du loyer, les quinze ans d'une maison, les plafonds de récompense.

---

## 11. La guilde d'aventure (V4-290)

Une maison où l'on affiche ce que ni le prince ni la garde ne traitent, où l'on prend rang, où l'on forme une compagnie. Elle n'est pas posée sur le monde : elle **naît** d'un besoin que l'histoire montre, elle a des intérêts, des rivales, et elle peut tomber. Un réglage de monde borne ce que l'histoire a le droit d'en faire.

### 11.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| Les quêtes | proposées, acceptées, suivies, échouées par le moteur (`rules/soloQuests.ts`) ; trois enjeux (`modeste`, `serieux`, `grand`) ; sept vérifications d'étape (`have_item`, `npc_dead`, `reach_location`, `talked_to`, `item_given`, `threat_destroyed`, `intrigue_foiled`) ; une échéance ; l'affiche à somme annoncée (`notice_quest`) ; la récompense négociée et le budget de qui donne (`rules/questReward.ts`) | un rang de quête ; un tableau comme lieu ; une quête qu'une autre compagnie peut prendre |
| Le renom | hauts faits à quatre gravités (`mineur` à `legendaire`), rumeurs, surnom, humeur de la ville (`src/core/reputation/`) | un renom auprès d'un corps |
| Les compagnons | un compagnon bâti comme un personnage joue son tour (V4-177) ; la relève (ADR 0130) ; les personnes à gages (V4-97) | une compagnie : qui mène, qui partage quoi, qui part |
| Les gens d'armes | les bandes de genre `mercenaires` (`worldgen/bandes.ts`), nées d'un licenciement | des compagnies qui prennent des contrats de chasse et non de guerre |
| Ce qui menace | cinq genres de menace, quatre étapes, cinq réponses de la ville dont **la prime** (`bounty`), le danger par étape (0,5 · 2 · 4 · 6) (`src/core/threats/`) ; bandes ; lieux d'aventure (V4-43) | qui répond à la prime |
| Les institutions | dix institutions par ville et leur page de faction (`worldgen/societe.ts`) ; les corps de plusieurs villes (§3.5) | une maison d'aventure |

Tout ce qui suit **reprend** ces pièces. La guilde ajoute une institution au catalogue, un genre de corps, un rang déduit et un lieu.

### 11.2 D'où elle vient

**La maison d'aventure** est une onzième institution de ville, `adventurers_hall`, ajoutée à la fin du catalogue (l'ordre gardé ne change pas). Elle naît d'un fait que le moteur tient déjà : une ville qui a répondu **deux fois en vingt ans** à une menace par la prime (`bounty`), ou qui a une bande ou un lieu d'aventure à moins de deux jours depuis dix ans, garde son panneau. La cause s'écrit au journal (« après la seconde prime sur les morts du gué, le conseil a laissé le panneau »). Sa force, de 0 à 1 comme toute institution, monte d'un pas à chaque prime payée et s'use de 0,05 par décennie sans menace : une région pacifiée perd sa maison en deux générations.

*Fait (V4-352, lot 1) :* l'histoire simulée ne connaît pas la prime ; une bande chassée des routes de la ville en tient lieu, et seule la ville d'origine d'une bande de dix ans garde son panneau. Les lieux d'aventure n'y comptent pas : ils se déduisent après l'histoire.

**La guilde** est un corps au sens du §3.5, de genre `adventurers_guild`, ajouté à la fin de la liste des corps. La règle du §3.5 s'applique telle quelle : la même institution forte (0,5 ou plus) dans trois villes de deux États, reliées, depuis vingt ans, se donne un siège. Avant cela, chaque maison est seule, et son rang ne vaut que chez elle.

*Fait (V4-352, lot 2) :* des maisons à trois étapes de route les unes des autres. Une guilde demande, en plus du réglage, des alliances vivantes (V4-279) ; sans elles, chaque maison reste seule.

**Sa place dans chaque État** se déduit, première ligne vraie :

| Statut | Quand | Ce que cela change |
|---|---|---|
| `banned` interdite | l'emprise mobilise tout le monde (`reach`), ou les pouvoirs sont en une main et la levée est `paid` ou `caste` (§7.5) : nul ne porte les armes hors du trône ; ou la guilde a pris part à une contestation perdue | la maison ferme ; ce qu'il en reste suit la règle de l'envers (§6.3), genre `dissent` : un panneau sous le manteau, à un degré de l'ombre |
| `state_run` tenue par l'État | `powers` en une main et `reach` surveille ; ou le trésor paie les primes depuis dix ans | l'État nomme qui la tient, lit le registre, peut appeler les rangs à la guerre (§11.9) |
| `chartered` à charte | une société `merchant` ou `scribal`, ou une loi écrite forte (`law` haute) | une charte : la guilde verse le dixième de ses parts au trésor (un revenu de plus, §7.2) et ses membres ont des droits (§11.5) |
| `tolerated` tolérée | tout le reste | aucun droit, aucune taxe ; la garde regarde ailleurs |

Elle est un **groupe** (§2.2) : une loi peut la léser (un plafond des gages, le désarmement), elle peut contester, réclamer sa charte, être chassée. Ses rivales sont les compagnies de mercenaires (elles prennent les mêmes bras), la garde (une prime est un aveu) et l'ordre militaire (il tient déjà les routes : là où un ordre militaire est fort, la maison naît deux fois moins vite, choix maison).

*Fait (V4-352, lot 2) :* le statut se lit sur la capitale. La levée payée se reconnaît à l'armée de métier, la caste à la forme de la société ou à un rang et une guerre tenus haut. « Le trésor paie les primes depuis dix ans » n'est pas simulé : l'histoire n'a pas de prime. Une contestation brisée ferme le pays à la guilde pendant trente ans (choix maison). La charte rapporte au trône un vingtième d'année de recette tous les cinq ans.

**Elle peut tomber** : sa charte retirée ; une faillite (trois primes dues et non payées par ses commanditaires, §10.5) ; un scandale (une compagnie de haut rang convaincue d'un crime, connu dans trois villes) ; la paix, par usure.

*Fait (V4-352, lot 2) :* la charte retirée, la faillite et la paix. Une prime est due quand une bande est défaite chez un trésor vide ; une prime payée en efface une. Une guilde qui a de l'ouvrage dans une ville sur quatre tient ouvertes ses maisons tranquilles. Le scandale attend les compagnies (V4-354).

### 11.3 Le réglage du monde

Un réglage, `guilde`, cinq crans. Il **borne** ce que l'histoire peut faire naître ; il ne crée rien d'un coup.

| Cran | Ce que l'histoire peut faire | Ce que l'on voit en jeu |
|---|---|---|
| `none` aucune (défaut : le monde d'aujourd'hui) | rien ; la prime reste une réponse de la ville, sans lendemain | des affiches isolées, comme aujourd'hui |
| `mercenary` mercenariat seul | la maison ne naît pas ; les primes sont prises par les bandes `mercenaires` et par qui passe | un panneau à la maison de ville ; on se loue à qui paie ; aucun rang |
| `small` à petite échelle | la maison naît, mais jamais le corps | quelques villes ont leur maison ; un rang n'y vaut que sur place |
| `regional` régionale | le corps naît ; il n'ouvre de maison que dans les États où il est à charte ou tenu | une guilde dans certains pays, inconnue ou interdite ailleurs |
| `everywhere` partout | le seuil de naissance tombe à une seule prime ; un corps né ouvre un comptoir, en dix ans, dans toute ville reliée d'au moins un bourg, sauf là où il est interdit | une plaque reconnue presque partout |

**En cours de partie.** Monter le cran ne réécrit pas le passé : au pas suivant, les villes qui remplissent déjà la condition (leurs primes passées sont au journal) voient naître leur maison, avec cette cause. Baisser le cran ne supprime aucun fait : les maisons cessent d'être lues, la salle redevient une taverne, la plaque un souvenir, et le journal garde tout. C'est réversible.

### 11.4 Les lieux

La taille suit la force de l'institution et la taille de la ville. Trois formes, fermées :

| Forme | Où | Ce qu'on y trouve |
|---|---|---|
| `board` le panneau | un village, ou une force sous 0,3 | des affiches clouées à la maison commune ou à l'auberge ; personne ne tient de registre ; on se fait payer par qui a affiché |
| `counter` le comptoir | un bourg, ou une force de 0,3 à 0,6 | une table chez un tenancier qui tient le registre, paie les primes, rachète les dépouilles courantes |
| `hall` la salle | une grande ville et une force au-dessus de 0,6 ; le siège en est toujours une | le comptoir, le tableau, la salle commune (un toit, §10.4), la salle d'armes, le change du butin, le soin (une porte du soin, §7.7), le coffre, la salle des examens, les archives |

Ce sont des lieux du plan de la ville, tirés à graine fixe comme les autres, dans le quartier que leur forme appelle. Le MJ peut écrire ou retirer la maison d'une ville (§11.12).

### 11.5 Les rangs

Sept rangs, en données : des clés `rank_1` à `rank_7`, des libellés par monde et par langue (§1.10). Trois jeux de libellés sont fournis : les lettres (E, D, C, B, A, S, SS, le défaut), les métaux (fer, cuivre, bronze, argent, or, mithral, adamantium), les noms (novice, juré, compagnon, vétéran, maître, héros, légende).

**Ce qu'un rang mesure** : des quêtes de guilde réussies et leur poids. Pas le niveau, pas la richesse, pas le renom de rue. Le rang est **déduit** des faits au journal de la partie (règle 16) : rien d'autre n'est gardé que ces faits et les épreuves passées.

**Le rang d'une quête** vient du danger du fait dont elle sort, lu comme le facteur de puissance le plus haut de ce qu'on y affronte, ou le DD le plus haut quand on n'y affronte personne :

| Rang | Danger de la quête | Palier de D&D pour une compagnie de quatre | Points | Seuil pour y monter | Épreuve |
|---|---|---|---|---|---|
| E | FP ½ au plus, ou aucune opposition | niveaux 1 et 2 | 1 | l'inscription | aucune |
| D | FP 1 à 2 | niveaux 3 et 4 | 2 | 10 | aucune |
| C | FP 3 à 5 | niveaux 5 à 8 | 4 | 30 | une quête de rang C menée sous les yeux d'une personne de la guilde, qui suit et ne se bat pas |
| B | FP 6 à 9 | niveaux 9 à 12 | 8 | 80 | aucune |
| A | FP 10 à 14 | niveaux 13 à 16 | 16 | 200 | une quête donnée par le siège, hors de sa ville |
| S | FP 15 à 19 | niveaux 17 à 20 | 32 | 500 | nommé par le siège après un haut fait `marquant` accompli pour la guilde et connu dans trois villes |
| SS | FP 20 et plus | niveau 20, à plusieurs | 64 | pas de seuil | nommé après un haut fait `legendaire` ; trois vivants au plus par guilde |

Les quatre paliers de jeu de D&D (1 à 4, 5 à 10, 11 à 16, 17 à 20) se retrouvent aux passages D vers C, B vers A et A vers S, qui sont les trois rangs à épreuve. Les étapes d'une menace donnent leur rang sans table de plus : les signes (danger 0,5) E, les premières victimes (2) D, les routes coupées (4) C, le lieu perdu (6) B.

**Les garde-fous.**
- Le comptoir ne donne pas une quête de plus d'un rang au-dessus de celui de la compagnie. Une quête d'un rang au-dessus est donnée avec l'avertissement dit.
- Le rang d'une compagnie est celui de son **deuxième** membre le plus haut : une seule personne de rang A ne fait pas passer trois novices devant un dragon. Une compagnie de moins de trois est annoncée « à court de bras » : l'avertissement baisse d'un rang, le comptoir ne refuse pas.
- Une quête de deux rangs ou plus sous le sien ne rapporte aucun point.
- **Échouer** retire la moitié des points de la quête ; **abandonner** avant l'échéance, en le disant au comptoir, en retire le quart et coûte la caution (un dixième de la prime, versée en prenant l'affiche). Deux échecs de suite à son rang : mise à l'épreuve, une quête du rang en dessous avant d'en reprendre une.
- On ne descend pas de rang par les points. On le perd d'un coup : plaque brisée pour un crime jugé, un abandon de compagnie en danger connu, une fausse plaque.

**La plaque** est une pièce d'identité : le nom, le rang, la maison d'inscription. Elle vaut appartenance au rang d'« hôte protégé » (§2.6) dans un État où la guilde est à charte ou tenue. Porter celle d'une autre personne, ou une fausse, est une tromperie que la loi juge déjà (`fraud`) ; aucun délit nouveau. Rapporter au comptoir la plaque d'une personne morte est un geste reconnu, payé, et un fait.

**Ce qu'un rang ouvre.** Les droits ne valent que là où le statut le permet.

| Rang | Partout où la guilde existe | En plus, à charte ou tenue par l'État |
|---|---|---|
| E | le tableau, la salle commune au prix du toit `hall` | rien |
| D | le rachat des dépouilles au prix de la ville, l'identification d'un objet à prix dit | le passage aux portes sans taxe d'entrée |
| C | un crédit au coffre : un mois de train de vie (une dette de créancier `guild`, §5.8) ; les archives sur un lieu d'aventure | le port des armes en ville là où la loi le réserve |
| B | le logement à la salle ; prendre une personne à former (V4-275) | être jugé par la guilde pour une faute de métier (§2.5) |
| A | examiner ; ouvrir un comptoir (V4-292) | une audience auprès de qui gouverne |
| S | plus de cotisation ; le renom précède dans tout le pays (§9) | être appelé par l'État, et pouvoir dire son prix |
| SS | une voix au conseil du siège | être une personne qui pèse (V4-267) |

**Pour un PNJ**, le rang se tire à graine fixe à la découverte, d'après son niveau, son âge et la maison : il n'est jamais gardé. La pyramide est dite une fois : sur cent inscrits d'une salle, environ 55 E, 25 D, 12 C, 5 B, 2 A, 1 S ou au-dessus (choix maison).

### 11.6 Le tableau : les quêtes viennent du monde

Le tableau d'une maison est une **vue calculée** : la liste des faits que le moteur tient, à portée de la maison (un jour de route pour un panneau, trois pour un comptoir, tout le pays pour une salle), qui ont un commanditaire capable de payer (§10.5). Rien n'est tiré d'un générateur à part, et le tableau n'est pas gardé : seuls le sont la prise d'une affiche et son issue, qui sont des faits.

Douze genres, fermés. Chacun dit le fait dont il sort et comment le moteur constate la réussite :

| Genre | Le fait du moteur | Qui paie | Constaté par |
|---|---|---|---|
| `bounty_band` une bande sur une route | une bande (V4-216) qui touche la ville | la ville, une guilde marchande | `band_broken` |
| `threat` un fléau, un repaire | une menace active (V4-240), au rang de son étape | la ville (réponse `bounty`), un temple | `threat_destroyed` |
| `escort` un convoi à mener | un approvisionnement négocié (§3.7), une route peu sûre (V4-289) | qui vend ou qui achète | `convoy_arrived` |
| `survey` un lieu à reconnaître | un lieu d'aventure connu et non visité (V4-43, V4-291) | la guilde, une école, une maison | `reach_location`, puis `talked_to` au retour |
| `hunt` une bête | une espèce dangereuse du biome (V4-71 à 76), un dégât aux troupeaux | des gens de la terre, pauvrement | `have_item` (la preuve) |
| `gather` une plante, un minerai, une pièce de bête | une denrée rare ici et présente dans un biome à portée (V4-77 à 81) | un atelier, une personne qui soigne | `item_given` |
| `missing` une personne disparue | un tort ou une disparition (V4-235, `intrigues/wrongs.ts`) | la maison de la personne | `talked_to`, `reach_location` ou `npc_dead` |
| `inquiry` une enquête | une intrigue en cours (V3.2-112) dont une victime a les moyens | la victime | `intrigue_foiled` |
| `delivery` un pli, un objet à porter | un lien entre deux personnes de deux villes (famille, dette, négoce) | l'expéditeur | `item_given` |
| `guard` une garde à tenir | une foire, un pèlerinage (V4-215), une noce de grande maison | qui reçoit | `guard_held` |
| `rescue` une compagnie perdue | une quête prise par une autre compagnie et dont l'échéance est passée sans retour (§11.8) | la guilde | `talked_to` (vivants), ou `have_item` (les plaques) |
| `call` l'appel d'urgence | une menace à l'étape des routes coupées ou du lieu perdu, un siège, un fléau | la ville ou l'État, sur son trésor | selon le fait ; tous les rangs sont appelés |

Trois vérifications sont créées par V4-353 : `band_broken`, `convoy_arrived`, et `guard_held` pour la garde (être encore en ville au dernier jour) ; les autres existent.

- **L'échéance** est celle du fait : une menace passe à l'étape suivante à sa date, un convoi part tel jour. Passé ce jour, l'affiche tombe et le monde a continué.
- **Le prix** est la bourse du commanditaire (§10.5), moins la part de la guilde. Une ville au trésor vide affiche une prime qu'elle ne paiera pas : c'est dit par le registre à qui sait le lire (rang C), et c'est une dette si l'on y va quand même.
- **D'autres peuvent la prendre** (§11.8). Une affiche prise disparaît du tableau.
- **Réussir écrit un fait qui pèse** (V4-220) : la menace détruite, la bande brisée, le convoi arrivé changent la ville, par les règles qui existent. La guilde n'ajoute aucun effet à elle.
- **Ce que la guilde refuse.** Elle n'affiche pas ce que la loi du lieu punit, ni ce qu'elle juge indigne d'après les valeurs de son siège (tuer une personne nommée, prendre quelqu'un en servitude là où c'est impensable). Ces demandes existent quand même : elles s'affichent sous le manteau, par la règle de l'envers (§6), sans rang et sans caution.

### 11.7 Les compagnies

**Une compagnie** est un groupe gardé avec la partie : un nom, qui mène, ses membres, son mode de partage, sa caisse. Celle du personnage et celles qu'il croise suivent les mêmes règles.

**Quatre façons d'en être.**

| Façon | Ce qu'il faut | Ce que cela donne |
|---|---|---|
| inviter une personne rencontrée | elle est libre (son fil de vie, V4-273), son amitié et sa confiance passent le seuil des demandes (34, celui de V4-49), ou sa condition la pousse à accepter un contrat (elle est « dans la gêne ») ; son rang n'est pas à plus de deux du sien | un membre, avec ses valeurs et ses raisons |
| poser une annonce | une maison de guilde ; un jour d'attente | un à trois candidats tirés à graine fixe parmi les inscrits de la maison ; plus le rang et le renom du personnage sont hauts, meilleurs ils sont |
| postuler à une compagnie qui recrute | elle a une place ; qui la mène juge le rang, le renom et l'accord des valeurs | le personnage **n'y mène pas** : les quêtes lui sont proposées, il suit ou il part |
| engager à gages | de quoi payer (V4-97, au gage du jour, §10.3) | une personne à gages, pas un membre : aucune part, aucune voix, et elle ne suit pas dans un lieu de rang B ou plus sans prime |

**Le partage**, quatre modes fermés, choisis à la fondation et changés d'un commun accord : `equal` à parts égales ; `leader_double` deux parts à qui mène ; `wages` des gages fixes, le reste à qui mène ; `common_chest` tout à la caisse, dont on vit. La part de la guilde (un dixième de la prime, un vingtième au rang S) et la cotisation (une journée de train de vie modeste par mois, par membre) se retirent avant.

**Ce qui tient, ce qui casse.** Chaque membre juge les quêtes prises et les gestes de la compagnie d'après ses valeurs, par le jugement des hauts faits qui existe (`jugementDuHautFait`). Sa **loyauté** (un agrégat de 0 à 1, gardé avec la compagnie) monte avec les parts payées, les quêtes réussies, un sauvetage ; elle baisse avec une part due, une quête qui heurte ses valeurs, un membre laissé derrière.

| Loyauté | Ce que fait la personne |
|---|---|
| au-dessus de 0,6 | elle suit, même dans le pire |
| de 0,3 à 0,6 | elle dit son désaccord, refuse une quête qu'elle juge indigne |
| sous 0,3 | elle part à la prochaine ville, en le disant |
| sous 0,15, **et** une dette lourde ou une valeur d'appât, **et** un butin de plus d'un an de son train de vie | elle trahit : elle part avec sa part et plus, ou vend la compagnie. C'est un fait, jugé par la loi et par la guilde |

**La mort** est définitive, comme pour le personnage. La part de la personne morte va à qui hérite d'elle (l'axe `inheritance`, §4), sa plaque au comptoir. Si le personnage meurt, la relève par un compagnon existe déjà (ADR 0130) : la compagnie continue.

**Combien, et à quel coût.** Trois compagnons au plus jouent leur tour auprès du personnage : c'est la compagnie de quatre sur laquelle les dangers de D&D sont réglés. Au-delà, les membres restent à la ville, prennent des quêtes de leur côté (résolues comme celles des rivales, §11.8) ou suivent « à la suite », sans tour. Le coût par tour d'un compagnon est celui de V4-177 : sa décision vient du moteur (son but de combat, la liste fermée d'actions), sans appel de modèle. Son geste est dit par la plume (thème 15), une phrase, ce qui ne grossit pas le récit demandé au modèle. *Mesuré (V4-354)* : 2,2 ms de calcul par tour à quatre contre quatre, sans écriture de plus.

*Fait (V4-354).* La compagnie vit dans la scène (`rules/compagnie.ts`). Restent : le fil de vie dans l'accord, les membres de la ville qui prennent des quêtes, et la trahison jugée par la loi.

### 11.8 Les autres gens d'aventure

Chaque maison a ses compagnies, tirées à graine fixe à la découverte : aucune au panneau (ou une de passage), une ou deux au comptoir, trois à six à la salle. Leurs membres sont des personnes de la ville au fil de vie, avec un rang, des valeurs, une manière (prudente, vénale, loyale, téméraire, dévote : cinq, lues sur les valeurs de qui mène).

**Elles prennent des quêtes.** À chaque jour de jeu, dans la ville où l'on est et ses voisines, chaque compagnie libre prend à graine fixe une affiche de son rang. L'issue se calcule à l'échéance, sans jouer le combat :

| Rang de la compagnie, face à celui de la quête | Réussit | Si elle échoue |
|---|---|---|
| un rang au-dessus ou plus | 9 fois sur 10 | elle rentre |
| le même | 7 sur 10 | une fois sur trois, un mort ; sinon elle rentre |
| un rang en dessous | 4 sur 10 | une fois sur deux, elle ne rentre pas : une quête `rescue` s'affiche |

(Choix maison, à régler au banc.) L'issue est un fait : la menace est détruite ou elle passe à l'étape suivante, et la ville change par les règles qui existent. Loin du personnage, rien n'est suivi compagnie par compagnie : la seule chose que l'histoire lit est la force de la maison, qui rend la réponse `bounty` plus sûre (de moitié à force 1, choix maison ; cet effet attend le banc V4-262).

**Les noms.** Une compagnie de rang A ou plus est connue dans son pays : ses hauts faits courent par les voix du §9. Les rangs S et SS sont des personnes qui pèsent (V4-267). Le passé en a aussi : la personne qui a fondé le siège, un rang SS disparu, une compagnie perdue dans un lieu d'aventure que l'on peut retrouver, avec ses plaques. Ce sont des figures de l'histoire (V3.2-199), nées de faits au journal (la première prime, le fléau vaincu), et leurs récits se déforment par les conteurs (V4-45). Aucune n'est écrite d'avance.

*Fait (V4-354), sauf les noms :* `rules/compagniesRivales.ts`. Les villes voisines sont les trois plus proches à 60 km au plus, et ne prennent que les affiches contre une menace ou une bande. Une compagnie perdue laisse en vie la personne qui la menait.

### 11.9 Ce que l'auteur n'avait pas cité, trié

| Sujet | Sort |
|---|---|
| L'inscription | prise : une semaine de train de vie modeste, un nom, un garant ou une épreuve de rang E |
| La cotisation, la part de la guilde | prises (§11.7) : c'est ce dont elle vit |
| L'échec et l'amende | pris : la caution (§11.5) |
| L'usurpation de rang, les fausses plaques | prises : `fraud`, plaque brisée |
| Le rachat des dépouilles, l'identification | pris, aux rangs D (§11.5) ; les prix sont ceux de la ville (§10) |
| Le sauvetage d'une compagnie perdue | pris : le genre `rescue` |
| Les quêtes interdites | prises : sous le manteau (§11.6) |
| L'appel d'urgence | pris : le genre `call`. Refuser un appel sans raison coûte les points d'une quête de son rang |
| La guerre | prise, d'après le statut : `state_run`, les rangs C et plus sont une levée de plus (§7.5), de petite force et de loyauté basse ; `chartered`, la charte dit neutre, et la guilde garde les routes ; `tolerated`, les compagnies se louent comme des mercenaires |
| La retraite, les anciens | prise : une personne de rang B ou plus qui se retire devient instructrice à la salle (un maître au sens de V4-275) ou tient un comptoir |
| Les querelles avec la garde et les mercenaires | prises : ce sont des groupes rivaux (§11.2), la contestation du §2.9 suffit |
| L'assurance, la rançon | **laissées** : la caisse de compagnie et l'héritage couvrent le besoin ; à rouvrir si l'usage le demande |
| Un classement des compagnies, des tournois | **laissés** : rien dans l'histoire ne les appelle encore |

**La face sombre**, qui découle des règles et n'est pas un décor. La pyramide du §11.5 et la table du §11.8 disent que la plupart des rangs E ne montent pas, et qu'une part meurt dans l'année. La guilde vit du dixième, y compris sur les quêtes qui tuent. Ses inscrits viennent d'abord de qui n'a plus rien (`condition.ts` : sans toit, sans travail), et une ville au rapport de vie bas (§10.3) en fournit davantage. Un régime peut s'en servir : y envoyer ses indésirables, lire le registre pour savoir qui porte les armes, appeler les rangs au lieu de payer une armée. Le récit a le droit de le montrer ; rien n'est caché au MJ.

### 11.10 À l'écran

Trois esquisses.

**A. Un onglet « Guilde » dans le volet « Réputation »** (recommandée). Le rang est un renom auprès d'un corps : il vit avec le reste du renom.

```
Réputation   [ La rue ]  [ Hauts faits ]  [ Guilde ]
────────────────────────────────────────────────────
Rang  D   ·  maison de Brumeval  ·  guilde à charte
▓▓▓▓▓▓▓▓░░░░░░░░  18 / 30 vers C   (épreuve à passer)

Quêtes en cours
  C  Les morts du gué            échéance : 4 jours
  D  Un pli pour Orsène          échéance : 9 jours

Compagnie « les Trois Lanternes »    parts égales
  Maëre      rang D   suit volontiers
  Odran      rang E   n'aime pas la dernière quête
  Caisse 42 po · cotisation payée jusqu'au 3 du mois
```

**B. Un écran « Compagnie » à part**, à côté de la fiche. Plus de place pour les membres ; mais un écran de plus à tenir, et le rang séparé du renom.

**C. Tout dans la scène** : aucune page, le rang et la compagnie se lisent en parlant au comptoir. Le plus sobre ; mais on ne retrouve pas ses quêtes loin d'une maison.

**Le tableau n'est dans aucun menu** : c'est un objet du lieu. On le lit en y allant, ce qui est un geste du tour ; la liste s'affiche alors comme une demande (la première des sept formes de `specs/grammaire-des-mecaniques.md`), une ligne par affiche : rang, titre, somme, échéance, commanditaire. La loyauté d'un membre n'est jamais montrée en chiffre : une phrase.

*Fait (V4-355).* L'esquisse A, la carte du tableau et la maison comme lieu. Des droits du §11.5 s'appliquent la porte sans péage, le coffre, le lit à la salle et la fin de la cotisation ; les autres attendent leur mécanique.

**Ce que le personnage peut faire**, et tout PNJ de même : s'inscrire, prendre et rendre une affiche, afficher lui-même une quête et la payer, passer une épreuve, fonder, rejoindre et quitter une compagnie, racheter et vendre au change, emprunter au coffre, tenir un comptoir et siéger (V4-292), tricher sur son rang, prendre ce qui s'affiche sous le manteau.

**Le canal de chaque fait** (§31.5 de l'histoire) : la naissance et la chute d'une maison ou de la guilde, un événement de ville et une nouvelle ; l'issue d'une quête prise par d'autres, un événement de ville ; le rang et la compagnie, l'écran ; le désaccord d'un membre, un fait de la plume ; les légendes, le récit des conteurs.

### 11.11 Un exemple, de bout en bout

Réglage `regional`. Brumeval, ville marchande, a payé deux primes en douze ans contre le repaire des collines : sa maison naît (force 0,3, un comptoir). Vingt ans plus tard, trois villes de deux États ont une maison forte : la guilde se donne son siège à Brumeval, à charte, et verse son dixième au trésor. À Orsène, où les pouvoirs sont en une main, elle est tenue par l'État.

Le personnage, niveau 3, s'inscrit à Brumeval : une semaine de train de vie, rang E. Le tableau montre quatre affiches, toutes nées du monde : un pli pour Orsène (E), des loups sur les troupeaux des Hauts-Prés (E), une plante que l'atelier de teinture ne reçoit plus depuis la route coupée (D), et les morts du gué, une menace à l'étape des premières victimes (D, prime de la ville). Il prend les loups et le pli : 2 points. Il invite Maëre, rencontrée à l'auberge, dans la gêne depuis la fermeture de son atelier : elle accepte, parts égales.

Pendant ce temps une compagnie de rang D prend les morts du gué. Au septième jour elle n'est pas rentrée (4 sur 10, puis une fois sur deux) : la menace passe à l'étape des routes coupées, le prix du grain monte à Brumeval par la règle qui existe, et deux affiches paraissent : la menace, au rang C désormais, et un `rescue` de rang C payé par la guilde. Le personnage, rang E, ne peut prendre ni l'une ni l'autre au comptoir. Il peut y aller sans affiche : s'il rapporte les plaques, le fait est reconnu et payé, sans points.

### 11.12 Ce qu'on prend aux jeux, la main du MJ, le poids, le code, les sources

**Aux jeux** (de mémoire, pour la méthode, sans rien en reprendre de nommé) : à The Witcher 3, chaque contrat a une histoire locale et une victime ; à Monster Hunter, le rang ouvre les quêtes et se passe par une quête d'examen ; à Battle Brothers et Wartales, la compagnie comme caisse, soldes et humeurs ; à Darkest Dungeon, la mort qui reste et le bourg qui en vit ; à Dragon's Dogma, des compagnons recrutés dans le monde ; à Kenshi, recruter qui l'on croise. On laisse les quêtes sans fin tirées d'un générateur, et le rang qui suit le niveau.

- **Le MJ garde la main** : la page de faction de la maison et celle de la guilde (V4-39) se corrigent à la main ; un champ optionnel du bloc `settlement` pose ou retire une maison et sa forme ; une quête écrite par le MJ s'affiche au tableau avec le rang qu'il lui donne. Ce qui est écrit l'emporte.
- **Le réglage** : `guilde`, cinq crans, `none` par défaut (§11.3).
- **Le poids.** Dans l'histoire : une institution de plus par ville (un nombre, déjà prévu par le catalogue) et un corps par guilde (quelques dizaines d'octets, rarement plus de deux ou trois par monde). Avec la partie : la compagnie du personnage, les affiches prises et leurs issues. Les compagnies rivales, les rangs des PNJ et le tableau sont recalculés.
- **Aucune couche nouvelle** (V4-261) : la maison vit dans la couche des institutions, la guilde dans celle des corps du §3.
- **Le code** : V4-352 (la maison et la guilde dans l'histoire, le statut, le réglage), V4-353 (les rangs et le tableau), V4-354 (les compagnies, la sienne et les autres), V4-355 (la guilde en jeu : lieux, plaque, onglet). Ce qui change l'histoire simulée (V4-352, et l'effet sur la prime) attend le banc V4-262.

**Les sources.** Les quatre paliers de jeu et le facteur de puissance sont ceux des règles (SRD 5.2.1). Les jeux sont cités de mémoire. **Tous les chiffres de cette section sont des choix maison** : seuils de points, part de la guilde, chances de réussite, pyramide des rangs. Aucun n'a été mesuré ; ils sont à régler en partie réelle.

---

## 12. La place du personnage : posséder, appartenir, tenir, fonder, régner (V4-292)

Les onze sections qui précèdent décrivent une société du point de vue du monde. Celle-ci la relit du point de vue de la personne qui joue. Le cap dit « la liberté d'abord » ; l'auteur a posé deux règles le 30 décembre : **la symétrie** (ce qu'un PNJ peut être, le personnage peut le devenir, avec les mêmes règles et les mêmes chiffres) et **la gestion voulue, jamais imposée** (qui ne veut pas gérer délègue ou n'y touche pas, et le monde tourne). Décision : ADR 0213. Code : V4-293 à V4-301, écrits d'avance et réajustés ici.

### 12.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| L'argent | acheter, vendre, vivre du négoce (V4-86), le train de vie et les gens à gages (V4-97), fabriquer (V4-89) et l'écran de l'atelier (V4-212) | rien qui dure sans le personnage |
| Les siens | une famille calculée, se marier (V4-238, V4-49), un compagnon, la relève (ADR 0130) | une maison qu'on mène |
| Le renom | hauts faits, surnoms, humeur de la ville | un rang, une charge |
| Appartenir | rejoindre une bande (`join_gang`) | tout le reste |
| Peser sur le monde | huit faits fermés (`sim/faits.ts` : mort de notable, réserves détruites, richesse déplacée, bande touchée, captifs libérés, choc de régime, fléau porté, haut fait) | tenir quelque chose |
| Les bastions | absents du SRD 5.2.1 (`docs/couverture-regles-generales.md`) ; une règle personnelle de l'auteur | un accord avec la propriété simulée |

Aucun mot dans le noyau sur un bien, une charge, un titre ou un domaine du personnage.

### 12.2 Une fonction : une donnée, un calcul

Une **fonction** est ce qu'une personne **tient** : un bien, une affaire, des gens, un corps, une charge. Neuf fonctions, fermées. Chacune a les mêmes cinq choses : des **leviers** (ce qu'on y décide, en liste fermée), des **recettes**, des **coûts**, des **risques**, et ce que **la loi du lieu** exige pour la tenir.

| Fonction | Ce qu'on tient | Leviers | Règle posée par |
|---|---|---|---|
| `household` mener une maison | son foyer, ses proches | qui vit sous le toit, les unions qu'on arrange, ce qu'on donne à qui, la résidence | §4 |
| `owner` posséder | une maison, une terre, un navire, un troupeau, des parts | habiter, louer (à qui, combien), entretenir, vendre, hypothéquer | §5, §10.4 |
| `keeper` tenir une affaire | un atelier, une échoppe, une auberge | quoi produire, à quel prix, quels stocks, investir dans l'outil | §5, V4-89, V4-86 |
| `employer` employer | des personnes | embaucher, renvoyer, les gages, former, les conditions | §5.2, §10.3 |
| `company` mener une compagnie | une compagnie d'aventure, une bande, un navire armé | les contrats, le partage, qui entre et sort | §11.7, V4-216 |
| `master` mener un corps | une guilde, un temple, une école, un comptoir, un refuge | ses règles, qui est reçu, ses prix, ce qu'il réclame au pouvoir | §3.5, §5.7, §6.6, §8, §11 |
| `office` tenir une charge | juger, commander la garde, percevoir, siéger au conseil | ce que la charge permet, et rien d'autre : une peine, une patrouille, une remise, une voix | §2.4, §2.5, §7 |
| `lord` tenir un fief | une terre et ses gens, de quelqu'un au-dessus | l'impôt local, la justice basse, la levée, les corvées, ce qu'on doit au-dessus | §2, §5, §7 |
| `ruler` régner | un État, ou sa régence | les lois et les édits, l'impôt et la dépense, les pactes, la guerre, les nominations | §2, §3, §7, V4-87 |

**Le calcul est le même, qui que ce soit.** `compteDeSaison(fonction, titulaire, ville, graine)` rend recettes, coûts et incidents de la saison. Il ne sait pas si le titulaire est le personnage. C'est le test de la symétrie : la même fonction, tenue par le personnage puis par un PNJ, avec la même graine et les mêmes décisions, rend les mêmes comptes.

**Le pas est la saison**, jamais le tour : rien de tout cela ne ralentit le jeu. Il se rattrape à l'arrivée, comme la ville.

**Où cela se range.** Pour un PNJ, tenir une fonction se **déduit** : l'aubergiste tient l'auberge, le titulaire d'un siège (`specs/histoire-du-monde.md` §33) tient sa charge. Rien n'est gardé. Pour le personnage, ce qu'il tient et ce qu'il y a décidé se garde avec la partie ; les comptes se recalculent. Le ticket de code dit si un bloc existant suffit ; **un changement de schéma l'arrête et se demande**.

**Précisions (V4-293).** Aucun changement de schéma : ce que le personnage tient se garde dans l'état de scène (`fonctions`), avec ce qui reste dû et le coffre d'un corps ; les comptes se recalculent. La graine vient de la chose tenue, jamais de qui la tient. Les leviers de la table qui se **règlent** ont deux ou trois crans (`LEVIERS`) ; ceux qui se **font** (vendre, embaucher, juger, déclarer la guerre) sont des gestes, posés par V4-294 à V4-298. L'argent va à la bourse, sauf celui d'un corps (son coffre) et d'un État (son trésor, que l'histoire tient déjà).

**Précisions (V4-296).** `employer` en jeu : `src/core/fonctions/employer.ts`. Les gens vivent dans le registre (`employes`, une ligne par personne) ; une équipe ne tient que là où le personnage a des établis (six par échoppe à soi). La loyauté est celle du §11.7, sur 100 : on réclame sous 30, on part sous 15, ou après trois saisons mal payées. La moitié de ce que retient qui emploie paie l'outil et la matière.

**Précisions (V4-295).** `keeper` en jeu : `src/core/fonctions/tenir.ts`, dans une échoppe à soi, un commerce par ville. Produit = les mains présentes (§5.2), au plus un dixième de plus que ce qu'on espère vendre ; vendu = la part de la clientèle que prennent ses mains et son prix. Avec un commerce, l'équipe de `employer` y travaille et rend le même compte. Le voisin d'en face est gardé dans la scène (son prix répond au personnage, il ne se déduit pas).

### 12.3 Posséder

Six genres de bien : la maison, la terre, l'atelier ou l'échoppe, le navire, le troupeau, les parts (d'une compagnie à charte, d'une mine, d'un navire).

| | Règle |
|---|---|
| **Le prix** | quinze ans de son loyer (§10.4), selon la ville et le quartier ; une terre, quinze ans de sa rente (§5.4) |
| **Qui peut acheter** | lu sur le rang d'appartenance (§2.6) : *des nôtres*, tout ; *habitant*, une maison et une échoppe, pas la terre ; *hôte*, louer seulement, sauf charte ; *sans droit*, rien. Là où les murs ne se vendent pas (`landlord` : `kin`, `commons`, `crown`, §10.4), on ne les achète pas : on les reçoit par alliance, par charge ou par faveur |
| **Ce que cela rapporte** | habiter chez soi remplace le loyer dans le train de vie ; louer rapporte le loyer du lieu ; une terre, sa rente ; des parts, leur part des comptes de l'affaire |
| **Ce que cela coûte** | l'entretien (un dixième du loyer, par saison), l'impôt du régime fiscal (§7.2), les gages de qui garde |
| **Les locataires** | des personnes au fil de vie (`specs/vie-du-monde.md` §20) : qui ne paie plus a une cause lisible, et les quatre marches du §10.4 sont à la main de qui possède (attendre, remettre, saisir, chasser), chacune jugée par la ville |
| **En son absence** | tenu par une personne déléguée (§12.8) ; sinon le bien décline : un quart de son rapport en moins par saison, jusqu'au quart ; après un an sans impôt payé, la saisie ; une maison vide deux ans est occupée |
| **Le perdre** | saisie pour dette (§5.8), confiscation (une peine, un changement de régime), sinistre (les catastrophes de l'histoire), guerre (la ville prise), expropriation (la loi `enclosure`) |
| **À la mort** | il passe selon l'héritage **du lieu** (§4, l'axe `inheritance`) : la relève du personnage hérite si la coutume la désigne ; sinon elle reçoit ce que la coutume lui laisse, et peut contester |

**Précisions (V4-294).** En jeu : `src/core/fonctions/posseder.ts`. Le registre (`fonctions`, dans la scène) est la vérité ; le logis (§10.6) s'y accorde : louer, vendre ou perdre la maison où l'on vit met dehors. Un impayé porte toujours sa cause, lue d'abord sur la ville, puis sur le loyer demandé, puis sur la condition de qui loue (`causeDeLImpaye`). Un bien vide deux ans est occupé ; un bien qui doit depuis un an est saisi et vendu à moitié prix. À la relève, chaque bien suit la coutume de sa ville (`biensHerites`). La loi du lieu vaut aussi pour la maison qu'on achète pour y loger.

### 12.4 Appartenir

Sept portes. Chacune dit ce qu'il faut, ce que cela donne, et ce que cela oblige.

| Porte | Ce qu'il faut, lu sur | Ce que cela donne | Ce que cela oblige |
|---|---|---|---|
| être reçu parmi les nôtres | l'axe `belonging` (§2.4) : le **sang**, par union ou adoption seulement ; le **sol**, après des années de résidence ; le **serment**, devant témoins ; la **foi**, par conversion ; l'**achat**, à prix dit ; l'**espèce**, jamais | les droits du rang (§2.6) : acheter, voter, être jugé comme les siens | l'impôt, la levée, les jugements de la ville sur ses pratiques |
| entrer dans un métier | l'axe `entry` du secteur (§5.2) : libre, apprentissage, chef-d'œuvre, héritage | le droit d'exercer et de tenir boutique | les prix et les règles du corps |
| entrer dans un ordre, un culte | la foi, une épreuve, un parrainage | le toit, le soin, la protection, une voix | ses interdits, l'obéissance |
| la guilde d'aventure | l'inscription (§11.9) | le tableau, le rang | la cotisation, l'appel |
| une maison, un clan | l'union ou l'adoption, selon la parenté du lieu (§4) | un nom, des alliés, une part d'héritage | ses rancunes, ses unions arrangées |
| une bande | la pente `join_gang`, ou y être reçu | une part du butin, un refuge | la loi sur sa tête |
| un corps de l'ombre | la confiance, en quatre crans (§6.7) | ce que le jour refuse | le silence |

Appartenir n'est pas une fonction : c'est ce qui **ouvre** les fonctions. On ne tient pas d'échoppe sans être du métier là où le métier est fermé ; on ne siège pas sans être des nôtres.

### 12.5 Tenir une charge

**Comment on l'obtient** se lit sur l'axe `selection` du régime (§2.4). Le moteur ne tire rien de plus : il applique au personnage la règle qu'il applique aux PNJ.

| `selection` | Ce que fait le personnage | Ce qui décide |
|---|---|---|
| la naissance | être de la maison, par le sang, l'union ou l'adoption | la loi de succession (V4-44) |
| l'élection | se porter candidat, et faire campagne par quatre gestes fermés : **parler** (un test, DD posé par le moteur), **promettre** une loi (elle le lie : ne pas la prendre coûte la légitimité), **donner** (licite ou non selon la loi), **obtenir l'appui** d'un groupe | le vote se **calcule** : chaque groupe qui a voix (§2.2, l'axe `voice`) pèse son poids fois son avis sur chaque candidat (le renom auprès de lui, ce que les promesses font à son intérêt, §2.7), plus un aléa de graine, petit |
| le sort | être éligible | un tirage à graine fixe |
| la cooptation | être présenté par un membre, être agréé | l'avis des membres en place, comme un vote restreint |
| l'épreuve | passer l'examen, le combat, le chef-d'œuvre | un test du moteur |
| l'achat | payer la charge | des années de ce qu'elle rapporte |
| le choix des dieux | un signe, un haut fait, une prophétie tenue | le clergé, d'après la foi |

**Ce qu'on y décide** est la liste des leviers de la charge, et rien d'autre (§12.2). **Ce qu'elle rapporte** : des gages (§10.3), des droits, parfois des épices, licites ou non. **Comment on la perd** : la fin du mandat (l'axe `term`), un vote, une disgrâce, une contestation qui aboutit (§2.9), une faute jugée.

### 12.6 Fonder

Sept choses qu'on peut fonder. Chacune est un **fait au journal**, avec sa cause, et suit ensuite les règles de son genre.

| Ce qu'on fonde | Ce qu'il faut | Ce que cela devient |
|---|---|---|
| une compagnie | deux membres, un nom (§11.7) | la fonction `company` |
| un corps de métier | trois affaires du même métier dans la ville, et le pouvoir qui laisse faire ou donne charte (§5.7) | une institution de ville, puis `master` |
| une école | un savoir tenu (§8), un toit, des élèves | un porteur de savoir ; `master` |
| un culte | une foi ou un courant (V4-52), des fidèles, un lieu | un courant de plus, avec le statut que la loi lui donne (admis, toléré, persécuté) |
| un comptoir | le rang A (§11.5), ou une charte de commerce | une maison de plus pour le corps |
| un refuge | un lieu hors de portée, des gens qui fuient (§6.6) | l'un des sept refuges |
| un hameau | une terre reçue ou prise, dix foyers, de quoi tenir un hiver | **un lieu rattaché à la ville voisine**, pas une ville de plus |

**Limite dite.** La simulation ne crée pas de ville : les sites viennent de la carte. Un hameau fondé par le personnage est un lieu du wiki, peuplé de personnes au fil de vie, compté dans la ville dont il dépend. Il ne devient une ville simulée que si la carte a un site libre à cet endroit ; ce cas attend la carte à la demande (V5).

### 12.7 Régner

Cinq chemins vers un trône ou un fief, tous par des règles qui existent :

| Chemin | Par quelle règle |
|---|---|
| recevoir un fief | d'un pouvoir, pour un haut fait `marquant` ou plus, ou contre un service (une levée, une dette remise) ; `lord` |
| épouser un trône | l'union (V4-49), la parenté du lieu (§4), les éligibles de la loi de succession |
| être élu, coopté, désigné | §12.5, à l'échelle de l'État |
| usurper, mener une révolte | l'échelle de la contestation (§2.9) : le personnage peut la monter degré par degré, et son issue « coup » ou « révolte gagnée » le porte au pouvoir |
| prendre une ville avec une bande | ce que les bandes font déjà : une bande qui prend une ville faible fonde un État (`sim/bandes.ts`) ; le personnage qui la mène en est le premier titulaire |

**Ce que le moteur joue, et ce qu'il résume.**

| Joué | Résumé |
|---|---|
| les décisions, à la saison : lois, édits, impôt, dépense, pactes, nominations, guerre déclarée | l'administration de chaque ville |
| les audiences, les conseils, les suppliques, comme des scènes | les batailles : la guerre se résout à l'année, par les forces (`forceDe`), comme pour tout État |
| la contestation, degré par degré, et ce qu'on y répond | la vie de chaque sujet |
| une bataille où le personnage est en personne, comme une scène de combat à son échelle, dont l'issue pèse comme un fait | le reste du front |

Le personnage qui règne tient un **siège** (`specs/histoire-du-monde.md` §33) : les décisions qui penchaient selon un tirage lui sont **posées**.

### 12.8 Déléguer, et ce qui arrive sans personne

Toute fonction se confie à une personne : intendant, contremaître, lieutenant, régent.

- **Une consigne courte**, parmi trois : `hold` tenir, `grow` étendre, `save` épargner.
- **Ce que fait la personne** se calcule à la saison, d'après trois choses : son **talent** (trois crans, lus sur ses maîtrises), sa **loyauté** (le même agrégat que pour une compagnie, §11.7), ses **valeurs**.

| Conduite | Quand | Ce que le compte montre |
|---|---|---|
| bien gérer | loyauté au-dessus de 0,6, ou talent haut et loyauté moyenne | le rapport plein, plus ou moins son talent |
| mal gérer | talent bas, ou consigne `grow` au-dessus de ses moyens | un rapport en baisse, des pertes honnêtes |
| détourner | loyauté sous 0,3, **et** une gêne (sa pression, `specs/vie-du-monde.md` §20.5) ou une valeur d'appât, **et** une occasion (le personnage au loin depuis deux saisons) | un rapport plausible et faux : un dixième à un tiers manque |
| s'approprier | loyauté sous 0,15, une ambition, et le personnage absent depuis un an ou cru mort | le bien, la charge ou la régence sont à elle ; c'est un fait, et une affaire |

- **Le compte par saison** est écrit par le moteur. Le personnage le reçoit à son retour, ou par une lettre s'il en attend une. **Ce qu'il peut vérifier** : les livres (un test d'Investigation), des témoins, un second regard payé. Un détournement laisse toujours une trace trouvable.
- **Sans personne**, la fonction décline par une règle écrite : un bien, le §12.3 ; une affaire ferme au bout d'une saison ; des gens non payés partent (V4-97) ; une compagnie élit quelqu'un d'autre ; une charge élective est déclarée vacante après une saison, une charge achetée après un an ; un trône sans régent ouvre une crise (V4-44).
- **Les PNJ délèguent par la même règle** : d'où les intendants véreux et les régents ambitieux, sans rien écrire pour eux.

**Précisions (V4-297).** `src/core/fonctions/deleguer.ts`. La chose confiée garde sa règle ; la personne ajoute au compte sa part (un dixième, à découvert), sa main, sa consigne et ce qu'elle prend. Un talent moyen et une loyauté moyenne gèrent « correctement », ni mieux ni moins bien. Le détournement se garde avec sa somme, ses saisons et sa cause, et ne se dit jamais avant d'être trouvé. Une chose usurpée reste au registre, sans rien rapporter, jusqu'au procès. Pas encore : la lettre pendant l'absence, et le personnage cru mort.

### 12.9 Les PNJ gèrent avec les mêmes leviers

Un PNJ qui tient une fonction décide à la saison, **par un choix calculé** : parmi les leviers de sa fonction, celui qui sert le mieux son intérêt, pesé par ses valeurs, départagé à graine fixe. Jamais un appel de modèle. Un patron d'en face baisse ses prix quand il perd sa clientèle ; une propriétaire rachète la maison voisine quand sa bourse monte de deux crans.

- **Seulement pour qui compte** : les personnes qui ont un fil (quarante par ville visitée) et les titulaires de siège. Les autres restent des agrégats.
- **Pour qui règne**, ce choix **est** la décision qui penche du §33 de l'histoire : un seul mécanisme, pas deux. V4-298 le lit ainsi.
- **Une rivalité qui dure devient une intrigue** (thème 12), pas un système de plus.

### 12.10 Gouverner : un seul écran, de la maison à l'État

Le même écran à toutes les échelles. Il ne lit **que** ce que la simulation lit : nos lois (§2.6 à §2.8), nos édits (V4-87), nos groupes (§2.2), les effets du tableau sourcé (§2.7, où un effet contesté vaut zéro), le trésor (§7). Aucun coefficient propre à l'écran, et aucun repris d'un autre jeu.

| Échelle | Les leviers | Les « groupes » | Le trésor |
|---|---|---|---|
| une maison | ceux de `household` | les membres du foyer, un par un | la bourse commune |
| un atelier, une compagnie | ceux de `keeper`, `employer`, `company` | les personnes employées, les membres | la caisse |
| un corps | ceux de `master` | ses membres par rang, ses rivaux | le coffre |
| une ville, un fief | les édits, l'impôt local, la garde, les secours | les groupes de la ville | le trésor de ville |
| un État | les lois, les édits, l'impôt, la dépense, les pactes, la guerre | les groupes de l'État, ses villes | le trésor (§7.3) |
| un siège dans une ligue | une voix, une proposition | les autres membres | la part commune |

**Quatre zones**, toujours les mêmes : ce qui est en vigueur ; ce qu'on peut prendre ; ce que chaque groupe en pense, **et pourquoi** ; les crises en cours.

**L'effet attendu se lit avant de trancher**, et c'est celui que le moteur applique : la même fonction calcule l'annonce et l'effet.

**Ce qu'on ne décide pas seul se voit.** Lu sur `lawmaker`, `powers`, `popular_vote` (§2.4) : un prince décrète, et en paie le prix en grief (§2.9) ; une personne élue d'assemblée **propose**, et l'écran dit qui vote, qui peut bloquer, combien de voix manquent. Convaincre passe par les gestes de campagne du §12.5.

**Précisions (V4-298).** `src/core/fonctions/gouverner.ts`. Ses lois se posent sur la page de la ville comme si l'histoire les avait écrites (`villeGouvernee`) : tout ce qui lit la page les subit, sans rien savoir de lui. L'annonce, la colère et le vote sortent de `effetDeLaLoi`, qui lit les tables du §2.7. Le conseil et le fief règlent le commerce (édits) ; les autres lois sont au trône ; juger, garder et percevoir n'ont que leurs réglages. **Une loi par saison.** La colère monte d'un degré par an par l'échelle du §2.9 ; à la révolte, ou à l'émeute des gens d'armes, le pouvoir tombe si sa légitimité est sous la moitié. Les lois de trône entrent dans l'histoire à la fin de l'année, par la porte de ce que le MJ écrit ; après son départ, l'histoire en décide seule. **Le souverain PNJ garde son seul mécanisme** (§33 de l'histoire, V4-268). Choix maison : mandat de deux ans, charge achetée deux ans de rapport, une chance sur huit au sort, un seul essai par an.

**Précisions (V4-300).** `src/core/fonctions/tableau.ts`, `services/tableauDuPouvoir.ts`, `TableauDuPouvoir.tsx`. Une ligne est un geste possible et l'état qui en sort ; une case est la différence de sens entre les deux états, donnée par les fonctions que le jeu applique. Cinq degrés (− − à + +), jamais un chiffre d'opinion : le §2.7 donne des sens. Huit groupes au plus. Un groupe secret n'a ni colonne, ni voix nommée côté personnage ; le MJ le voit. Le siège dans une ligue attend qu'un personnage puisse en tenir un.

### 12.11 Le domaine, et les bastions de D&D 2024

Les bastions ne sont pas au SRD : ce sont une règle personnelle de l'auteur, saisie comme telle (en base, jamais dans le dépôt). **Un seul système** : la propriété simulée. Un bastion est un bien de la fonction `owner`, dont chaque installation **est** l'une de nos fonctions : un atelier est un `keeper`, des gardes sont un `employer`, une bibliothèque tient un savoir (§8). Les ordres qu'on y donne se rangent sous nos leviers, le « tour de bastion » sous notre pas (la saison, ou la durée que la fiche dit). La fiche de règle porte la correspondance, installation par installation ; ce qui n'en a pas ne se joue pas, et le dit. Le niveau exigé par la règle, s'il y en a un, reste une condition de la fiche.

### 12.12 Le temps long

- **Une longue absence** : chaque fonction se rattrape à la saison (§12.8). Un an, quatre comptes par fonction.
- **Vieillir** : l'âge et la longévité de l'espèce (V4-41) valent pour le personnage. Une charge à vie se quitte par la mort ou l'abdication.
- **Mourir** : la relève (ADR 0130) reçoit ce que la coutume du lieu lui donne (§12.3). Les biens et les dettes passent ; une charge élue ne passe pas ; une charge de naissance passe selon la loi de succession ; une compagnie choisit qui la mène. Ce qui est contesté devient une intrigue.

### 12.13 Les faits nouveaux

Quatre genres s'ajoutent, à la fin, aux faits qui pèsent (`sim/faits.ts`). Sous leur seuil, le monde ne s'en aperçoit pas, comme pour les autres.

| Genre | Quand | Seuil pour remonter à l'histoire |
|---|---|---|
| `fonction_prise` | le personnage acquiert une fonction | à partir d'une charge de ville |
| `fonction_perdue` | il la cède, la perd, en est chassé | de même |
| `decision_publique` | une loi, un édit, un impôt, un pacte pris par lui | toujours : c'est la même écriture que pour un PNJ au pouvoir |
| `fondation` | un corps, une école, un culte, un comptoir, un refuge, un hameau | à partir de trois villes touchées, ou d'un statut donné par la loi |

Une décision de gestion à petite échelle (un prix, un renvoi) n'est pas un fait qui pèse : elle vit dans les comptes de la fonction.

### 12.14 Ce que le personnage peut faire, conception par conception

| Conception | Ce que le personnage peut y faire |
|---|---|
| §1 les coutumes | suivre ou heurter une pratique et en être jugé ; adopter une coutume ; en porter une ailleurs. Il ne change pas les valeurs d'un peuple seul : elles dérivent par les faits |
| §2 le pouvoir | appartenir, voter, faire campagne, tenir une charge, contester, régner (§12.5, §12.7) |
| §3 les pactes | siéger dans une ligue, négocier un pacte s'il règne, mener un corps |
| §4 la parenté | épouser, adopter, hériter, mener une maison, arranger une union |
| §5 le travail | exercer, être reçu, employer, posséder la terre ou l'atelier, prêter et emprunter |
| §6 l'envers | y entrer cran par cran, y tenir un commerce, fonder un refuge, dénoncer |
| §7 l'impôt et les armes | payer, frauder, percevoir, lever, commander ; régnant, fixer l'impôt et la dépense |
| §8 le savoir | apprendre, enseigner, tenir une école, rapporter un savoir d'une ruine |
| §9 la parole | lancer un bruit, tenir une voix, censurer s'il gouverne |
| §10 le logement | louer, acheter, loger quelqu'un, être propriétaire |
| §11 la guilde | s'inscrire, monter, mener une compagnie, tenir un comptoir, siéger |
| les donjons (`specs/histoire-du-monde.md` §32) | explorer, s'y établir : un lieu vidé peut devenir un bien ou un refuge |
| le fil de vie (`specs/vie-du-monde.md` §20) | aider, ruiner, employer, loger : il est la première cause dans la vie des gens qu'il croise |
| les personnes qui pèsent (§33 de l'histoire) | tenir un siège : les décisions lui sont posées |

### 12.15 À l'écran

**Rien n'apparaît tant qu'on ne tient rien.** Un volet « Mes charges » liste ce que le personnage tient ; chaque ligne ouvre l'écran de sa fonction.

Trois esquisses du volet :

**A. Une liste de cartes, une par fonction** (recommandée) : le nom, qui la tient pour vous, le solde de la dernière saison, un signe si quelque chose attend une décision.

```
Mes charges
┌──────────────────────────────────────────────┐
│ La maison du Gué, Brumeval        propriété  │
│ louée à Odile · + 12 po la saison            │
├──────────────────────────────────────────────┤
│ L'atelier de teinture               affaire  │
│ confié à Maëre (tenir) · − 4 po  · à voir    │
├──────────────────────────────────────────────┤
│ Échevin de Brumeval                  charge  │
│ deux ans encore · une loi en débat           │
└──────────────────────────────────────────────┘
```

**B. Un tableau de comptes**, une ligne par fonction, une colonne par saison : plus dense, moins lisible à 1388 × 794.

**C. Sur la carte** : chaque fonction épinglée à son lieu. Parlant pour un domaine étendu, lourd pour une seule échoppe.

Trois esquisses de l'écran de gouvernement : **le tableau** (recommandé : une ligne par levier, une colonne par groupe, l'effet attendu dans la case ; c'est la seule forme qui rend aussi bien un atelier de six personnes qu'un État de huit groupes) ; **le graphe** (leviers reliés aux groupes, lisible à l'échelle de l'État, vide à celle d'une maison) ; **le conseil** (des personnes qui portent chacune un dossier : la plus incarnée, mais elle demande des personnes à chaque échelle).

```
Brumeval · échevinage            trésor : 1,4 an    crises : la route du nord
                               guilde   métiers  temple  journaliers
En vigueur
  péage aux portes              +        −        ·        −
  secours du temple             ·        ·        +        +
On peut prendre
  plafond des gages             +        +        ·        − −   (grief attendu : moyen)
  ouvrir les greniers           −        ·        +        + +   (coûte 0,2 an de trésor)
Il faut 4 voix sur 7 · acquises : 3 · la guilde peut bloquer
```

Chaque chiffre affiché sort du compte du moteur ; l'écran ne calcule rien. Une mécanique prend l'une des sept formes de `specs/grammaire-des-mecaniques.md`. Le MJ humain a le même écran en lecture pour suivre ce que décident les PNJ au pouvoir, et peut donner ou retirer une fonction à la main.

**Précisions (V4-299).** `src/core/fonctions/charges.ts`, `services/charges.ts`, `VoletCharges.tsx`. Le solde montré est celui de la saison en cours si rien n'arrive, et non de la dernière, qui n'est pas gardée ; il se fait sans incident et sur une autre graine que la vraie, pour ne rien annoncer. Un seul écran sert les sept genres. Ce qui s'offre (à vendre, embaucher, briguer) reste dans « Ta réputation ».

### 12.16 Deux exemples, de bout en bout

**Posséder.** À Brumeval, ville `merchant`, les murs sont aux maisons (`houses`) et se vendent. Le personnage, reçu habitant après un an, achète une maison du quartier du marché : quinze ans de loyer. Il y loge (son train de vie baisse du loyer), puis la loue à Odile en partant. Il la confie à Maëre, consigne `hold`. Deux saisons plus tard, la disette : Odile ne paie plus. Maëre, loyale, attend une saison puis écrit. Au retour, le compte dit : deux loyers perçus, un dû, l'entretien payé. Le personnage remet la dette ; Odile s'en souvient. S'il meurt au loin, la maison va, selon la coutume de Brumeval (`partition`), à sa relève et à son conjoint, par parts.

**Tenir une charge.** Brumeval élit ses échevins (`selection` : l'élection ; `voice` : qui possède). Propriétaire, le personnage a voix et peut se présenter. Il parle aux métiers (un test), promet d'ouvrir les greniers, obtient l'appui du temple. Le vote se calcule : le temple et les journaliers n'ont pas voix, les métiers le suivent, la guilde non ; il passe de peu. Échevin, il propose d'ouvrir les greniers : il lui manque une voix, la guilde bloque. Il la gagne en renonçant au plafond des gages. La promesse est tenue : sa légitimité monte. Parti à l'aventure une saison sans délégué, il trouve au retour sa charge déclarée vacante.

### 12.17 Ce qu'on prend aux jeux, le poids, le code, les sources

**Aux jeux** (de mémoire) : à Democracy 4, la lisibilité d'un écran où chaque levier montre qui il fâche (on en laisse les coefficients, que l'auteur juge biaisés) ; à Crusader Kings 3, le domaine, le conseil, déléguer ; à Mount and Blade, les ateliers, les fiefs, la compagnie ; à Suzerain, gouverner par décisions qui engagent ; à Recettear et Moonlighter, l'échoppe ; à Fable 2 et 3, acheter des maisons puis régner. On laisse la gestion obligatoire : ici, qui ne s'en occupe pas n'est pas puni, il laisse faire quelqu'un.

- **Le réglage** : aucun. Tenir une fonction est un choix de la personne qui joue, pas un réglage de monde.
- **Le poids.** Avec la partie : ce que le personnage tient et ce qu'il a décidé, quelques centaines d'octets par fonction. Rien pour les PNJ. Le temps par saison **n'a pas été mesuré** : V4-293 vise moins d'une milliseconde pour vingt fonctions.
- **Aucune couche nouvelle.** Ce qui change l'histoire (un PNJ au pouvoir qui choisit, V4-298 ; les rivaux, V4-301) attend le banc V4-262.
- **Le code** : V4-293 (le registre), V4-294 (posséder), V4-295 (l'affaire), V4-296 (les personnes employées), V4-297 (déléguer), V4-298 (gouverner), V4-299 et V4-300 (les écrans), V4-301 (les PNJ gèrent). Chacun renvoie à sa sous-section.
- **Les sources.** Les jeux sont cités de mémoire. Les parts, délais et seuils (entretien, déclin, détournement) sont des **choix maison**. Les bastions sont cités sans aucun chiffre de leur règle.
