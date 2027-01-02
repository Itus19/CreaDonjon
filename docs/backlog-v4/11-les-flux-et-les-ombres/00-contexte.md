# Backlog V4 — 11. Les flux et les ombres

Demande de l'auteur (20 décembre 2026, fil « Simuler les flux, la contrebande et les drogues ») : savoir si les flux de marchandises et de gens sont simulés (des routes plus fréquentées que d'autres), si la contrebande et les drogues le sont (marché noir, deal, dépendance, traite des esclaves), puis « regarder ce qui peut encore manquer pour avoir une simulation profonde et cohérente avec ce qui peut exister. Le but est que l'histoire émerge de cette simulation aussi naturellement que possible ».

L'état des lieux complet, ce qui existe, ce qui est prévu et ce qui manque : [`docs/audit/2026-12-20-simulation-profonde.md`](../../audit/2026-12-20-simulation-profonde.md).

## Ce qui existe

- **Dans l'histoire** (`src/core/worldgen/history/sim/`) : chaque année, chaque lien entre deux villes a un volume de commerce (modèle gravitaire, coupé par la guerre et l'embargo, `economie.ts`) ; il enrichit les villes et porte le grain en temps de famine (`recoltes.ts`). Les migrations déplacent réfugiés et colons, et les peuples se mêlent (`migrations.ts`).
- **Au présent** : les imprévus de la route dépendent du genre de lien, du terrain, de l'éloignement et du régime (`src/core/voyage/imprevus.ts`) ; le crime et la corruption d'une ville (`regime.ts`), une intrigue « La contrebande » (`intrigues/gabarits.ts`), les vols à la tire, les brigands et les pirates.

## Ce qui manque, et que ce thème ajoute

1. **Le présent ne savait pas qu'une route est fréquentée** : fait par V4-214 (`sim/mesures.ts`, `sim/routes.ts`). Une couche nouvelle lit `misere`, `garde` et `traficDuLien` sans les recopier. Ce qui passe selon la saison : fait par V4-215 (`sim/passages.ts`, `worldgen/passages.ts`).
2. **Aucun groupe ne vit de la route** : les brigands sont un tirage du régime, pas une bande née d'une cause qui dure et qu'on peut détruire (V4-216).
3. **Ni drogue ni dépendance** (V4-217, V4-218).
4. **Ni servitude ni traite** : V4-50 nomme la servitude parmi les violences, sans la faire circuler (V4-219).
5. **Ce que fait le personnage ne revenait pas dans la simulation** : fait par V4-220 (`src/core/worldgen/history/sim/faits.ts`). Une couche nouvelle qui veut réagir à un geste ajoute son cas à `appliquerLesFaits`.
6. **Les gens n'ont pas de condition matérielle** : la psyché dit ce qu'une personne veut, rien ne dit ce dont elle manque (V4-221).
7. **Rien ne choisissait, parmi les faits simulés, ceux qui viennent au-devant du personnage** : fait par V4-222 (`src/core/rules/tamisDuPresent.ts`). Une couche nouvelle lui donne ses faits au format `FaitProche`.
8. **Rien ne vérifie que toutes les couches ensemble restent cohérentes** (V4-223).

## Les règles qui tiennent

- **Émergent, pas scénarisé** : une couche réagit à l'état des autres, jamais à un dé nu (`specs/histoire-du-monde.md` §12.6) ; une crise a plusieurs réponses (V4-36).
- **Par agrégats au loin, par individus de près** : un flux est un nombre par lien et par année, jamais une caravane suivie au loin (`specs/economie-des-denrees.md` §7) ; les caravanes, les bandes et les personnes se matérialisent à graine fixe quand le personnage les croise.
- **Règle 16** : ce qui se recalcule depuis l'instantané (volume d'un lien, trafic d'une route) ne se stocke pas.
- **Règle 8** : les chiffres de jeu (DD, effets d'une drogue, peines) viennent des règles ; ce que le SRD ne donne pas est du contenu maison, en données, validé par l'auteur.
- **Contenus durs** : la drogue, la servitude et la traite existent dans la simulation ; le récit les montre selon les réglages de contenu de la partie (`src/core/campaigns/recit.ts`), avec les bornes de V4-50.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la spec §12.9 tient.
- **Hors du chemin critique** (`docs/CAP.md` §4), comme les thèmes 07 et 09, sauf demande de l'auteur. Fable rédige d'abord la conception (V4-213).

## Ordre

V4-213 (conception, Fable), puis V4-223 (le banc de cohérence, qui sert à régler tout le reste), V4-214 (le trafic), V4-220 (le retour du jeu dans la simulation), V4-216 (les bandes), V4-215 (les gens qui passent), V4-221 (la condition matérielle), V4-222 (le tamis du présent). Les drogues (V4-217, V4-218) et la servitude (V4-219) viennent après V4-84 à 88 (l'économie des denrées et le marché noir), V4-47 (la loi) et V4-50 (la violence).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-213](213-concevoir-les-flux-et-les-ombres.md) | ☑ | Fable | sans | Concevoir les flux, les trafics et le retour du jeu dans la simulation : note, ADR et lignes directrices |
| [V4-214](214-le-trafic-des-routes-dure-au-present.md) | ☑ | Opus | sans | Le trafic des routes vient de l'histoire et se sent sur la route |
| [V4-215](215-les-gens-qui-passent.md) | ☑ | Opus | sans | Les gens qui passent : foires, pèlerinages, saisonniers et réfugiés sur les routes |
| [V4-216](216-les-bandes-et-les-compagnies.md) | ☑ | Opus | sans | Les bandes et les compagnies : des groupes qui naissent d'une cause et vivent de la route |
| [V4-217](217-les-drogues-et-leur-commerce.md) | ☐ | Opus | sans | Les drogues et les commerces du vice : substances, culture, commerce et poids sur une société |
| [V4-218](218-la-dependance.md) | ☐ | Opus | sans | La dépendance : l'effet, l'envie, le manque et le sevrage, pour le personnage et les PNJ |
| [V4-219](219-la-servitude-et-la-traite.md) | ☑ | Opus | sans | La servitude et la traite : qui est asservi, d'où viennent les captifs, où on les vend |
| [V4-220](220-ce-qui-se-passe-en-jeu-revient-dans-la-simulation.md) | ☑ | Opus | sans | Ce qui se passe en jeu revient dans la simulation du monde |
| [V4-221](221-la-condition-materielle-des-gens.md) | ☑ | Opus | sans | La condition matérielle des gens : aisance, dette, faim, et ce qu'elle les pousse à faire |
| [V4-222](222-le-tamis-du-present.md) | ☑ | Opus | sans | Le tamis du présent : les histoires qui émergent viennent au-devant du personnage |
| [V4-223](223-le-banc-de-coherence.md) | ☑ | Opus | sans | Le banc de cohérence : toutes les couches ensemble, sur vingt graines, et la chaîne des causes |
| [V4-231](231-des-causes-pour-les-faits-politiques.md) | ☑ | Opus | sans | Une cause pour chaque fait politique : naissances et chutes d'États, soulèvements, capitales, religions |
| [V4-232](232-regler-l-histoire-sur-le-banc.md) | ☑ | Opus | sans | Régler l'histoire sur le banc de cohérence : les écarts du premier passage |
| [V4-233](233-tenir-le-budget-de-l-histoire.md) | ☑ | Opus | sans | Tenir le budget de l'histoire : catastrophes, récoltes, population et politique |
