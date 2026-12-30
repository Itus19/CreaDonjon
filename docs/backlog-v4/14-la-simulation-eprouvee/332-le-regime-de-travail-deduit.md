# ☐ V4-332 — Le régime de travail déduit : qui possède, sur quel lien, les portes du secours (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Les quatre villes du §5.12 sortent des tables avec les crans écrits dans la spec (un test par ville).
- [ ] En réglage `simple`, rien ne change à l'octet sur dix graines d'Anteau.
- [ ] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-270, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
