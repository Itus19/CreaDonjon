# ☑ V4-332 — Le régime de travail déduit : qui possède, sur quel lien, les portes du secours (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-281](281-concevoir-le-travail-et-la-propriete.md) : pour chaque secteur d'une ville, son régime de travail déduit, la part des possédants et les portes du secours (`specs/societes.md` §5.2 à §5.5, §5.7, ADR 0203).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `worldgen/travail.ts` : `SECTEURS`, la table famille de denrées → secteur (chaque famille dans un seul, test d'exhaustivité), les listes `OWNERS`, `BONDS`, `WAGE_SETTERS`, `ENTRIES`.
2. `regimeDeTravail(ville, secteur)` : les tables du §5.3 en données, la première ligne vraie l'emporte.
3. `partDesPossedants(ville)` d'après la table du §5.4 ; brancher la bourse des groupes (V4-277) dessus.
4. `portesDuSecours(ville)` et `secoursDe(personne, ville)` : la première porte qui s'ouvre pour elle.
5. Les phrases (`src/i18n/`), les métiers impurs (cinq familles, liste fermée).
6. Le réglage de monde `travail` (`simple` par défaut) et le champ optionnel `labour` du bloc `settlement`.

À ne pas faire : stocker un axe ; nommer une forme de servitude dans `bond` ; faire lire `owner` ou `bond` par la récolte ou l'abondance.

**Critères d'acceptation**
- [x] Les quatre villes du §5.12 sortent des tables avec les crans écrits dans la spec (un test par ville).
- [x] En réglage `simple`, rien ne change à l'octet sur dix graines d'Anteau.
- [x] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-270, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026, sans migration).
- `src/core/worldgen/travail.ts` : les cinq secteurs, la table famille → secteur (test d'exhaustivité), les listes fermées `OWNERS`, `BONDS`, `WAGE_SETTERS`, `ENTRIES` ; `regimeDeTravail` (tables du §5.3 en code, la première ligne vraie l'emporte, un axe écrit par le MJ l'emporte et les suivants se déduisent d'après lui) ; `partDesPossedants` (§5.4) ; `portesDuSecours` et `secoursDe` (§5.5) ; les cinq métiers impurs (§5.7) ; `poidsDesSecteurs`.
- Choix pris faute de précision dans la spec, écrits au §5 : le poids d'un secteur vient de ce que la ville **produit** (`productionDe`), les cartes ne nommant presque jamais les métiers, plus un cran de négoce au-delà de deux mille âmes ; la régie ou le monopole d'**une** famille met le négoce à la couronne (le sel de Kharsel) ; la part que retiennent la couronne et le temple va à leur caisse et n'entre pas dans `partDesPossedants` ; pas d'aumône là où chacun reçoit sa part (les Aulnes) ; `guild_closed` aussi sous la politique `licensed` ; le grain distribué demande une rente d'une année de pain par tête (`RENTE_QUI_NOURRIT`), que V4-283 calculera (zéro d'ici là).
- La bourse des classes lit la part des possédants (`groupesDe(v, forme, possedants)` : les possédants gagnent l'écart à une ville ordinaire, 0,2, qui travaille en perd la moitié), et la condition `rank_or_riches` de la parenté aussi (`VilleDeParente.possedants`). Dans l'histoire : `history/sim/travail.ts`, sur la production rangée par secteur une fois au départ (`MondeSim.secteurs`). La page lit la même valeur : un cinquième nombre au résumé `kinship`, le fait `owners` de `zFaitsDeParente`.
- Le réglage de monde `travail` (`simple` par défaut, `alive`), à l'écran avec les autres ; le champ optionnel `labour` du bloc `settlement`. Les phrases : `src/i18n/travailFr.ts`.
- Mesures sur Anteau : réglage `simple`, dix graines, mille ans : résumé et journal identiques à master (empreinte SHA-256). Réglage `alive` (avec politique et parenté vivantes), deux mille ans : aucun coût mesurable (11,5 s contre 11,8 s), la part des possédants va de 0,09 à 0,35 (déciles 1 et 9, médiane 0,18), le résumé `kinship` passe de 3,5 à 12,5 ko ; les villes à plusieurs épouses passent de 55 à 135 sur 681, la part des possédants y passant plus souvent le tiers que les classes ne le disaient. Rien dans l'instantané.
- Laissé aux tickets suivants, comme prévu : l'événement `labour_shift`, les lois `wage_cap` et `enclosure`, les conditions des communs (V4-333) ; la phrase du bloc « Ville », les gages et le secours en jeu (V4-334).
