# Les sociétés

Ce qu'est un peuple, comment il se gouverne, comment on y vit, et ce qui passe par-dessus les États. Cette spec est écrite par les conceptions du thème 14 du backlog V4 (`docs/backlog-v4/14-la-simulation-eprouvee/00-contexte.md`), une section par ticket, au lieu d'allonger `specs/histoire-du-monde.md`. Ce qui existe déjà reste décrit là-bas (§14 les mœurs, §15 les réponses aux crises, §29 l'intime) et dans `specs/vie-du-monde.md` (§18 la loi) : cette spec y renvoie et ne le recopie pas.

**Sommaire.** §0 le glossaire commun · §1 les valeurs et les coutumes (V4-269). Les sections suivantes s'ajoutent à la suite, dans l'ordre de conception du thème.

---

## 0. Le glossaire commun

Toutes les conceptions du thème emploient ces mots dans ce sens, et n'en posent pas d'autres pour la même chose. Une conception qui a besoin d'un mot nouveau l'ajoute ici.

| Mot | Sens | Où il vit aujourd'hui |
|---|---|---|
| **peuple** | Une culture de la carte : des gens qui partagent une langue, une origine et un tirage de départ de leurs valeurs. Un peuple n'est ni une espèce (il en a une ou plusieurs, §22 de l'histoire) ni un État (un État tient des villes de plusieurs peuples). | `monde.peupleIds`, `present.mores` (le départ de chaque peuple) |
| **ville** | L'unité de la simulation : tout ce qui dérive (valeurs, traces, institutions) est gardé par ville. | bloc « Ville », `history_present` |
| **État** | Ce qui tient des villes sous un pouvoir. Il n'a pas de valeurs propres : on lit celles de sa capitale. | `sim/politique.ts` |
| **groupe** | Des gens qui portent un même intérêt à l'intérieur d'une société : un intérêt, des membres, un poids. Classes, institutions, cultes, clans, bandes, corps de plusieurs villes sont des groupes au même sens. **V4-276 pose ce sens en détail** ; ici le mot ne sert qu'à dire qui juge. | `worldgen/societe.ts`, §27 de l'histoire |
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
| **loi**, **droit**, **régime** | Posés par V4-276 (§2 de cette spec, à venir). Jusque-là : la loi est celle de `loi.ts`, le régime celui de `regime.ts`. | |
| **pacte**, **corps** | Posés par V4-278 (à venir) : un accord nommé entre États ; un groupe qui n'est d'aucun État. | |

Trois règles de vocabulaire :
- **Mœurs** reste le mot de l'interface et du récit pour dire les valeurs d'une ville en une phrase (`phraseDesMoeurs`). Dans le code et les specs, on dit *valeur*.
- **Culture** ne désigne rien de précis ici : on dit *peuple* pour les gens, *formes culturelles* pour ce qu'ils font.
- Un identifiant est en anglais (`modesty`, `public_nudity`) ; son libellé français vit dans `src/i18n/`.

---

## 1. Les valeurs et les coutumes (V4-269)

*Conception du 30 décembre 2026, ADR 0199 (proposée). Code : V4-270 (la simulation), V4-271 (le jeu), V4-272 (le tirage de départ). Les trois listes (§1.2, §1.4, §1.8) attendent la validation de l'auteur.*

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

Le nom qu'on donne à une société quand quelques valeurs et jugements passent ensemble un seuil. Déduit, jamais gardé ; calculé pour une ville, et pour un État sur sa capitale. Au plus deux portraits par ville, les plus nets d'abord. Les seuils sont exigeants exprès : le banc de V4-270 demande au moins un portrait par monde, et aucun porté par plus d'un tiers des États.

Liste à valider par l'auteur. « Haut » veut dire au moins 0,5 ; « bas », au plus −0,5.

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

**Un réglage du monde**, `langues` (§1.14) :
- *simples* (par défaut) : tout le monde se comprend, comme aujourd'hui ; les langues ne font que colorer les noms et le récit.
- *par peuple* : le personnage parle la langue de son peuple d'origine, la langue de commerce de sa région de départ, et une langue de plus par langue de règles de sa fiche, à choisir parmi celles du monde. Les langues de règles liées à une espèce (l'elfique, le nain) deviennent des langues savantes, attachées au peuple le plus ancien de cette espèce.

Ce qu'une langue qu'on ne parle pas coûte en ville, en réglage *par peuple* : le désavantage aux actions Influence et à qui « demande » quoi que ce soit, des prix du premier abord (pas de marchandage), les nouvelles et les coutumes apprises à moitié ; une langue fille ou la langue de commerce lèvent le désavantage sans tout rendre. Un interprète se loue (gages, V4-97). Apprendre une langue prend du temps de repos, d'autant moins qu'elle est parente d'une langue connue (choix maison : le SRD n'en dit rien). La pratique `foreign_tongue` dit ce que la ville pense d'entendre une autre langue chez elle.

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
| `langues` | *simples* · *par peuple* (§1.10) | *simples* |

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
