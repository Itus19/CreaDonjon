# ☑ V4-328 — La parenté déduite : unions, filiation, héritage, âges de la vie (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-280](280-concevoir-la-famille-et-la-parente.md) : la parenté d'une ville, douze axes fermés déduits de ses valeurs, de sa forme de société, de ses terres et de ses classes (`specs/societes.md` §4.2, §4.3, §4.6, ADR 0202).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord, un commit par étape :
1. `worldgen/parente.ts` : les listes fermées `PARENTE` et `AGES_DE_LA_VIE`, le type, et `parenteDeLaVille(entrées)`, une fonction pure qui lit les tables **dans l'ordre, la première ligne vraie l'emporte**. Les tables sont des données, pas des `if` en cascade.
2. Le lien avec V4-49 : `unions` ne se précise que si l'usage `couple` vaut `several` ; test qui le prouve pour les trois crans.
3. Qui y a droit en pratique : `partDesFoyersAPlusieurs(ville)`, bornée à un sur cinq, et la part sans conjoint qui en découle.
4. Les phrases (`src/i18n/`), une par cran, en tournures épicènes.
5. La bascule : dans la couche `moeurs`, au pas de dix ans, recalcul avant et après, un événement `kinship_shift` (axe, ancien, nouveau, cause), **un seul axe par ville et par pas**. Une loi de famille tenue trente ans l'emporte (§4.5).
6. Le réglage de monde `parente` (`simple` par défaut) et le champ optionnel `kinship` du bloc `settlement` (l'axe écrit l'emporte).
7. La pratique `wed_outsider`, ajoutée **à la fin** de la liste des pratiques (§4.2).

À ne pas faire : stocker un axe ; tirer un cran au sort ; abaisser l'âge d'union sous la règle de V4-49 ; ajouter une couche.

**Critères d'acceptation**
- [x] Les quatre sociétés du §4.10 sortent des tables avec les crans écrits dans la spec (un test par société).
- [x] En réglage `simple`, dix graines d'Anteau donnent la même histoire qu'avant, à l'octet.
- [x] Une bascule a toujours sa cause au journal, et deux axes ne changent jamais au même pas dans une ville.
- [x] Rien n'est ajouté à l'instantané ; le budget de la couche `moeurs` tient.

**Dépend de.** V4-270 (les valeurs), V4-277 (la forme de société). Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026).
- `worldgen/parente.ts` : les douze axes, leurs tables (des données : la première ligne vraie l'emporte, et chaque ligne nomme sa condition), les quatre lois de famille, la part des foyers à plusieurs (un sur cinq au plus) et la part sans conjoint. Les phrases sont dans `src/i18n/parenteFr.ts`. Les quatre sociétés du §4.10 ont chacune leur test.
- La bascule : `history/sim/parente.ts`, appelé par la couche des mœurs. Un événement `kinship_shift` (axe, ancien, nouveau, condition ou loi), une entrée de frise en français, un seul axe par ville et par pas.
- Le réglage de monde `parente` (`simple` par défaut, `alive`), et la pratique `wed_outsider`, la cinquante et unième.
- Sur la page d'une ville : le bloc garde les seuls faits qu'il ne peut pas retrouver (`history_present.kinship` : la terre qui manque ou abonde, les hommes au loin, la faim), jamais un axe. `parenteDeLaPage` en déduit la parenté, et les axes que le MJ écrit (`kinship`) l'emportent. Aucune migration.
- **Dix graines d'Anteau, 2 000 ans, réglage `simple` : la même histoire qu'avant, à l'octet.** En `alive`, seul le journal s'allonge ; l'instantané ne bouge pas.

**Ce qui s'écarte de la conception, et pourquoi** (reporté dans la spec, §4.3 et §4.12) :
- Une valeur est « haute » au-dessus de 0,25 et non de 0,3 : c'est ce que « trois dixièmes » veut dire une fois la valeur arrondie sur la page.
- Un usage ne bascule qu'après deux relectures de suite, à une génération l'une de l'autre. Sans cela, une ville qui hésite autour d'un seuil changeait d'usage tous les dix ans (51 000 bascules sur Anteau).
- La spec attendait « quelques dizaines » de bascules : il y en a environ 16 000 sur Anteau (681 villes, 2 000 ans), soit une par ville tous les 85 ans. Le journal n'est pas gardé et la frise reste plafonnée : rien ne grossit en base.
- Le temps de la couche des mœurs, histoire déjà chaude : 510 ms en `simple` (inchangé), 850 ms en `alive`, pour un budget de 750 ms. On ne le paie que si l'on allume le réglage.

**Limites connues.** Les lois de famille sont lues mais aucune n'est encore votée (V4-330). Une partie qui avance année par année relit la parenté du jour : la page est juste, mais le journal ne note pas de bascule pour une absence de moins de soixante ans. La part de la richesse que tient qui possède se lit sur les classes en attendant V4-332.
