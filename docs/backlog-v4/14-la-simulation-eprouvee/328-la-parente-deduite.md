# ☐ V4-328 — La parenté déduite : unions, filiation, héritage, âges de la vie (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Les quatre sociétés du §4.10 sortent des tables avec les crans écrits dans la spec (un test par société).
- [ ] En réglage `simple`, dix graines d'Anteau donnent la même histoire qu'avant, à l'octet.
- [ ] Une bascule a toujours sa cause au journal, et deux axes ne changent jamais au même pas dans une ville.
- [ ] Rien n'est ajouté à l'instantané ; le budget de la couche `moeurs` tient.

**Dépend de.** V4-270 (les valeurs), V4-277 (la forme de société). Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
