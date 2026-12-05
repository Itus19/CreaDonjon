# Spécification — Les intrigues et la destinée

**Statut :** acceptée le 29 novembre 2026 (V3.2-107, ADR 0127). Tickets : `docs/backlog-v3.2/13-intrigues.md` (V3.2-107 à 115).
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
| Les quêtes libres de l'IA restent-elles ? | oui, pour les petites courses : une quête libre est ramenée à « modeste » ; une quête « sérieuse » ou « grande » naît d'une intrigue ou du fil rouge. Tranché par l'auteur le 29 novembre 2026 |
| Un gabarit par culture ? | un catalogue commun d'abord (règle des trois) |
