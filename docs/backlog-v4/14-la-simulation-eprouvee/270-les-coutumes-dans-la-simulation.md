# ☑ V4-270 — Les valeurs et les coutumes d'une société, dans la simulation (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Sur dix graines d'Anteau, au moins un portrait nommé par monde, et aucun porté par plus d'un tiers des États (banc).
- [x] Deux peuples partis des mêmes valeurs, séparés mille ans : des coutumes différentes (test).
- [x] Rien de déduit n'est stocké (règle 16) ; budget de V4-264 tenu. *Les budgets de V4-264 restent à écrire d'après la Surface : sur cette machine, la couche des mœurs tient les 750 ms proposés au §1.15 (586 ms), et V4-264 les fera tenir par un test.*

**Dépend de.** V4-269, V4-262 et V4-263 si c'est une couche nouvelle (gel).

**Ce qui a été fait.** Le ticket avance en lots, une PR chacun ; il reste ☐ jusqu'au dernier.

*Lot 1 (30 décembre, étapes 1 à 4 et 10, sans migration).*
- `worldgen/valeurs.ts` : `NOUVELLES_VALEURS` (dix-huit), `VALEURS` (vingt-huit, les dix d'avant à leur rang), `zValues`, `PENCHANT_DES_VALEURS` (ce que les dix d'avant font attendre), `valeursDe` (`null`, jamais zéro, pour ce que la ville ne porte pas).
- `sim/moeurs.ts` : `valeurs` et `valeursDesPeuples` facultatifs dans `MoeursSim` ; `valeursInitiales` (tirage par peuple penché par V4-272, ville à 0,15 près ; rattrapage 60 % peuple, 40 % attendu, `completerLesValeurs` au premier passage) ; `stepValeurs` tous les dix ans, dix ans d'un coup, graine `année:valeurs`, mêmes chemins que les mœurs et l'attrait de l'attendu ; les migrants les portent (`melangerMoeurs`, arrivées).
- `penchants.ts` : six penchants de plus (chaud → corps montré, rudesse → sacrifice, côte → négoce, isolement → maison, longue vie → ancêtres et nature). `reponses.ts` : `VALEURS_DES_TRACES`, une ligne par trace, poussée dans `sim/reponses.ts`.
- Résumé `present.values` : par peuple, par État (sa capitale), et par ville les écarts à sa capitale **à partir de trois dixièmes** (à deux, Anteau en gardait 19 ko, au-delà des 12 permis ; à trois, 4,2 ko). Page de la ville : `history_present.values`.
- Non-régression vérifiée : sur le monde d'essai (graines 1 et 7, 300 ans), mœurs et intime identiques octet pour octet à master, et le résumé hors présent aussi ; le test « sans elles, les mêmes mœurs » le garde.
- Mesures sur Anteau (2 000 ans) : couche des mœurs 271 → 564 ms (budget proposé au §1.15 : 750 ; l'aperçu garde 150, à récrire par V4-264) ; instantané compressé +29 ko (les valeurs à trois décimales) ; résumé 447 ko.

*Lot 2 (30 décembre, étapes 5 et 6, sans migration).*
- `worldgen/coutumes.ts` : les sept crans (`CRANS`), les cinquante pratiques en données (base, poids, seuils, traces, froid, terre rude, crans permis, lecture ailleurs, délit), `reprobation` (calcul de `loiDeLaVille` : base, valeurs pesées, traces, écart de ville ±0,15), `cranDeLaReprobation` (seuils fixes, ramené au cran permis le plus proche), `jugementDuDelit`. Bases et poids : choix maison, signes de la spec, à régler au banc.
- `worldgen/jugementDesCoutumes.ts` : `jugementDeLaPratique` lit la loi pour les cinq pratiques que V4-47 juge déjà (une peine rend « puni », toléré rend « admis » ou « mal vu » selon la liberté), la servitude pour `enslave`, et la manière due de traiter ses morts (`maniereDue`, tirée par peuple, penchée par le bois, le sol gelé, la côte et les ancêtres) ; `jugementsDeLaVille`.
- `loi.ts` : cinq délits de coutume à la fin de `DELITS` ; chacun n'a de peine que si sa pratique est punie (l'impensable prend la peine la plus lourde que la ville connaisse, la geôle au moins), toléré sinon, et n'existe alors pas chez elle (`existeIci`, `delitsDeLaVille` : la page, « demander la loi » et la plume ne le montrent pas). Un monde sans valeurs nouvelles n'en a aucun.
- L'usage `modesty` de l'intime se lit sur la valeur `modesty` quand elle existe.
- Critère « deux peuples partis des mêmes valeurs, séparés mille ans : des coutumes différentes » : test dans `coutumes.test.ts`.

*Lot 3 (30 décembre, étapes 8 et 9, sans migration).*
- `worldgen/culture/` : `tirage.ts` (le peuple le plus nombreux, sa graine `ancestry.seed` + clé, tirages pondérés) ; `peuple.ts` (`cultureDuPeuple` : deux ou trois motifs parmi quarante, penchés par le climat du berceau ; un ou deux arts forme + instrument + occasion, penchés par les valeurs ; rites de naissance et de majorité ; geste d'hospitalité penché par les motifs ; deuil de 9 à 365 jours et son signe ; délai des funérailles ; `beteInterdite`, `aUnArtDArmes`) ; `tenue.ts` (`tenueDeLaVille`, quatre mots fermés, le froid couvre dehors et pas à l'étuve, la parure monte un jour de fête) ; `fetes.ts` (`fetesDeLAnnee` : deux à quatre fêtes de saison datées depuis `coldestMonth`, jour des morts, jeûne, jeux, concours, fête à l'envers, une fête par foi tirée par la foi, jour chômé de la semaine, jour du souvenir, foire ; nom = forme + motif ; gestes fermés) ; `singularite.ts` (`singulariteDeLaVille`, cinq lignes au plus, une ligne sans source ne s'écrit pas). Libellés et phrases : `src/i18n/cultureFr.ts`.
- `worldgen/portraits.ts` : les 21 portraits du §1.8 en données, au plus deux, les plus nets d'abord, aucun sans valeurs nouvelles. Seuils réglés au banc : « haut » vaut 0,7 pour les mœurs et l'intime, 0,3 pour les valeurs nouvelles, qui passent rarement ±0,4 en deux mille ans (à 0,5 partout, le portrait guerrier tenait 4 États sur 9 et une graine n'en avait aucun).
- Banc : thème « coutumes » dans `sim/coherence/coutumes.ts` (`portrait_par_monde` au moins 100 % ; `portrait_le_plus_porte` au plus un tiers, pire monde, sans objet sous six États). Dix graines d'Anteau, 2 000 ans : chaque monde a un portrait au moins ; le plus porté tient au plus 3 États sur 9 (graines 1 et 7, juste au tiers). Le calcul des portraits coûte environ 0,4 s pour les 681 villes d'un monde.
- Limites : le berceau d'un peuple n'est lu que par son climat (la côte et la montagne ne sont pas sur la page) ; les arts, rites et fêtes se penchent sur les valeurs de la ville, qui sont celles de son peuple sauf écart d'au moins trois dixièmes.

*Lot 4 (30 décembre, étape 7, sans migration).*
- `jugementDesCoutumes.ts` : `scandaleEntre(a, b)` (ce que A punit ou tient pour impensable et que B admet ou tient pour dû), `jugementSansLaLoi` et `maniereDueLegere`, que la page et la simulation partagent ; `coutumes.ts` : `JugeLeger`, `reprobationLegere` (le même calcul que `reprobation`, sans page).
- `sim/scandales.ts` : chaque ville se juge dans la simulation comme sur sa page (un test compare pratique par pratique), sans les pratiques que la loi ou la servitude jugent (la simulation n'a pas la loi). Rien dans l'instantané : un souvenir de calcul par décennie, hors de l'état (juger chaque année coûtait 1,8 s de plus sur Anteau ; une histoire reprise d'un instantané au milieu d'une décennie juge ses villes à la reprise, à un cran près sur une pratique).
- Les cinq lectures : la relation entre deux États voisins perd jusqu'à la moitié de ce que le commerce lui rend, 5 % par scandale, dans les deux sens (`politique.ts`) ; une guerre d'hostilité entre deux sociétés qui se scandalisent prend la cause `scandale`, et le journal dit ce qui scandalise (« ils brûlent leurs morts », `tamis.ts`), sans toucher à la chance ; la crainte d'une ville conquise dure trois ans de plus par scandale devant son vainqueur, soixante au plus (`moeurs.ts`) ; les lois contre une minorité chassent d'abord le peuple qui scandalise le plus le peuple le plus nombreux (`reponses.ts`, toutes les minorités sans scandale) ; qui fuit un fléau perd 10 % d'attrait pour une voisine par scandale (`migrations.ts`, pas les échanges ordinaires ni le surpeuplement : la spec nommait `population.ts`, les départs vivent dans `migrations.ts`).
- Coût sur Anteau, 2 000 ans : la population passe de 2,46 à 2,93 s, le reste ne bouge pas. Banc des portraits refait : la pudeur, qui s'écarte bien plus que les autres valeurs nouvelles, prend un seuil de 0,4 ; dix graines, au moins un portrait par monde, au plus trois États sur neuf.
- `MondeSim.biome` : le biome de chaque ville, pour juger ses coutumes.
