# ☑ V4-330 — La parenté dans l'histoire : naissances, cadets, partage, lois de famille (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que la parenté change dans la simulation (`specs/societes.md` §4.5, §4.7), sans couche nouvelle.

**Lignes directrices** (Fable, 30 décembre). Un effet par commit, chacun avec sa mesure au banc :
1. Le facteur des naissances, à côté de `facteurDesNaissances`, borné à ±10 %.
2. Les personnes sans conjoint d'une ville `many_wives` et les cadet·tes d'une ville `eldest` : elles grossissent le recrutement des bandes et des compagnies, et le risque de « qui travaille » dans la contestation (−0,05). **Aucun effet direct sur la sûreté** : la thèse est discutée, elle vaut zéro.
3. Le morcellement en `partition` quand la terre manque : la part « qui possède » maigrit par génération.
4. Les quatre lois de famille (`one_spouse`, `equal_shares`, `entail`, `no_bride_price`) dans la table des lois de V4-277, avec gagnants et perdants ; qui les réclame.
5. `ELIGIBLES` à la fondation d'un État suit `descent`.

À ne pas faire : donner à la filiation, à la résidence ou à l'autorité un effet sur la richesse ou la stabilité ; lire la parenté pour déduire le régime.

**Critères d'acceptation**
- [x] À graine fixe, une vallée à saturation et `kinship` haute passe à `many_husbands` avec sa cause, et ses naissances baissent.
- [x] Une loi `one_spouse` passée dans une ville `many_wives` crée l'écart (les secondes unions restent, sans droits) et, tenue trente ans, la bascule.
- [x] En réglage `simple`, l'histoire ne change pas d'un octet ; le pas annuel ne monte pas de plus de 2 %.

**Dépend de.** V4-328, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026).
- `history/sim/foyers.ts` : trois nombres par ville (naissances, gens sans attaches, domaines morcelés), relus une fois par génération par `stepParente`. Ils sont dans l'instantané, parce que l'année suivante en dépend ; la parenté, elle, reste déduite.
- **Naissances** : le facteur de `naissancesDe`, au pas annuel et à la saison d'une ville visitée.
- **Gens sans attaches** : les hommes sans épouse d'une ville `many_wives` et les cadet·tes d'une ville `eldest` (ou sous `entail`), trois sur dix au plus. Les bandes et les compagnies qui partent de là sont plus nombreuses et grossissent plus vite ; il n'en naît pas plus. « Qui travaille » y risque 0,05 de moins. Rien sur la sûreté.
- **Morcellement** : un dixième de la part « qui possède » passe à « qui travaille » à chaque génération de partage sur une terre qui manque, la moitié au plus.
- **Quatre lois de famille**, des traces qui sont des lois, à la fin du catalogue ; aucune crise ne les donne. On les réclame dans la capitale (`demandes.ts`) : `one_spouse` par qui travaille et par le clergé d'une ville pieuse, `equal_shares` par qui travaille, `entail` par qui possède, `no_bride_price` par l'école d'une ville libre. Une loi que l'usage suit déjà ne pèse sur personne, et sa contestation s'éteint.
- **L'écart** (`loisQueLUsageContredit`) : sous `one_spouse`, les autres épouses restent au foyer, leurs enfants passent pour nés hors union. Au pas de dix ans qui suit trente ans de loi, l'usage bascule, avec la loi pour cause.
- **Le trône** naît avec la filiation de sa capitale (`ELIGIBLES_SELON_LA_FILIATION`), puis vit sa vie.
- Aucune migration : la page garde les lois en vigueur et leur âge dans le champ facultatif `kinship`.

**Mesures** (Anteau, 2 000 ans, prises avant le dernier réglage de `many_husbands`, qui ne touche que ces villes). Réglage simple : dix graines identiques à l'octet, et le même temps de calcul (21,8 s contre 21,5 s pour trois histoires, dans le bruit). Réglage vivant, chaque effet seul, trois graines :

| Effet | Âmes en moyenne | Effectif d'une bande | Part « qui possède » |
|---|---|---|---|
| aucun | 1 565 000 | 57,3 | 9,8 % |
| naissances | 1 571 000 | 54,0 | 9,4 % |
| gens sans attaches | 1 567 000 | 56,7 | 9,5 % |
| morcellement | 1 568 000 | 57,0 | 9,8 % |

Aucun effet ne sort de l'écart d'une graine à l'autre : une ville plus prompte à recruter est aussi plus souvent chassée, et le monde ne s'emballe pas. Avec tout et la politique vivante, une histoire compte environ 90 lois de famille accordées et un millier de bascules par la loi, dans un sens ou dans l'autre. Neuf trônes sur dix y naissent réservés aux hommes, parce que la filiation par le père est la plus commune : c'est ce que la table du §4.3 donne.

**Écarts à la spec, notés au §4.7.** Une ville `many_husbands` fait un dixième d'enfants de moins quel que soit l'âge des unions : cumulée avec « tôt », la baisse disparaissait et la vallée du critère gagnait des naissances. Le morcellement est rare : la table fait passer d'elle-même à l'aînesse une ville dont la terre manque ; il joue le temps de ce changement, ou sous `equal_shares`. « Un courant d'idées » est l'école, faute de groupe pour un courant ; la couronne ne réclame pas `entail`, elle l'accorde.
