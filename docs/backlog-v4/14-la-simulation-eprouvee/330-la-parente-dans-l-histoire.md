# ☐ V4-330 — La parenté dans l'histoire : naissances, cadets, partage, lois de famille (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] À graine fixe, une vallée à saturation et `kinship` haute passe à `many_husbands` avec sa cause, et ses naissances baissent.
- [ ] Une loi `one_spouse` passée dans une ville `many_wives` crée l'écart (les secondes unions restent, sans droits) et, tenue trente ans, la bascule.
- [ ] En réglage `simple`, l'histoire ne change pas d'un octet ; le pas annuel ne monte pas de plus de 2 %.

**Dépend de.** V4-328, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
