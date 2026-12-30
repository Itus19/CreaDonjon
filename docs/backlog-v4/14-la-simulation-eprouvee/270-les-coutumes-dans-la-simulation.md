# ☐ V4-270 — Les valeurs et les coutumes d'une société, dans la simulation (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-269 côté monde : les valeurs dérivent, les coutumes s'en déduisent avec leur jugement gradué, les formes culturelles se tirent, les portraits de société se nomment.

**À faire.** D'après les lignes directrices que V4-269 écrira ici. Noyau pur, tests d'abord. Un instantané plus ancien reçoit les valeurs nouvelles au premier passage, comme en V4-35 et V4-49.

**Lignes directrices** (Fable, 30 décembre, d'après `specs/societes.md` §1 et l'ADR 0199). Ne commence qu'après le oui de l'auteur sur les trois listes et après le banc de V4-262.

Dans l'ordre, un commit par étape, tests d'abord :
1. **`VALEURS` et `valeursDe`** (`worldgen/valeurs.ts`) : la liste des vingt-huit clés dans l'ordre du §1.2, le troisième tuple Zod (dix-huit dixièmes), et `valeursDe(ville)` qui rend les vingt-huit à partir de `mores`, `intimates` et `values`. `MORES_AXES` et `INTIMATE_AXES` ne bougent pas. Test : une ville sans `values` rend dix valeurs et dix-huit absentes, jamais des zéros inventés.
2. **La dérive** dans `sim/moeurs.ts` : un tableau `valeurs` facultatif dans `MoeursSim`, mêmes mouvements que les mœurs, pas de dix ans, graine propre (`graineDeLAnnee(graine, "moeurs", année + ":valeurs")`). Test de non-régression : une histoire rejouée donne exactement les mêmes mœurs et les mêmes axes de l'intime qu'avant le ticket. Test du pas : dix pas d'un an et un pas de dix ans donnent le même état (le piège de `assurerTaillePolitique` puis `voisinages`, déjà rencontré en V4-49, vaut ici).
3. **Les penchants** : `PENCHANT_DES_MOEURS` étendu aux valeurs nouvelles, et une ligne par trace dans `reponses.ts` (des données, pas du code).
4. **Le départ et le rattrapage** : tirage par peuple, ville à 0,15 près ; un instantané plus ancien reçoit ses valeurs au premier passage (60 % peuple, 40 % attendu de ses mœurs).
5. **`jugementDeLaPratique(pratique, ville)`** (`worldgen/coutumes.ts`) : le catalogue des cinquante pratiques est une table de données (base, poids, crans permis, lecture ailleurs) ; le calcul suit `loiDeLaVille`. Les pratiques « lues ailleurs » appellent la loi ou `usagesDeLIntime`, elles n'ont pas de poids. L'usage `modesty` lit la valeur quand elle existe.
6. **Les cinq délits** à la fin de `DELITS` ; chacun n'a de peine que si sa pratique est jugée punie.
7. **`scandaleEntre`** et ses cinq lectures (§1.5), une par commit, chacune avec sa cause au journal.
8. **Les formes culturelles** (`worldgen/culture/`) : motifs, tenue, arts, rites, rite d'hospitalité, `fetesDeLAnnee`, `singulariteDeLaVille`. Des listes fermées en données ; les libellés dans `src/i18n/`.
9. **`portraitsDe(ville)`**, et les deux critères de banc ci-dessous.
10. **Le résumé** : valeurs par peuple et par État, écarts par ville à partir de deux dixièmes. Mesurer le poids ajouté et le dire dans « Ce qui a été fait » ; au-delà de 12 ko, s'arrêter et demander.

À ne pas faire : garder un jugement, une fête ou un portrait ; ajouter une couche à `COUCHES` ; toucher au plancher d'âge de V4-49 ; lire les trois tableaux de valeurs ailleurs que dans `valeursDe`. Les nombres (bases, poids, seuils) se règlent au banc : la spec donne les signes, pas les valeurs.

**Critères d'acceptation**
- [ ] Sur dix graines d'Anteau, au moins un portrait nommé par monde, et aucun porté par plus d'un tiers des États (banc).
- [ ] Deux peuples partis des mêmes valeurs, séparés mille ans : des coutumes différentes (test).
- [ ] Rien de déduit n'est stocké (règle 16) ; budget de V4-264 tenu.

**Dépend de.** V4-269, V4-262 et V4-263 si c'est une couche nouvelle (gel).

**Ce qui a été fait** (à remplir à la clôture).
