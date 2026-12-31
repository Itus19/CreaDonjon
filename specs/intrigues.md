# Spécification — Les intrigues et la destinée

**Statut :** acceptée le 29 novembre 2026 (V3.2-107, ADR 0127). Tickets : `docs/backlog-v3.2/13-intrigues/` (V3.2-107 à 115). Les §12 à §20 (les intrigues qui s'enchaînent, V4-234, ADR 0184) sont acceptés le 22 décembre 2026 ; tickets : `docs/backlog-v4/12-les-intrigues-qui-s-enchainent/` (V4-235 à 241).
**À lire avec :** `specs/vie-du-monde.md` (§6.1 réserve la place des intrigues, §7 les événements), `specs/generation-du-monde.md` §9 (la chronique), `specs/psyche-pnj.md` (pôles, aspirations), ADR 0104, 0115, 0117, 0118, 0122.

---

## 0. Pourquoi

En solo, une quête ne naît aujourd'hui que si l'IA en invente une dans le récit (V3.2-94). Elle ne doit rien à la chronique, rien aux envies des PNJ, et elle disparaît si personne ne la prend. L'auteur veut des intrigues qui donnent lieu à des quêtes, avec de la profondeur, sans excès, et deux réglages : combien d'intrigues, et à quel point le personnage a une destinée.

La place existe : `specs/vie-du-monde.md` §6.1 retient « des intrigues à plusieurs étapes, avec un avancement par semaine, qui éclatent en événement visible », sans les concevoir. Cette spec les conçoit.

## 1. Principes

1. **Une intrigue est une donnée, pas un texte.** Elle naît d'un gabarit écrit à la main ; le moteur la distribue, la fait avancer et la conclut. L'IA la nomme et la raconte (règles 8 et 9, ADR 0104).
2. **Des gens réels, des raisons réelles.** Les rôles sont tenus par des PNJ qui existent, choisis d'après leur motif, leurs relations, leur métier et l'état de leur ville. La variété vient de cette distribution, pas du nombre de gabarits (méthode de Wildermyth).
3. **Le monde n'attend pas.** Une intrigue avance d'une étape par semaine, même loin du personnage, et aboutit si personne ne l'arrête (méthode des manigances de Crusader Kings ; ADR 0115, décision 6).
4. **Une quête est un point de contact.** Le personnage croise une intrigue par un indice ou par une demande d'aide ; la quête qui en naît a des objectifs que le moteur vérifie.
5. **Tout est à graine fixe.** Même monde, même graine, mêmes intrigues : on rejoue, on teste, on ne stocke que ce qui a changé.
6. **Le secret reste au serveur.** Une intrigue est un secret de MJ jusqu'à sa découverte, filtré par `visibility_level` (règles 5, 6, 11).

## 2. Vocabulaire

| Terme | Sens |
|---|---|
| **gabarit** (`IntrigueTemplate`) | La recette d'une intrigue : rôles, conditions, étapes, issues. Écrit à la main, en données |
| **rôle** | Une place à tenir : instigateur, cible, complice, victime, témoin, allié. Chaque rôle a des conditions |
| **motif** | Ce qui pousse une personne, dans une liste fermée (§3) |
| **distribution** (`IntrigueCasting`) | Le résultat du casting : quel PNJ tient quel rôle |
| **étape** | Un pas de l'intrigue : une durée en semaines, des effets bornés, des indices |
| **indice** | Une trace découvrable, posée dans un lieu ou sur une personne (mécanismes de V3.2-81 à 87) |
| **contact** | Le moment où le personnage croise l'intrigue ; il peut ouvrir une quête |
| **dénouement** | La fin : l'intrigue aboutit, échoue ou s'éteint. Il entre dans la frise du monde |
| **fil rouge** | Une intrigue longue, à chapitres, liée au personnage (destinées héroïque et élu·e) |

On n'emploie pas « quête » pour une intrigue : une quête est ce que le personnage accepte, une intrigue est ce que le monde trame.

## 3. Les motifs

Le moteur ne lit pas un texte libre. Le bloc `personality` gagne un champ `motive`, choisi dans une liste fermée, à côté des aspirations en texte libre qui restent pour le récit. Facultatif (`null` par défaut), donc sans changement de version du bloc.

La liste reprend les neuf motifs de Doran et Parberry (analyse de 750 quêtes de jeux, 2011) et en ajoute quatre qu'un monde médiéval-fantastique réclame :

| Clé | Libellé | Pousse à |
|---|---|---|
| `knowledge` | savoir | découvrir, espionner, voler un secret |
| `comfort` | confort | s'enrichir sans risque, écarter un gêneur |
| `reputation` | réputation | humilier un rival, se faire un nom |
| `serenity` | sérénité | faire taire une menace, fuir |
| `protection` | protection | défendre un proche, un lieu |
| `conquest` | conquête | prendre le pouvoir, renverser |
| `wealth` | richesse | voler, escroquer, faire chanter |
| `ability` | puissance | acquérir une force, un pouvoir magique |
| `equipment` | possession | obtenir un objet précis |
| `revenge` | vengeance | punir un tort, ancien ou récent |
| `faith` | foi | servir un dieu, un culte, convertir |
| `love` | amour | conquérir ou garder quelqu'un |
| `duty` | devoir | obéir, servir un maître ou une cause |

Les PNJ de fond tirent leur motif à graine fixe, comme leurs pôles ; le questionnaire (V3.2-36) peut le fixer.

## 4. Le gabarit

Un gabarit (`src/core/intrigues/template.ts`) déclare :

- **une clé et un libellé** ;
- **des motifs d'instigateur** possibles ;
- **des conditions de ville** sur les agrégats du régime (`specs/vie-du-monde.md` §6) : « légitimité sous −30 ». Tant que V3.2-33 n'existe pas, un agrégat absent vaut 0 ;
- **des rôles**, dans l'ordre du casting. Chaque rôle a un genre (`instigator`, `target`, `accomplice`, `victim`, `witness`, `ally`), des conditions, et peut être facultatif ou ouvert au personnage joué ;
- **trois à cinq étapes**, chacune avec une durée (de *n* à *m* semaines), des indices et des effets ;
- **des issues** : ce que font l'aboutissement et l'échec.

### 4.1 Les conditions

Un petit langage fermé, lu par du code, jamais interprété (règle 7). Un rôle ne peut citer qu'un rôle distribué avant lui.

| Condition | Vraie quand |
|---|---|
| `motive` | le motif de la personne est dans la liste |
| `archetype` | son archétype de vie (V3.2-29) est dans la liste |
| `pole` | un de ses pôles de psyché est entre deux bornes |
| `relation` | une relation du wiki (`RELATION_TYPES`) la lie à un rôle déjà distribué, dans un sens donné |
| `no_relation` | aucune relation de ces types ne la lie à ce rôle |
| `same_site` / `other_site` | elle vit dans la même ville que ce rôle, ou dans une autre |

Les conditions ajoutées depuis sont au §18.1.

### 4.2 Les effets

Une liste fermée, appliquée par le moteur (V3.2-109) par les chemins existants : attitude d'un rôle envers un autre (`applyDelta`), agrégat du régime de la ville, état d'une personne (`dead`, `missing`, `imprisoned`, `ruined`, `fled`), relation ajoutée entre deux rôles. Une mort ou un changement durable d'un PNJ du wiki passe par l'onglet « Changements » (ADR 0114). Chaque effet est borné et amorti (`specs/vie-du-monde.md` §7.4).

## 5. La distribution des rôles

`castIntrigue(gabarit, vivier, graine, options)` est une fonction pure :

- **le vivier** est ce que le serveur sait d'une ville au moment du casting : ses habitants avec leur motif, leur archétype, leurs pôles, leurs relations, et ses agrégats ;
- les rôles sont distribués dans l'ordre ; pour chacun, les candidats sont ceux qui remplissent ses conditions, mélangés à graine fixe ; une recherche avec retour arrière trouve la première distribution complète, dans une limite de pas ;
- une même personne ne tient qu'un rôle par intrigue ; une personne déjà instigatrice d'une intrigue active est écartée des rôles d'instigateur ;
- le personnage joué n'entre que dans un rôle ouvert au personnage, et seulement si la destinée le permet (§7) ;
- un gabarit dont un rôle obligatoire ne trouve personne n'est pas retenu.

`chooseIntrigue(gabarits, vivier, graine, options)` distribue chaque gabarit et en tire un parmi ceux qui ont trouvé preneur, selon leur poids.

## 6. La vie d'une intrigue

1. **Germination** : au rattrapage hebdomadaire d'une ville (V3.2-35), s'il y a moins d'intrigues actives que la cible (§7), le moteur en fait naître une.
2. **Habillage** : l'IA reçoit le gabarit distribué et rend un nom, une phrase et le libellé des indices, en sortie structurée, validée contre le casting (V3.2-111). Sans réponse valable, les libellés du gabarit servent.
3. **Avancement** : chaque semaine, l'étape suivante s'applique si ses conditions tiennent encore ; sinon l'intrigue échoue ou attend. Ses indices se posent : sur une personne, ou dans le logis ou le travail d'une personne connue. Un indice dont le lieu n'a pas de page attend dans l'intrigue et se pose quand le personnage arrive dans un lieu qui lui convient ; il ne se dévoile jamais hors de portée des sens (V3.2-121, décision de l'auteur du 29 novembre).
4. **Contact** : le personnage découvre un indice, ou un PNJ du casting vient lui demander de l'aide ; le moteur ouvre une offre de quête liée (V3.2-112).
5. **Dénouement** : contrecarrée, elle échoue ; aidée, elle aboutit plus tôt ; ignorée, elle aboutit à son terme. L'issue entre dans la frise du monde, réservée au MJ tant qu'elle n'est pas découverte.

## 7. Les réglages

Deux réglages de partie, au lancement (V3.2-91) et en cours de route (V3.2-105). Un changement vaut pour l'avenir et ne supprime aucune intrigue en cours.

**Densité d'intrigues** : la cible d'intrigues actives par ville moyenne, modulée par la taille et le régime de chaque ville.

| Niveau | Cible | Temps mort après un dénouement |
|---|---|---|
| `calm` (paisible) | 0 à 1 | long |
| `ordinary` (ordinaire, défaut) | 1 à 2 | moyen |
| `turbulent` (tumultueuse) | 2 à 4 | court |

**Destinée** : à quel point le monde tourne autour du personnage. Elle ne touche jamais aux dés.

| Niveau | Effet |
|---|---|
| `anonymous` (anonyme) | aucun rôle pour le personnage ; il ne croise que ce qu'il cherche |
| `notable` (remarquable, défaut) | rôles secondaires ouverts au personnage (témoin, allié, cible d'une petite intrigue) |
| `heroic` (héroïque) | un fil rouge tiré de la chronique, ses chapitres s'ouvrent avec les niveaux |
| `chosen` (élu·e) | fil rouge, et une prophétie ou une marque que certains PNJ connaissent |

**Le fil rouge (V3.2-114).** Il se tire une fois, d'un fait de la chronique (une guerre, une fin de règne), et se garde dans la scène de la partie (secret du MJ). Ses cinq chapitres s'ouvrent aux niveaux 1, 4, 8, 12 et 16, un à la fois : le suivant attend que le précédent soit fini.
- Un chapitre est une **intrigue du catalogue** où le personnage tient un rôle (le destin l'y place : les conditions de ce rôle ne s'appliquent pas à lui), sur le cycle ordinaire : indices, contact, dénouement.
- Son instigateur est **l'ennemi du fil** : celui du premier chapitre, qui revient mener les suivants quand il vit dans la ville ; sinon quelqu'un d'ici mène le chapitre.
- **Les enjeux montent** : les gabarits sont rangés par gravité (morts, disparitions, prisons, secousses du régime) en trois bandes, parcourues de la plus légère à la plus lourde. La quête qui en naît est « sérieuse » au début, « grande » ensuite.
- L'IA habille le chapitre en le reliant au fait de la chronique (encadré comme donnée, règle 10).
- En élu·e, l'instigateur et les alliés de chaque chapitre connaissent la prophétie (savoir des PNJ, ADR 0122).
- Un chapitre s'ouvre au passage d'une semaine pendant un tour, dans la ville où se trouve le personnage.

**Les rancunes de la chronique (V3.2-115).** Le tamis (`siftGrudges`) cherche dans la frise une maison renversée dont la lignée vit en exil pendant que l'usurpatrice règne encore. La ville d'exil gagne alors deux notables liés par une haine (une personne de la lignée déchue, un·e émissaire de la maison au pouvoir), que les gabarits distribuent comme les autres.

## 8. Ce que voient le joueur et l'IA

- **Le joueur** ne voit une intrigue que par ce qu'il en découvre : indices, témoignages, la quête qui en naît. La page de l'intrigue est réservée au MJ.
- **L'IA de narration** reçoit les intrigues que le personnage a touchées, et, encadrée à part avec la consigne de ne jamais la dire, l'étape secrète des PNJ présents (ADR 0117, règle 11).
- **Une quête proposée par l'IA** peut citer une intrigue par son identifiant, parmi trois au plus.

## 9. Ce qui est stocké

Décidé par l'ADR 0127 : une intrigue née devient une **entité du wiki** réservée au MJ, avec un bloc `intrigue` (clé du gabarit, distribution, étape, dates). Rien n'est stocké pour une intrigue qui n'est pas née : le casting se recalcule. Les gabarits sont des données du code (`src/core/intrigues/gabarits.ts`), comme les archétypes de vie ; un monde pourra en ajouter plus tard, en données.

## 10. Ce qui existe déjà

| Brique | Où |
|---|---|
| Graines et tirages | `deriveSeed` (`src/core/worldgen/seed.ts`), `SeededRng` (`src/core/dice/rng.ts`) |
| Archétypes de vie | `src/core/worldgen/archetypes.ts` |
| Pôles, aspirations, amortissement | bloc `personality`, `src/core/psyche/` |
| Relations | `RELATION_TYPES` (`src/core/relations/inverses.ts`) |
| Indices et découvertes | V3.2-81 à 87, `src/core/rules/discovery.ts`, `concealedMarks.ts` |
| Savoir des PNJ | `src/core/rules/npcKnowledge.ts` (ADR 0122) |
| Chronique, frise | `src/core/worldgen/history/`, `world_timeline` (ADR 0048) |
| Quêtes | bloc `quest`, V3.2-94 et 95 |

## 11. Questions ouvertes

| Question | Recommandation |
|---|---|
| Une intrigue peut-elle s'étendre sur deux villes ? | oui par ses rôles (`other_site`), mais elle germe et avance dans une seule ville |
| Le MJ humain voit-il les intrigues ? | oui, comme tout secret de MJ, et peut en lancer une à la main depuis un gabarit |
| Les quêtes libres de l'IA restent-elles ? | oui, pour les petites courses : une quête libre est ramenée à « modeste » ; une quête « sérieuse » ou « grande » naît d'une intrigue ou du fil rouge. Tranché par l'auteur le 29 novembre 2026. Depuis V4-24, le moteur les tire de ses tables, toujours modestes |
| Un gabarit par culture ? | un catalogue commun d'abord (règle des trois) |

---

## 12. Le tort : ce qui relie deux histoires (V4-234, ADR 0184)

Les §1 à §11 décrivent une intrigue seule. Les §12 à §19 disent comment une histoire devient la cause de la suivante. Règle de lecture pour tous les chiffres qui suivent : **une formule est un point de départ, une cible de réglage est un engagement** (même convention que `specs/histoire-du-monde.md` §12).

### 12.1 La donnée

Un **tort** (`Wrong`, `src/core/intrigues/wrongs.ts`) est un fait daté : quelqu'un a subi quelque chose de quelqu'un. Le moteur seul l'écrit, d'après ses propres faits (règle 9, ADR 0148) ; le récit n'en crée jamais.

| Champ | Sens |
|---|---|
| `id` | Stable : `wrong:<semaine>:<victime>:<nature>` |
| `kind` | La nature, liste fermée (§12.2) |
| `gravity` | `notable`, `marquant` ou `legendaire` (les mots des hauts faits, `DEED_GRAVITIES`). Un fait `mineur` n'écrit pas de tort |
| `week`, `siteId` | La semaine de jeu (l'horloge des intrigues) et la ville de la victime. Un tort ancien, venu de l'histoire, porte aussi `year` |
| `victimId`, `victimHouseId?` | Qui l'a subi, et sa maison quand elle en a une (§16) |
| `authorId` | Une personne, le personnage, ou `null` quand personne n'en est l'auteur (une menace : `threatId`) |
| `knownBy` | **Qui sait qui est l'auteur** : douze identifiants au plus. Que le tort a eu lieu, tous les porteurs le savent ; *qui* l'a commis, seulement ceux-là |
| `cause` | D'où il vient : `intrigue`, `deed` (un haut fait, `pc_deeds`), `city_event`, `combat`, `history`, `threat`, avec l'identifiant ; et `wrongId` quand il répond à un autre tort |
| `rank` | Sa place dans la chaîne : 0 sans tort en cause, sinon le rang de sa cause plus un |
| `status` | `live`, `repaired`, `avenged`, `faded` (usé), `orphaned` (auteur mort par une autre cause) |
| `answers` | Les réponses déjà données, quatre au plus : porteur, réponse, intrigue née, semaine |

`knownBy` est la **seule** source que lit l'enchaînement. Pour un acte du personnage, il se remplit à l'écriture d'après les témoins du haut fait ; le savoir des PNJ (`npc_knowledge`, ADR 0122) continue d'être écrit par ses chemins, pour le récit et la réputation.

### 12.2 Les natures et ce qui les écrit

| Nature | Écrite par |
|---|---|
| `death` | L'état `dead` d'un effet d'intrigue ; un haut fait `meurtre` ; un événement mortel de la ville ; une menace |
| `injury` | Un haut fait `agression` de gravité notable ou plus ; une blessure grave en combat |
| `theft` | Un haut fait `vol` ou `escroquerie` ; un effet d'intrigue |
| `ruin` | L'état `ruined` ; un bien détruit (incendie) |
| `humiliation` | Un haut fait `humiliation` de gravité notable ou plus ; un effet `wrong` |
| `betrayal` | Un haut fait `trahison` ; une quête acceptée puis trahie ; un effet `wrong` |
| `abandonment` | Un effet `wrong` (séduire puis abandonner, laisser un proche) |
| `imprisonment` | L'état `imprisoned` quand quelqu'un l'a voulu (dénonciation, faux témoignage) |
| `dishonor` | Un effet `wrong` (adultère su, calomnie aboutie) |
| `abduction` | L'état `missing` quand quelqu'un l'a voulu |
| `dispossession` | Un effet `wrong` (héritage pris, charge ou terre ôtée) ; une usurpation de l'histoire |
| `broken_oath` | Un effet `wrong` (alliance ou fiançailles rompues, serment renié) |

- **Les effets d'état donnent un tort sans qu'on l'écrive** : `tortDeLEffet(effet, distribution)` lit `dead`, `ruined`, `imprisoned`, `missing` et rend le tort, la victime étant le rôle touché et l'auteur l'instigateur. L'état `fled` n'en donne pas.
- **La gravité** : celle du haut fait pour un acte du personnage ; `marquant` pour un tort né d'un état (une mort, une ruine, une geôle, une disparition) ; `notable` pour un effet `wrong`, sauf si le gabarit en dit une autre ; `legendaire` seulement pour une maison ou un fait de l'histoire.
- **Les autres natures s'écrivent dans le gabarit** par un effet nouveau, `{ kind: "wrong", wrong, victim, author, gravity? }` (§18.1).
- **Les rancunes du tamis de l'histoire** (`siftGrudges`, §7) deviennent des torts anciens : `dispossession`, gravité `legendaire`, `cause.kind = "history"`, portés par la maison déchue.
- **Seuil** : un tort ne s'écrit que si sa victime est une personne à fiche, un notable, ou quelqu'un dont la famille peut se calculer (§16). Un figurant sans graine propre n'en laisse pas.
- **L'auteur d'un état** (V4-235, `tortDeLEffet`) : pour une étape ou la réussite, l'instigateur ; l'instigateur touché par sa propre intrigue n'est pas une victime. À l'échec, seule une mort écrit un tort, et son auteur est la cible ou la victime de l'intrigue (le maître chanteur tué par celui qu'il faisait chanter) : une geôle ou une fuite à l'échec est la justice, pas un tort.
- **`knownBy` d'un tort d'intrigue** : les complices et les témoins distribués, plus la victime vivante, sauf pour une mort, un enlèvement, un vol ou une geôle (elle ne sait pas qui l'a frappée). Jamais l'auteur, qui le sait, jamais le personnage joué.
- **Les événements de la ville** (`events.ts`) n'écrivent pas encore de tort : leurs victimes sont des anonymes sans graine. Ils en écriront quand la famille de n'importe qui pourra se calculer (V4-238). **Un combat** écrit ses torts par ses hauts faits (`pc_deeds`), c'est-à-dire par `tortDuHautFait` (V4-237).
- **Un tort ancien** venu d'une rancune du tamis est daté de la semaine `−52 × (année du présent − année de la rancune)` : la semaine 0 est le début de la partie, et la date reste stable d'un passage à l'autre. Il ne s'écrit que si son poids passe encore 0,2 (moins de cent dix-sept ans pour une dépossession légendaire).

### 12.3 Où il vit

Un bloc `wrongs` sur la page de la ville de la victime, visibilité MJ, à côté du bloc `regime` : `{ __v: 1, live: Wrong[] (40 au plus), past: WrongTrace[] (60 au plus) }`. Un tort éteint passe dans `past` sous une forme courte (identifiant, nature, victime, auteur, cause, semaine de fin), qui suffit à remonter une chaîne. Quand `live` déborde, les plus légers s'éteignent (`faded`).

Aucune migration : un type de bloc s'enregistre au registre (`src/core/schemas/blocks/registry.ts`). Une alliance entre deux villes (§16.3) écrit le tort dans le bloc de la ville de la maison lésée.

### 12.4 Le secret

Un tort est un secret de MJ (règles 5 et 6). Le personnage n'en apprend que ce qu'il découvre : un indice, un témoignage, une rumeur, une confidence. Le narrateur reçoit les torts que le personnage a appris et, à part et encadrée, l'étape secrète des PNJ présents (ADR 0117, règle 11), comme au §8.

### 12.5 L'annulation

Un tort écrit pendant un tour se défait avec ce tour : le bloc `wrongs` est relevé avant l'écriture (`block_before`), l'intrigue née pendant le tour l'est par `entity_created` (`src/core/rules/turnUndo.ts`, V3.2-145). Aucun relevé nouveau.

## 13. Qui porte un tort, et ce qu'il en fait

### 13.1 Les porteurs

`porteursDuTort(tort, liens, semaine)` est une fonction pure, recalculée à chaque lecture (règle 16). Elle rend la victime si elle vit, puis ses proches, triés par poids :

```
poids = G × L × U × 0,7^rang
G (gravité) : notable 1 · marquant 2 · légendaire 3
L (lien)    : la victime 1 · conjoint, parent, enfant 0,9 · loves 0,8 · fratrie 0,7
              friend_of 0,5 · serves, mentor_of 0,4 · même maison ou même faction 0,3
U (usure)   : 0,5 ^ (âge du tort / demi-vie) ; demi-vie : notable 1 an · marquant 10 ans · légendaire 30 ans
```

- Un porteur ne répond qu'au-dessus d'un poids de 0,5. Les trois premiers seulement sont regardés.
- **Un enfant porte un tort et attend** : aucune réponse avant l'âge adulte de son espèce (V4-41 ; sans lui, la table des âges par défaut). Le tort s'use entre-temps : un meurtre se venge encore dix ans après, une gifle non.
- **La transmission** : à la mort d'un porteur, un tort `marquant` ou `legendaire` passe à ses enfants à demi-poids. C'est la seule façon dont un tort traverse une génération.
- Une personne ne mène qu'une réponse à la fois.

### 13.2 Les sept réponses

Liste fermée (`WRONG_ANSWERS`) : `avenge`, `seek_author`, `complain`, `demand_redress`, `blackmail`, `flee`, `nothing`.

- **`seek_author` n'est pas un choix** : c'est le passage obligé d'un porteur qui n'est pas dans `knownBy` (§14).
- **`blackmail` n'est pas une réponse de porteur** : elle vient d'un témoin de `knownBy` qui n'est ni porteur ni complice, de motif `wealth` ou `comfort`, et dont `altruism_selfishness` est sous −20.
- Les cinq autres se notent. `reponseAuTort(porteur, tort, ville, graine)` rend la mieux notée ; la graine (`wrong:answer`, identifiant du tort, identifiant du porteur) ne départage que deux notes à moins de 0,5 l'une de l'autre.

| Réponse | Base | Ce qui la pousse (+1 chacun) | Ce qui la retient (−1 chacun) |
|---|---|---|---|
| `avenge` | 0 | `impulse_prudence` > 30 · `empathy_hardness` < −30 · motif `revenge` · tort `death` ou `dishonor` | légitimité de la ville > 30 · auteur bien plus puissant |
| `complain` | 0 | `authority_independence` > 30 · légitimité > 0 · corruption < 0 | l'auteur est notable et la corruption > 30 · le porteur est hors la loi (`malfrat`) |
| `demand_redress` | 0 | `impulse_prudence` < −30 · motif `wealth` ou `comfort` · tort `theft`, `ruin` ou `injury` | tort `death` chez un porteur de dureté < −30 |
| `flee` | −1 | `curiosity_caution` < −30 · auteur bien plus puissant · emprise de la pègre > 30 quand l'auteur en est | motif `protection` ou `duty` |
| `nothing` | 1 | poids sous 1 · `empathy_hardness` > 30 | poids au-dessus de 2 |

« Bien plus puissant » : l'auteur est notable et le porteur ne l'est pas, ou l'auteur est le personnage et sa renommée dans la ville est `celebre` ou plus (`bandeDeRenommee`).

**La riposte ne dépasse pas le tort.** Le gabarit de suite est choisi dans la bande de la gravité : seul un tort `death` (ou `legendaire`) ouvre un gabarit dont une issue tue. Exception rare, à graine fixe : un porteur dont `impulse_prudence` dépasse 60 monte d'un cran une fois sur cinq (« la colère dépasse le tort »).

**Réglages faits en codant (V4-236, `TABLE_DES_REPONSES`, `src/core/intrigues/germination.ts`).** Trois écarts de la table ci-dessus, pour tenir les cibles qui suivent : `nothing` est retenue au-dessus d'un poids de **1,2** (et non 2 : un tort marquant tout frais pèse 2 pour sa victime, qui restait les bras croisés une fois sur deux) et par un motif `revenge` ou `reputation` ; `avenge` est aussi retenue par la prudence (`impulse_prudence` < −30) et l'empathie (`empathy_hardness` > 30), sans quoi deux psychés opposées se vengeaient autant l'une que l'autre. On ne redemande pas ce qu'on vous a refusé : une réponse qui a échoué n'est plus offerte au même porteur pour le même tort. Une riposte prend la gravité du tort auquel elle répond (ni plus, ni moins). Un tort a quatre réponses au plus ; après, il ne fait plus rien naître. « Notable », pour la puissance d'un auteur : noble, marchand établi, prêtre (`ARCHETYPES_NOTABLES`).

**Cibles de réglage**, sur le vivier d'essai et cent graines : entre 35 et 50 % des torts notables ne donnent rien ou la fuite ; entre 10 et 25 % des torts marquants ; la vengeance ne dépasse pas 30 % des réponses aux torts marquants ; deux porteurs de psyché opposée répondent différemment au même tort dans plus de huit cas sur dix.

### 13.3 Ce que devient un tort

| Statut | Quand |
|---|---|
| `repaired` | Une réparation a été acceptée (le prix payé, l'aveu reçu par un porteur de `mercy_justice` < -30 (côté miséricorde), le bien rendu) |
| `avenged` | La réponse a abouti. Elle écrit à son tour un tort, de rang supérieur, dans l'autre sens |
| `orphaned` | L'auteur est mort d'autre chose : le poids tombe au tiers. Un tort `legendaire` se reporte sur la maison de l'auteur (§16.3) |
| `faded` | Le poids du premier porteur est passé sous 0,2, ou le bloc a débordé |

## 14. L'auteur inconnu : la recherche

Un porteur qui ne connaît pas l'auteur ne peut ni se venger ni se plaindre de lui. L'intrigue de suite commence alors par une **phase de recherche**, qui n'est pas un gabarit à part : c'est une première étape posée devant celles du gabarit (`seekStage`), et `IntrigueState` gagne `wrongId` et `seeking` (facultatifs, sans changer `__v`).

Chaque semaine, `chanceDeTrouver(tort, chercheur, ville)` :

```
p = 0,10
  + 0,15 × témoins qui savent (trois au plus, hors complices)
  + 0,20 si un indice a été laissé (une arme, un objet reconnaissable)
  + 0,20 × portée de la rumeur dans la ville (porteeDansLaVille, pour un acte du personnage)
bornée de 0,05 à 0,80 ; × 1,5 si le chercheur est garde, ou a payé quelqu'un pour chercher
```

- **Trouvé** : le chercheur entre dans `knownBy`, et la réponse se choisit (§13.2).
- **Un innocent désigné** : quand la piste passe par la rumeur et que la version entendue est déformée en `mauvais_coupable` ou `mobile_invente` (`src/core/reputation/rumeur.ts`), le chercheur croit tenir quelqu'un d'autre, ou prête à l'auteur un commanditaire. La réponse vise alors la mauvaise personne, et son issue écrit un tort bien réel.
- **Abandon** : douze semaines sans trouver. La réponse devient `nothing` ; le tort reste vivant et s'use. Il se rouvre si quelqu'un de nouveau entre dans `knownBy` : un maître chanteur qui parle, un aveu, un témoin qui revient.
- Les indices de la recherche sont des indices ordinaires (V3.2-81 à 87) : le personnage peut aider le chercheur, ou le devancer.

## 15. Le personnage à l'origine d'une intrigue (V4-237)

### 15.1 Ses actes écrivent des torts

Toujours d'après un fait du moteur, jamais d'après le récit : un haut fait (`pc_deeds`), une quête trahie, un bien détruit. `tortDuHautFait(hautFait, témoins)` réemploie les natures de `src/core/reputation/natures.ts` (table du §12.2) ; les natures favorables (`sauvetage`, `charite`…) n'en écrivent pas. Les gestes que le moteur lit sur la phrase (V4-23) comptent comme les autres. Une ancienne ligne proposée par le récit (`set_deed`) aussi : c'est le moteur qui l'avait jugée.

`knownBy` à l'écriture : les témoins à fiche du haut fait, si `named` est vrai ou s'ils connaissaient déjà le personnage. Des témoins anonymes n'y entrent pas, mais comptent dans la recherche (§14). Sans témoin ni indice, l'auteur est inconnu de tous.

### 15.2 Une conséquence n'est pas une destinée

Le §5 dit que le personnage n'entre dans un rôle que si la destinée le permet. **Cette règle ne vaut que pour les intrigues tirées au sort.** Une intrigue née d'un tort dont le personnage est l'auteur le prend pour cible à tous les niveaux de destinée, `anonymous` compris : `CastOptions` gagne `consequenceOf` (le tort), qui place le personnage dans le rôle de cible sans lire `playerMayTakeRoles`. La destinée règle ce que le monde offre au personnage ; elle ne l'abrite pas de ce qu'il a fait.

Si la victime n'a pas de proche connu, sa famille se matérialise à ce moment (§16.2).

### 15.3 Comment l'histoire vient à lui

L'intrigue de suite a des étapes d'approche, chacune un fait du moteur donné à raconter, avec sa phrase par défaut pour jouer sans IA (V4-225) :

| Étape | Ce que le personnage peut en percevoir |
|---|---|
| On pose des questions | Un présent lui dit qu'on le cherche ; une rumeur |
| On le suit | Un test de Perception passive, décidé par le moteur |
| La réponse | Selon §13.2 : un proche le confronte, lui demande réparation, le dénonce (V4-47), offre une prime, ou lui tend une embuscade |

Ces étapes sont des événements de scène imposés par l'intrigue : elles ne passent pas par le débit du tamis du présent (§19.1).

### 15.4 Ce qu'il peut répondre

| Geste | Effet |
|---|---|
| Réparer | Le prix se calcule : le train de vie de la victime (V4-97) sur une durée fixée par la gravité (un mois, un an, dix ans). Accepté d'après la psyché du porteur ; le tort devient `repaired` |
| Avouer | Le porteur entre dans `knownBy` ; un porteur de `mercy_justice` < -30 (côté miséricorde) peut s'en tenir là, un autre choisit sa réponse en sachant |
| Mentir | Un jet que le moteur choisit (Tromperie contre Perspicacité) ; réussi, la recherche repart de zéro avec un malus |
| Fuir la ville | L'intrigue attend. Une prime voyage comme une rumeur (`specs/reputation.md` §3.2) ; aucune poursuite de ville en ville pour l'instant |
| Tuer le vengeur | Un nouveau tort `death`, de rang supérieur, porté par ceux qui restent |

Le vengeur devient une personne suivie : sa page, sa psyché, ses relations. La table de prix de la réparation est une donnée du noyau que l'auteur valide (règle 8) ; aucun chiffre ne vient de l'IA.

### 15.5 Ce que le code a fixé (V4-237, 23 décembre 2026)

Le noyau vit dans `src/core/intrigues/personnage.ts` (le tort du haut fait, la rumeur, le prix) et `src/core/intrigues/approche.ts` (les étapes d'approche, la face, les réponses) ; le serveur dans `consignerLesTortsDuPersonnage` (`intrigues.ts`) et `repondreALaConfrontation` (`confrontation.ts`).

- **Natures.** `meurtre` et `victoire` → `death`, `agression` → `injury`, `vol` et `escroquerie` → `theft`, `trahison` → `betrayal`, `humiliation` → `humiliation`. Un haut fait `mineur`, sans victime ou faux n'écrit rien. La victime vivante d'une blessure, d'une humiliation ou d'une trahison sait qui ; elle ne porte jamais son propre meurtre.
- **Témoins sans nom** (`seenBy`) : + 0,05 par témoin à la chance de trouver, trois au plus ; un indice (`clue`) compte comme un indice de la recherche. La rumeur apporte sa portée ; déformée en « mauvais coupable », elle désigne un innocent, de préférence quelqu'un de passage (voyageur, marchand ambulant, pèlerin, messager, journalier, malfrat). Une rumeur fausse qui accuse le personnage le désigne à tort.
- **Renommée.** La bande de renommée du personnage dans la ville (`specs/reputation.md` §3) entre dans le calcul de puissance du §13.2.
- **Les approches**, par gabarit de suite : `vengeance_de_sang` (on se renseigne : signe ; on l'épie : filature, Perception passive DD 14 ; embuscade : face), `represailles` (préparatifs : signe ; affront : face), `plainte` (plainte et témoins : signes ; jugement : face), `prix_du_sang` (demande : face), `chantage` (lettre : signe ; premier paiement : face). Une filature qu'il ne remarque pas ne se dit pas.
- **La face** arrête l'intrigue : elle ne se dénoue jamais hors de la scène. Le porteur entre dans la scène, la scène retient `confrontation`, et la réponse se lit dans la phrase du tour suivant, par une liste fermée de tournures (`reponseALaFace`), comme le racket des brigands. Une embuscade n'attend pas : le combat s'ouvre, surpris si sa Perception passive est sous 14. Quitter le lieu sans répondre, c'est se dérober ; à la deuxième dérobade, c'est un refus. Absent de la ville, il est attendu : l'étape ne court pas.
- **Les réponses** : payer débite la bourse si le porteur accepte l'argent (une vengeance de sang pour un mort ne s'achète pas auprès d'un porteur dur ou vengeur) ; une bourse trop maigre ne note rien. Avouer suffit devant un porteur clément (`mercy_justice` < -30 (côté miséricorde), à défaut `empathy_hardness` > 30). Mentir : Tromperie contre DD 12 ; réussi, la recherche repart avec un malus (chance divisée par deux). On ne ment pas au maître chanteur. Refuser : la demande échoue (la rancune s'alourdit), l'affront est rendu, le jugement reste pendant (la loi vient avec V4-47), le maître chanteur parle (les porteurs savent). Une issue ne frappe jamais le personnage hors de la scène (ni geôle, ni ruine sur le papier).
- **Le prix de la réparation** : le train de vie de la victime (palier tiré de son archétype, `modeste` par défaut) multiplié par 30 jours (`marquant`), 365 (`grave`) ou 3 650 (`legendaire`). Validé par l'auteur le 24 décembre 2026.
- **Annuler le tour** retire le haut fait par `source_event_id`, remet le bloc `wrongs` par son relevé et la réponse notée sur l'intrigue par `intrigue_before`.
- **La famille de la victime** : une victime sans proche écrit en reçoit un par le calcul de V4-238 (`liensDeFamille`, ancrée sur chaque habitant du vivier), le même pour la même graine ; un proche calculé porte le tort et peut ouvrir la suite. Il prend une page en entrant en jeu, par le chemin des notables, avant de venir au personnage.

## 16. Les familles au présent (V4-238, V4-239)

### 16.1 Ce qui existe, et ce qui s'ajoute

| Existe ou est prévu ailleurs | Ce que ce thème ajoute |
|---|---|
| Les maisons régnantes du passé (`lineages.ts`), leurs usurpations et exils | Les familles de **toute** personne au présent, notables ou non |
| Les règles de succession par peuple (V4-44) | Les querelles qui en naissent à hauteur de personne ; sans V4-44, l'aînesse |
| Les usages du mariage et de l'intime, la situation tirée d'un PNJ (V4-49) | Rien : la famille les lit quand ils existent ; sans eux, une union simple entre adultes. V4-49 est fait : le foyer calculé suit `situationIntimeDe` (`specs/histoire-du-monde.md` §29.4), le gabarit `secret_d_amour` et sa condition `hidden_love` |
| L'hérédité des traits (V4-33) | Rien : l'air de famille la suit quand elle est faite |
| Le bloc de généalogie et les relations écrites à la main | Rien ne les contredit : le wiki l'emporte toujours |

### 16.2 Le calcul

`familleDe(graineDuMonde, ancre, contexte)` est pure et ne stocke rien (ADR 0104).

- **L'ancre** est la personne dont on part. Un membre calculé a un identifiant qui en dérive : `kin:<ancre>:<lien>:<rang>`.
- **Se reconnaître** : avant de calculer, on suit les relations de famille écrites au wiki jusqu'à l'ancre d'origine (la personne de plus petit identifiant du foyer déjà écrit), et l'on calcule depuis elle. Deux membres d'une fratrie calculés séparément partent ainsi de la même ancre et rendent le même foyer.
- **Le foyer** : conjoint (d'après l'âge ; d'après V4-49 quand il existe), parents vivants ou non, fratrie de zéro à cinq, enfants de zéro à six. Les nombres se tirent de la démographie de la ville ; les âges respectent l'espèce (V4-41) : un parent a au moins l'âge adulte de plus que son enfant.
- **La matérialisation** : un membre devient une page quand une intrigue le distribue ou que le personnage le rencontre. Sa relation est alors écrite, et ne change plus ; le calcul la lit ensuite comme une donnée du wiki.
- **Les secrets de famille**, tirés rarement (un foyer sur vingt, une maison de notables sur six) : enfant né hors union, parent caché, branche déshéritée. Secrets de MJ, découvrables par indice.
- **Fixé en codant (V4-238)** :
  - *La projection* : la famille d'un proche calculé est celle de son ancre vue depuis lui. Un membre de la fratrie partage les parents et la fratrie ; un enfant a pour parents l'ancre et son conjoint ; un parent a pour conjoint l'autre parent et pour enfants l'ancre et sa fratrie ; un conjoint partage les enfants. Le reste (son propre conjoint, ses enfants, ses parents à lui) se tire de sa propre graine, `kin:<lui>:…`.
  - *L'ancre d'origine* ne suit que la fratrie écrite (`sibling_of`, `half_sibling_of`) : un parent, un enfant ou un conjoint écrit remplit sa place dans le foyer sans changer d'ancre. Une page matérialisée garde l'ancre de son identifiant `kin:` (`metadata.notable` de son lien `located_in`).
  - *Les nombres* : enfants par couple 3,2 sous mille habitants, 2,8 sous dix mille, 2,3 au-delà ; fratrie et enfants tirés en loi binomiale (cinq et six essais) ; un célibataire a moitié moins d'enfants ; aucune union avant dix-huit ans ; le mariage d'autant plus probable que l'on avance en âge (35 %, 75 %, 85 %). Un notable prend un âge dans les bornes de son libellé (jeune 18-30, mûr 31-55, âgé·e 56-80).
  - *Au vivier* : les proches adultes et vivants entrent au vivier (`familyOnly`) mais ne tiennent un rôle que par un lien ; les mineurs et les morts n'y sont que par leurs relations (ils portent et attendent, ou transmettent). Le frein d'épuisement ne compte pas les proches.
  - *Les événements de la ville* : seul le cambriolage (crime de gravité 2, avec victime et coupable) écrit un tort, un vol `notable` que personne n'a vu commettre. Un incendie, une émeute n'ont pas d'auteur à qui répondre ; le vol à la tire et la rixe sont mineurs.
  - *Le personnage joué* a sa famille calculée, réservée au MJ ; une relation écrite sur sa fiche l'emporte. *La rencontre hors d'une intrigue* (choix de Gab) : un présent interrogé peut parler de ses proches (trois par présent, huit en tout, parmi les absents du témoignage) ; le premier témoignage sur l'un d'eux le matérialise. V4-228 en fera un sujet de conversation.

### 16.3 Les maisons

Un notable noble (`notablesOfCity`) a une **maison** : identifiant, rang dans la maison, héritier ou héritière (l'aîné·e adulte par défaut), une alliance par mariage au moins quand la ville ou une voisine a une autre maison. Dans un siège de pouvoir, la maison se raccorde aux lignées de l'histoire (`Lineages.houses`) ; ailleurs elle se tire de la graine de la ville.

**Fixé en codant (V4-238)** : des nobles écrits parents l'un de l'autre partagent une maison ; une maison prend une lignée de l'histoire qui vit dans la ville (une figure vivante du résumé, ou la maison déchue d'une rancune), sinon `house:<ville>:<n>`. Le rang : le chef 0, l'héritier 1, puis les enfants, la fratrie, le conjoint. Un membre déshérité (secret) n'hérite pas. L'alliance unit un cadet adulte (l'héritier en dernier recours) à celui d'une autre maison de la ville, sinon d'une des trois villes voisines les plus proches (la maison de son premier noble, `house:<ville>:0`, lue seulement quand une maison n'a personne avec qui s'allier) ; elle vaut un conjoint écrit dans le foyer des deux. Une maison noble a toujours un adulte dans sa fratrie ou ses enfants.

Un tort `legendaire` dont la victime a une maison est porté par la maison (lien 0,3 pour chaque membre) : c'est la querelle. Les **déclencheurs** des querelles (V4-239) sont des faits, jamais un dé nu : une mort, un âge atteint, une ruine, une guerre de l'histoire. `declencheursDeMaison(maison, faits, semaine)` rend ceux de la semaine ; chacun ouvre un gabarit de maison (§18.3) s'il trouve preneur.

Une issue qui change qui règne écrit le fait `mort_de_notable` (ADR 0182) : c'est le pas annuel qui installe la succession, jamais l'intrigue.

### 16.4 Les querelles, telles que codées (V4-239, 25 décembre 2026)

`src/core/intrigues/querelles.ts` (déclencheurs, ouverture, issue), `gabaritsDeMaison.ts` (les huit gabarits). Une querelle garde le fait qui l'ouvre dans son bloc `intrigue` : `houseTrigger { houseId, about }` (une personne, une paire de maisons, une guerre). Un même fait n'ouvre pas deux fois le même gabarit.

- **Un fait compte vingt-six semaines** (`FENETRE_D_UN_FAIT`) : une ville pleine d'histoires n'oublie pas une mort. Une mort sans date connue n'ouvre rien.
- **Les morts** viennent des états d'intrigue, des torts `death` (le personnage compris) et de `character.death` sur la fiche d'un membre d'une maison.
- **Qui mène la maison ne se stocke pas** (règle 16) : `regneDe` le relit des morts et des issues des querelles. L'aînesse, sans V4-44 ; des « droits proches » sont un même degré : deux enfants adultes, ou, sans enfant, deux membres de la fratrie. V4-220 n'est pas fait : `mort_de_notable` n'est pas écrit, l'issue s'en tient aux états et aux torts.
- **La succession se juge** quand personne ne l'arrête (`issueDeLaQuerelle`) : le cadet l'emporte à 1/3 − légitimité/300, ± 0,2 par soutien, borné de 0,1 à 0,9. Les autres querelles aboutissent.
- **Aucune issue de querelle ne tue** : c'est la vengeance qu'elle laisse qui peut tuer, sous les freins du §18.2.
- **La borne** (`BORNE_DES_QUERELLES`) : une querelle active par ville, deux dans une ville `turbulent`, **hors de la cible du §7**. L'essai sur une ville de 3 000 personnes a montré que les suites des petits crimes occupent en permanence la cible et la place de plus : comptées avec elles, les querelles ne s'ouvraient jamais.
- **Un enfant caché** se tait tant que son parent vit, sauf la semaine où il atteint dix-huit ans ; mineur à la mort du parent, il attend. Sa page ne dit pas le secret, et aucun lien vers son parent n'est écrit.
- **Un mineur** ne tient aucun rôle qui ne demande pas un âge. Les mineurs, l'enfant caché et les gens d'une maison voisine attendent dans une **réserve** : ils n'entrent au vivier que dans un rôle posé par un fait.
- **L'alliance rompue** : un tort entre les deux maisons, la ruine d'un des siens, ou, vers une maison d'une autre ville, une guerre perdue depuis moins de cinq ans. Une paire ne rompt qu'une fois.
- **L'otage** : une guerre finie depuis moins de vingt ans, gagnée ou blanche, en laisse un par ville, pris dans une maison d'un État d'en face. Les guerres se lisent dans la chronique (`history:war_end`) ; un camp qu'on ne sait pas nommer est passé. La page de l'otage reste rattachée à sa ville d'origine.
- **Deux villes** : le tort s'écrit dans le bloc `wrongs` de la ville de la victime, dans le même lot, et « Annuler ce tour » le défait. Là-bas, son auteur entre au vivier par ce seul tort. Une personne d'une maison voisine reçoit sa page dans sa propre ville.
- **Un tort `legendaire` dont l'auteur meurt** se reporte sur le chef de sa maison (`authorHouseId`, §13.3) au lieu de devenir orphelin.
- **Corrigé de V4-238** : un notable devenu page gardait son nom mais changeait d'âge, donc d'enfants, et sa maison pouvait changer de numéro. L'âge, la famille et la maison suivent désormais l'identifiant stable du notable. Les anniversaires se répartissent dans l'année.

## 17. Les menaces (V4-240)

### 17.1 Ce qui existe, et ce qui s'ajoute

| Prévu ailleurs | Ce que ce ticket ajoute |
|---|---|
| V4-42 : des puissances (dragon, archimage, terre hantée) pèsent sur l'**histoire passée**, par régions et par années | Une menace qui vit **au présent**, par semaines, à hauteur de ville et de personne |
| V4-43 : les lieux d'aventure naissent de l'histoire | La source d'une menace est un de ces lieux quand il existe ; sinon le site du fait qui la cause |
| V4-94 : les contagions | Le genre « fléau » les emploie, sans règle nouvelle |

### 17.2 Le modèle

Un module voisin, `src/core/threats/`, et un bloc `threat` sur une page réservée au MJ (comme une intrigue, ADR 0127). Une menace n'a ni instigateur ni casting : elle a une **source**, un genre, une étape.

| Genre | Cause exigée (un fait réel, avec son identifiant) |
|---|---|
| `risen_dead` (morts qui se relèvent) | Une bataille ou une fosse d'épidémie de l'histoire à moins de deux liens, depuis moins de cent ans |
| `lair` (bête ou monstre installé) | Une ruine ou une terre abandonnée à moins de deux liens |
| `spreading_cult` (culte qui s'étend) | Une intrigue `culte_clandestin` aboutie dans la ville |
| `cursed_place` (lieu maudit) | Un artefact (`artefacts.ts`) ou un massacre de l'histoire |
| `blight` (fléau) | Une épidémie ou une famine en cours dans l'instantané |

**Pas de menace sans cause** : un monde qui n'offre aucune de ces causes n'en voit naître aucune.

- **Quatre étapes**, d'une à six semaines chacune : les signes (bêtes mortes, disparitions, rumeurs), les premières victimes, les routes coupées, le lieu perdu. Elle avance au rattrapage de la ville, comme une intrigue.
- **La ville répond**, selon son régime : une milice (stabilité > 0), une prime (prospérité > 0), l'appel à un temple (un notable `pretre`), la fuite (cohésion < −30), le déni (corruption ou emprise > 30). Une réponse ralentit la menace d'une étape ou ne fait rien ; elle ne la détruit pas.
- **Elle s'arrête à sa source** : détruire la source l'éteint ; tuer ses créatures la fait reculer d'une étape.
- **Ses victimes écrivent des torts** `death` ou `abduction` sans auteur (`threatId`) : leurs proches peuvent demander de l'aide, jamais se venger d'une personne. C'est une source de quêtes, par les indices et les demandes d'aide du §6.
- **Les créatures** viennent des fiches du ruleset, choisies par type et par indice de dangerosité borné par l'étape. Si le ruleset n'a aucune fiche qui convienne, la menace ne naît pas : aucune fiche inventée, aucun chiffre hors des règles (ADR 0104).
- **Le débit** suit la densité d'intrigues : une menace active par ville au plus ; en moyenne une tous les dix ans de jeu par ville (`calm`), tous les quatre ans (`ordinary`), tous les deux ans (`turbulent`), quand une cause existe.
- **Ce qu'elle détruit** revient dans la simulation par les faits qui pèsent : `choc_de_regime`, `reserves_detruites`, `mort_de_notable`. Si un lieu perdu demande un fait que la liste fermée n'a pas, V4-240 s'arrête et le demande.

### 17.3 Les menaces, telles que codées (V4-240, 25 décembre 2026)

- **« Moins de deux liens »** : la ville elle-même ou une voisine directe par la terre. Une ruine hors de la carte tient à la ville la plus proche. Une bataille est une ville prise (`town_taken`) de la chronique.
- **Un massacre** n'existe pas dans la chronique : `cursed_place` ne vient que d'un artefact. L'histoire devra écrire ce fait pour que l'autre cause serve.
- **Une cause ne sert qu'une fois**, pour tout le monde. Le genre se tire d'abord, puis la cause : dix ruines ne noient pas une bataille.
- **Le débit mesuré** sur vingt graines : 9,4 ans (`calm`), 4,3 (`ordinary`), 2,1 (`turbulent`).
- **La réponse** est la plus forte volonté parmi celles dont le seuil est passé. Elle aide 7 fois sur 10 quand elle convient au genre (un temple contre des morts), 4 sur 10 sinon ; fuir et nier n'aident jamais. Aider, c'est ajouter la durée d'une étape.
- **Le régime** paie chaque étape la première fois qu'elle est atteinte (`peak`) : une menace qui recule puis revient ne le ruine pas deux fois. V4-220 n'est pas fait : `reserves_detruites` et `mort_de_notable` ne sont pas écrits, et les victimes sont des habitants calculés, jamais un notable.
- **Le lieu perdu** (`lost`) clôt les étapes, pas la source : elle se détruit encore, et ses créatures restent sur les routes.
- **Les créatures** vont jusqu'à l'indice de dangerosité 1/2, 2, 4 puis 6 selon l'étape, dans le budget de rencontre du niveau du personnage. Le bestiaire ne se lit qu'à une naissance ou à une rencontre ; un genre sans créature d'indice 1/2 ou moins ne naît pas.
- **Sur la route** : le type d'imprévu « menace » n'existe que sur les tronçons terrestres qui touchent la ville ou la source, de plus en plus fréquent jusqu'aux routes coupées. Au campement aussi.
- **À la source** : dans une ruine, les créatures la défendent chaque fois que le personnage y entre. Le combat gagné, avec au moins une créature tuée, la détruit. Une source dans une ville vivante (culte, fléau, fosse) ne se prend pas d'assaut : réussir la quête la détruit.
- **La quête** naît d'un indice découvert, de la demande d'un proche de victime, selon la destinée, ou de la prime affichée. Elle ne nomme ni le genre ni la source ; les indices nomment la source dès la deuxième étape.

## 18. Le langage des gabarits s'étend, et le catalogue double

### 18.1 Ce que le langage gagne

Tout reste une liste fermée, lue par du code (règle 7).

| Ajout | Forme | Sert à |
|---|---|---|
| Condition `kin` | `{ kind: "kin", degrees: [...], to }` ; degrés : `spouse`, `parent`, `child`, `sibling`, `heir`, `house_member` | Les querelles de famille |
| Condition `house` | `{ kind: "house", same: boolean, as }` | Deux maisons face à face |
| Condition `age` | `{ kind: "age", adult: true }` ou des bornes en années (`min`, `max`) | Un tuteur, un héritier trop jeune |
| Champ `opensOn` | `["death", "coming_of_age", "ruin", "wrong", "defeat", "war"]` | Marque un **gabarit de maison** : jamais tiré au sort, un fait l'ouvre (V4-239) |
| Effet `wrong` | `{ kind: "wrong", wrong, victim, author, gravity? }` | Les torts qu'aucun état ne dit (§12.2) |
| Champ `follows` | `{ wrongs: [...], answer }` | Marque un **gabarit de suite** : son instigateur est le porteur, sa cible l'auteur |
| Champ `hard` | `"durs"` | Le gabarit n'est pas tiré quand « thèmes durs » est coupé |
| Condition `absent` (V4-241) | `{ kind: "absent", in: [...] }` : `dead`, `missing`, `imprisoned`, `fled`, `away` (vit ailleurs) | Le prisonnier d'une évasion, la personne dont on prend le nom |
| Condition `knows_wrong_of` (V4-241) | `{ kind: "knows_wrong_of", author }` : dans `knownBy` d'un tort vivant de ce rôle, sans en être la victime | Le témoin gênant |
| Condition `wronged` (V4-241) | `{ kind: "wronged", bearer }` : auteur d'un tort vivant que ce rôle porte, et dont il connaît l'auteur | La cible d'une dette de sang |
| Condition `in_need` (V4-221) | `{ kind: "in_need" }` : une pression matérielle de 50 au moins (`specs/vie-du-monde.md` §16) | La besogne du manque |
| Condition `tempted_by_band` (V4-221, V4-216) | `{ kind: "tempted_by_band" }` : le manque et le caractère la poussent vers une bande qui tient une route de la ville ; ni ligne rouge, ni enfant | L'appel de la bande |
| Condition `institution` (V4-39) | `{ kind: "institution", in: [clés] }` : une personne qui est d'une de ces institutions de la ville (`specs/histoire-du-monde.md` §27) | La mainmise |
| Effet `release` (V4-241) | `{ kind: "release", role }` : la personne disparue ou emprisonnée est rendue à la ville | La fin d'un enlèvement |
| Effet `reveal` (V4-241) | `{ kind: "reveal", witness, author }` : les porteurs des torts de l'auteur que ce témoin connaît entrent dans `knownBy` | Le témoin qu'on n'a pas fait taire |

**Un fait dur existe toujours dans la simulation** ; le récit le montre selon les réglages de contenu (`recit.ts`, ADR 0182). Un meurtre d'intrigue a donc lieu même quand « violence crue » est coupée, et se dit sobrement. Seuls les gabarits dont le cœur est la cruauté portent `hard`.

### 18.2 La germination, dans l'ordre

Au rattrapage hebdomadaire d'une ville (§6) :

1. **Les torts d'abord.** Pour chaque tort vivant, par poids décroissant : le premier porteur libre donne sa réponse. `nothing` et `flee` ne font rien naître (la fuite écrit l'état `fled`). Les autres ouvrent un gabarit de suite (`follows`) par `castIntrigue`, les deux rôles déjà fixés.
2. **Les bornes.** Intrigues de suite actives par ville : une (`calm`), deux (`ordinary`), trois (`turbulent`). Elles comptent dans la cible du §7, et **une** peut la dépasser d'une unité : une conséquence n'attend pas qu'une place se libère. Au-delà, le tort attend son tour.
3. **Le rang.** Au rang 4 et au-delà, `avenge` n'est plus offerte : il reste la plainte, la réparation, ou rien. Une chaîne finit devant un juge ou dans la lassitude.
4. **La peur.** Plus de trois morts d'intrigue en cinquante-deux semaines dans une ville moyenne (au prorata de la population) : les réponses mortelles se rabattent sur `complain` ou `flee`.
   **Entre les torts et le hasard, les querelles de maison** (V4-239, §16.4) : un fait en ouvre une, dans sa propre borne ; un tort qui attend sa place ne la retient pas.
5. **Le hasard ensuite.** S'il reste de la place et qu'aucun tort au-dessus du seuil n'attend, `chooseIntrigue` tire comme aujourd'hui : c'est ce qui ouvre des chaînes neuves dans une ville calme.

6. **L'épuisement** (ajouté par V4-236, `villeEpuisee`). Une ville dont 15 % des gens sont hors jeu (morts, en prison, disparus, en fuite) a peur, quel que soit le compte des morts : plus de réponse mortelle ni de fuite, et le tirage au sort écarte les gabarits qui ôtent quelqu'un. La banque tirée au sort, à elle seule, menait le vivier d'essai au-delà d'un quart de hors-jeu en deux ans ; la peur s'étend aussi au tirage (plus de gabarit qui tue).

7. **L'alternance** (ajoutée par V4-241, `suitesTropNombreuses`). Quand plus de la moitié des six dernières intrigues nées dans la ville répondaient à un tort, le tort suivant laisse d'abord passer un tirage au sort. Presque chaque issue des seize nouveaux gabarits écrit un tort : sans cela, les suites montaient à 55 % des naissances. Ce qui vise le personnage joué n'attend jamais.
8. **Le quart** (ajouté par V4-241, `plusUnDepart`). Au-delà d'un quart des gens hors jeu, plus aucune suite n'ôte quelqu'un, pas même un jugement ; et l'épuisement compte déjà ceux que les intrigues en cours vont ôter (`departsAnnonces`). Mesuré sur cent cinquante graines de cent semaines : aucune ville au-delà du quart (quatre avant), une chaîne de trois dans 87 % des graines, 49 % de suites.

Le fil rouge (§7) n'est pas touché : ses chapitres s'ouvrent par leur propre chemin, et ne tirent jamais un gabarit de suite (`FOLLOW_UP_TEMPLATES` est une liste à part ; `templateByKey` cherche dans les deux).

**L'issue d'une suite sans le personnage.** La vengeance et le chantage aboutissent, comme toute intrigue. La plainte aboutit d'après le régime (`issueDeLaSuite` : 0,5 + légitimité/200 − corruption/200, −0,2 contre un notable dans une ville corrompue, borné de 0,1 à 0,9), règle par défaut tant que V4-47 n'est pas fait. Le prix du sang est refusé par un auteur égoïste (`altruism_selfishness` < −20) ou bien plus puissant ; refusé, le tort pèse 1,5 fois plus (deux fois au plus, `aggravation`).

**Cibles de réglage**, vivier d'essai, cent semaines, vingt graines : au moins une chaîne de trois intrigues liées dans quinze graines sur vingt ; aucune graine où plus d'un quart du vivier est mort, en prison ou en fuite ; la moitié au moins des intrigues nées restent des tirages au sort.

### 18.3 Les gabarits nouveaux

Vingt gabarits existent. Vingt-huit s'ajoutent : cinq de suite (V4-236), seize au catalogue (V4-241), sept de maison (V4-239). Chaque ligne donne le motif de l'instigateur, les rôles après lui, les étapes avec le lieu de leurs indices, et les torts de l'issue (réussite / échec). Les libellés par défaut sont en français, épicènes.

**De suite (V4-236).** Instigateur : le porteur. Cible : l'auteur.

| Clé | Répond à | Réponse | Étapes (indices) | Torts de l'issue |
|---|---|---|---|---|
| `vengeance_de_sang` | `death`, tort `legendaire` | `avenge` | on se renseigne (taverne) · on épie (rue de la cible) · on s'arme (travail) · l'embuscade | `death` / `injury` subi par le vengeur |
| `represailles` | `ruin`, `theft`, `humiliation`, `dishonor`, `betrayal`, `injury` | `avenge` | on rumine (logis) · on prépare (marché) · le coup : bien détruit, affront public | `ruin` ou `humiliation` / aucun |
| `plainte_devant_la_justice` | tous | `complain` | la plainte (rue) · les témoins entendus (taverne) · le jugement | `imprisonment` de l'auteur / `humiliation` du plaignant débouté |
| `prix_du_sang` | `death`, `injury`, `theft`, `ruin` | `demand_redress` | la demande portée (logis de l'auteur) · le marchandage · le paiement ou le refus | aucun : `repaired` / le tort reste, poids × 1,5 |
| `chantage_du_temoin` | tous, auteur connu du seul témoin | `blackmail` | la lettre (logis de l'auteur) · le premier paiement (marché) · l'exigence qui monte | `theft` / `death` ou `injury` du témoin |

**Au catalogue (V4-241).**

| Clé | Motifs | Autres rôles | Étapes (indices) | Torts de l'issue |
|---|---|---|---|---|
| `meurtre_premedite` | `revenge`, `wealth`, `conquest` | cible (haïe ou gênante), complice ?, témoin ? | le repérage (rue) · l'arme ou le poison (marché) · l'alibi (taverne) · le meurtre | `death` / `imprisonment` de l'instigateur |
| `meurtre_de_colere` | tous, `impulse_prudence` > 40 | cible (rivale, haïe), témoin | la querelle (taverne) · la menace publique · le coup | `death` ou `injury` / `humiliation` |
| `adultere_decouvert` | `love` | amant·e, conjoint·e trompé·e, témoin | les rendez-vous (rue) · la lettre trouvée (logis) · l'éclat | `dishonor` et `abandonment` / aucun |
| `usurpation_d_identite` | `wealth`, `comfort`, `serenity` | la personne imitée (absente ou morte), dupe | l'arrivée (taverne) · les papiers (travail) · la dupe engagée | `theft` / `imprisonment` |
| `faux_heritier` | `wealth`, `conquest` | maison visée, complice (notaire, prêtre) | la preuve fabriquée (temple) · le témoin acheté · la réclamation | `dispossession` / `dishonor` de l'instigateur |
| `incendie_criminel` | `revenge`, `wealth` | cible (bien possédé), complice ? | les menaces (travail) · l'huile achetée (marché) · le feu | `ruin` (parfois `death`) / `imprisonment` |
| `enlevement_contre_rancon` | `wealth` | victime, payeur (proche), complice | la surveillance (rue) · l'enlèvement · la lettre (logis du payeur) · l'échange | `abduction` puis `theft` / `death` ou libération |
| `corruption_d_un_juge` | `comfort`, `wealth`, `protection` | juge (notable), lésé | l'approche (taverne) · le don (logis du juge) · le verdict acheté | `dispossession` ou `imprisonment` du lésé / `dishonor` du juge |
| `duel` | `reputation`, `revenge`, `love` | adversaire, témoin (second) | l'offense (taverne) · le défi · le pré | `injury` ou `death` / `humiliation` |
| `desertion` | `serenity`, `love`, `protection` | l'officier ou le maître quitté, receleur | les préparatifs (travail) · la fuite · la traque | `broken_oath` / `imprisonment` |
| `pacte_avec_une_puissance` | `ability`, `faith`, `conquest` | victime offerte, témoin | les signes (temple, logis) · le prix demandé · le paiement | `death` ou `abduction` ; peut causer une menace (§17) / `dishonor` |
| `detournement_d_un_bien_commun` | `wealth`, `comfort` | gardien du bien (guilde, temple, grenier), complice | les comptes faussés (travail) · le manque constaté (marché) · l'accusation | `theft` porté par la faction / `imprisonment` |
| `lynchage` (`hard`) | `revenge`, `duty`, `reputation` | accusé·e, meneur, témoin | la rumeur (taverne) · l'attroupement (rue) · la foule | `death` porté par les proches contre le meneur / `humiliation` |
| `evasion_d_un_prisonnier` | `love`, `protection`, `duty` | prisonnier (état `imprisoned`), geôlier, complice | le geôlier approché (taverne) · la clé (travail) · la nuit | `betrayal` du geôlier / `imprisonment` |
| `dette_de_sang` | `duty`, `protection` | créancier (à qui l'on doit la vie), cible du service exigé | le rappel de la dette (logis) · le service demandé · l'acte | celui de l'acte exigé / `broken_oath` |
| `temoin_genant` | `serenity`, `comfort` | témoin (dans `knownBy` d'un tort de l'instigateur), complice ? | l'argent offert (taverne) · la menace (logis) · le silence imposé | `death` ou `abduction`, ou la fuite du témoin (état `fled`, sans tort) / le témoin parle : il entre dans `knownBy` des porteurs |
| `besogne_du_manque` (V4-221) | `wealth`, `equipment` | une personne adulte dans le besoin (`in_need`), qui sera volé (marchand, noble, prêtre, artisan) | l'offre (taverne) · la besogne · le prix du silence (logis) | la crainte de l'exécutant·e et `crime` +3 / l'exécutant·e en prison |
| `l_appel_de_la_bande` (V4-221) | `wealth`, `conquest`, `equipment`, `comfort` ; malfrat, pilier de bar, joueur, mercenaire ou marchand ambulant | qui pense à partir (`tempted_by_band`, adulte), un proche facultatif | la tournée offerte (taverne) · la promesse · la nuit du départ (logis) | la personne part (`fled`) et `crime` +3 / la confiance retombe, `cohesion` +2 |
| `la_mainmise` (V4-39) | `wealth`, `reputation`, `duty`, `faith` ; membre d'une guilde marchande, d'un ordre ou du tribunal | qui tient tête (membre du conseil, des corps de métiers, d'une école, d'une maison de secours ou d'une confrérie), un témoin facultatif | la visite (logis) · la pression · le jour du vote (taverne) | la cible plie, `corruption` +4 / la ville se resserre, `cohesion` +4 |

**Ce que le code a fixé (V4-241, 25 décembre 2026).** Quand la table laisse un choix entre deux torts, un seul est écrit : `meurtre_de_colere` tue, `duel` blesse, `corruption_d_un_juge` dépossède, `pacte_avec_une_puissance` et `temoin_genant` font disparaître (`abduction`), `dette_de_sang` blesse. Neuf gabarits sur quarante ont ainsi une issue qui tue.
- `enlevement_contre_rancon` rend la victime à ses deux issues (effet `release`) ; `disparition`, déjouée, la rend aussi.
- `lynchage` : l'instigateur est le meneur, puisque c'est contre lui que les proches portent la mort ; la première voix de la foule est un complice facultatif.
- `corruption_d_un_juge`, déjouée : le déshonneur est subi par le juge, contre qui l'a acheté. `evasion_d_un_prisonnier` : la trahison est subie par le geôlier.
- `detournement_d_un_bien_commun` sert aussi le motif `equipment`, sans quoi ce motif n'avait qu'un gabarit.
- `evasion_d_un_prisonnier`, `temoin_genant` et `dette_de_sang` pèsent 30 à 40 : ils demandent un fait déjà arrivé dans la ville, et restent rares même ainsi. Les gabarits mortels pèsent 5 à 7.
- Aucun enfant (archétype `enfant`) ne tient de rôle, dans aucun gabarit.

**De maison (V4-239).** Tous exigent des conditions `kin` ou `house`.

| Clé | Déclencheur | Rôles | Étapes | Torts de l'issue |
|---|---|---|---|---|
| `succession_disputee` | Mort d'un chef de maison qui laisse deux prétendants adultes | deux prétendants, soutien de chacun | les soutiens comptés · le testament cherché · l'épreuve de force | `dispossession` du perdant |
| `part_refusee` (V4-329) | Mort d'un chef là où la maison se partage ou reste indivise ; ou qui survit et dépend de l'héritier, ou l'enfant mis à l'écart | qui demande, qui tient la maison, un témoin | la demande · on compte · le partage ou la rupture | rien de grave si la part est donnée ; `dispossession` sinon |
| `enfant_garde` (V4-387) | Un enfant porté pour d'autres naît | qui l'a porté, à qui il était promis, un proche | quelques jours · le refus · l'accord ou le départ | `broken_oath` si elle le garde (une fois sur trois) |
| `donneur_revient` (V4-387) | Les vingt ans d'un enfant né d'un don | qui a donné, le parent, l'enfant | des questions · la rencontre · la demande | `dishonor` si on l'éconduit |
| `rang_conteste` (V4-387) | Mort d'un chef dont l'enfant unique est venu par une voie que la ville ne reconnaît pas | un frère ou une sœur du mort, l'enfant, un témoin | on murmure · la preuve · la maison choisit | `dispossession` si l'enfant perd sa place (une fois sur trois) |
| `tutelle_d_un_heritier` | Mort d'un chef dont l'héritier est trop jeune | tuteur, héritier, parent écarté | la tutelle prise · les biens gérés · la majorité approche | `dispossession` ou `death` de l'héritier / `dishonor` du tuteur |
| `alliance_rompue` | Ruine, défaite ou tort entre deux maisons alliées | chef qui rompt, maison lésée, promis·e | les froideurs · le nouvel accord cherché · la rupture publique | `broken_oath` porté par l'autre maison |
| `mariage_qui_deplait` | Fiançailles entre deux maisons, une tierce lésée | chef de la tierce maison, promis·es | l'offre concurrente · la calomnie · l'empêchement | `dishonor` ou `abduction` / `humiliation` de la tierce maison |
| `enfant_cache_qui_se_revele` | Un secret de famille (§16.2), à la mort du parent ou à l'âge adulte | l'enfant, l'héritier en titre, un témoin de la naissance | la preuve cherchée · l'approche · la réclamation | `dispossession` / `dishonor` |
| `desherite_qui_revient` | Une branche déshéritée, quand la maison faiblit | le déshérité, le chef, un allié du dehors | le retour en ville · les fidélités retournées · le coup | `dispossession` ou `death` / `imprisonment` |
| `otage_ou_pupille` | Une guerre de l'histoire finie depuis moins de vingt ans | la maison qui garde, la pupille, sa maison d'origine | la garde se durcit · le message passé · la fuite ou l'échange | `abduction` / `broken_oath` |

Une alliance relie deux maisons de villes différentes : l'intrigue germe dans une seule (§11) et écrit son tort dans le bloc `wrongs` de l'autre.

## 19. Ce que les thèmes voisins prennent et laissent

### 19.1 Le tamis du présent (V4-222)

Le tamis ne crée rien : il choisit. Les torts et les intrigues de suite lui arrivent comme des faits avec leur cause ; une chaîne est un fil tout fait, dont l'identifiant est celui de son tort le plus ancien, et « une suite de ses propres faits » y pèse le plus lourd (`specs/vie-du-monde.md` §17.2). Il **prend** : montrer au personnage les chaînes des autres (rumeur, demande d'aide, détail à raconter). Il **laisse** : les étapes d'une intrigue qui vise le personnage (§15.3), qui sont des événements de scène imposés par le moteur et ne passent pas par son débit. Fait le 28 décembre : `faitDeLIntrigue` et `faitDeLaMenace` lui donnent leurs faits.

### 19.2 Le retour du jeu dans la simulation (V4-220)

Un tort n'est pas un fait qui pèse. Le tort est local, touche des personnes, vit dans la ville et se lit chaque semaine ; le fait qui pèse est un agrégat appliqué au pas annuel. Le même événement peut écrire les deux (la mort d'une souveraine par une intrigue : un tort `death` et le fait `mort_de_notable`). V4-220 **prend** tout ce qui change un État, une richesse, une réserve ; ce thème **laisse** le pas annuel ignorer les torts. Les années qui passent d'un coup n'ont rien à appliquer : l'usure se calcule à la lecture.

### 19.3 La loi et le crime (V4-47)

V4-47 **prend** : ce qu'une plainte ou une dénonciation vaut dans cette ville (l'interdit, la peine, le zèle, qui échappe à la justice), et la suite d'un acte vu du personnage. Ce thème **laisse** une règle par défaut pour vivre sans lui : la plainte aboutit d'après la légitimité et la corruption du régime, et la peine suit la gravité (amende, geôle). Pour le personnage dénoncé : la garde vient l'arrêter, et la captivité reste racontée avec des jets ordinaires (décision de l'auteur du 28 novembre).

## 20. Un exemple suivi : trois intrigues qui s'enchaînent

À Hornver, densité ordinaire, destinée « anonyme ».

**1. Une intrigue tirée au sort.** `dette_impayee` : Orsa, prêteuse (motif `wealth`), tient le tanneur Bram. L'intrigue aboutit à la semaine 14 : Bram est `ruined`. `tortDeLEffet` écrit le tort **A** : `ruin`, marquant, victime Bram, auteur Orsa, connu de tous les deux, cause l'intrigue, rang 0. Bram, empathique et sans appui face à une notable, n'a pas de meilleure note que `nothing` : rien ne naît. Le tort attend, et s'use.

**2. Un acte du personnage.** Semaine 16 : Bram, ivre, bouscule le personnage devant la taverne. Le personnage le tue dans la rue ; deux passants voient la scène sans savoir qui il est. Le moteur écrit le haut fait `meurtre`, puis le tort **B** : `death`, marquant, victime Bram, auteur le personnage, `knownBy` vide, cause le haut fait, rang 0. Bram n'avait pas de proche connu : sa famille se matérialise. `familleDe` rend Maëlle, sa fille de dix-neuf ans, et Till, son fils de neuf ans. Maëlle devient une page ; Till reste un calcul.

Maëlle porte B (poids 2 × 0,9 = 1,8). Elle ne sait pas qui a tué : l'intrigue `vengeance_de_sang` naît à la semaine 17 en phase de recherche, la destinée « anonyme » n'y changeant rien. Deux témoins et une rumeur qui enfle : elle trouve à la semaine 20. Impulsive et dure, sa réponse est `avenge`. Le personnage entend qu'on pose des questions sur lui, remarque qu'on le suit, puis tombe dans une embuscade à la sortie de la ville. Il blesse Maëlle et s'enfuit : l'intrigue échoue, Maëlle porte un tort `injury` de rang 1, et B reste vivant. Till, lui, porte B et attend : il aura dix-huit ans dans neuf ans, et un meurtre a une demi-vie de dix ans.

**3. Une histoire née des deux premières.** En cherchant, Maëlle a entendu une version déformée (`mobile_invente`) : on dit qu'Orsa a payé pour faire taire son débiteur. Elle a hérité du tort A de son père, à demi-poids (2 × 0,5, à peine usé : il passe le seuil) ; avec ce qu'elle croit savoir, sa réponse à A passe à `avenge`. Pour une ruine, la riposte ne dépasse pas le tort : `represailles` naît à la semaine 24, et à la semaine 27 le comptoir d'Orsa brûle. Tort **C** : `ruin`, victime Orsa, auteur Maëlle, cause le tort A, rang 1.

Orsa, autoritaire dans une ville où la justice se laisse acheter, porte plainte. La chaîne se remonte : la plainte ← C ← A ← la dette ; et sur l'autre branche : l'embuscade ← B ← le coup du personnage. Le personnage, revenu en ville, peut dénoncer Maëlle, la défendre, payer le prix du sang, ou ne rien savoir de ce qu'il a déclenché.
