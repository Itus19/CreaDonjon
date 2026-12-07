# ☑ V3.2-264 — Un test sauté se voit à la fin de la suite · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Trois suites se sont sautées pendant des semaines sans que personne le remarque : une suite « verte » qui ne vérifie rien. Le saut doit se voir là où on le lit. Reprend V3.1-229.

**À faire.**
- Reprise de : V3.1-229 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Après une suite, on sait d'un coup d'œil ce qui n'a pas été vérifié, et pourquoi (critère repris de V3.1-229).
- [x] « La variable est posée mais le service ne répond pas » se distingue de « rien n'est configuré » (critère repris de V3.1-229).
- [x] Décider si un saut échoue en intégration continue.

**Dépend de.** rien.

**Ce qui a été fait** (2026-12-07).
- `src/server/testUtils/sautes/recapitulatif.ts` (pur, testé) range les tests sautés en trois raisons : note de `ctx.skip(note)` (configuré mais injoignable), variables `process.env.X` lues par le fichier et absentes (rien de configuré), aucune des deux (un `.skip` oublié). Les `todo` à part.
- `src/server/testUtils/sautes/rapporteur.ts`, branché dans `vitest.config.ts` et dans `npm run test:unit`, l'affiche après le bilan. Il relit `.env.test.local` puis `.env.local` comme `vitest.setup.ts`, sans toucher à `process.env`.
- Les `ctx.skip()` muets passent une note : fournisseur d'IA injoignable (`soloNarration`, `soloGmQuestion`, `openAiCompatible`), fonction `import_game_save` absente (`gameSave`).
- Décision, écrite dans `docs/TESTS.md` §1 bis : en local un saut n'échoue pas ; `TESTS_SANS_SAUT=1` le fait échouer (pour une future intégration continue, le dépôt n'en a pas).
- Vérifié : `recapitulatif.test.ts` (8 tests) ; une exécution réelle sur `srdReactions`, `gameSave`, `openAiCompatible` et un fichier provisoire `.skip`/`.todo` a affiché les trois groupes attendus ; code de sortie 1 avec `TESTS_SANS_SAUT=1`, 0 sans.
- Limite : la raison « variable absente » est lue par fichier, pas par test ; un fichier à deux conditions (ex. `engineSigning`, seconde clé) cite toutes ses variables absentes.
