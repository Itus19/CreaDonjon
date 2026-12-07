# ☑ V3.2-265 — Le registre des migrations dit la vérité · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Dix migrations ont été appliquées à la main sans être inscrites au registre, et deux migrations portent le même numéro `20261108120000`. `supabase db push` devient dangereux. Reprend V3.1-228.

**À faire.**
- Reprise de : V3.1-228 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] `supabase migration list --remote` ne montre plus d'écart, ou la procédure est écrite : procédure écrite (`docs/SCHEMA.md` §0.3) ; l'alignement du registre en ligne attend que l'auteur colle les deux requêtes.
- [x] Plus aucun doublon de numéro dans `supabase/migrations/` (critère repris de V3.1-228).

**Dépend de.** rien.

**Ce qui a été fait** (2026-12-07).
- Décision : on garde le registre aligné (option A de V3.1-228), parce que `db push`, `db reset` et la base embarquée de V4 s'y fient. Procédure dans `docs/SCHEMA.md` §0.3 : chaque migration montrée à l'auteur finit par sa ligne d'inscription au registre, jamais écrite dans le fichier ; règle de dossier `.claude/rules/base-et-migrations.md` mise à jour.
- `scripts/registre-migrations.mjs` (`npm run migrations:registre`) imprime la requête qui montre l'écart dans les deux sens, et, avec `inscrire`, l'inscription de versions déjà appliquées. Aucune connexion : le SQL se colle dans l'éditeur. Refuse de tourner sur un numéro en double.
- `20261108120000_player_save_requests.sql` renommé `20261108120001_…` (contenu identique, ordre d'exécution inchangé : il passait déjà après `combat_positions`). `src/server/testUtils/migrationsNumerotees.test.ts` garde le nommage et l'unicité des numéros.
- Les dix migrations de V3.1-228 et `20261108120001` vérifiées en base par l'API le 7 décembre (tables, colonnes, `submit_journal_assignment`) : présentes.
- La requête d'écart, collée par l'auteur le 7 décembre, a montré 30 versions absentes du registre, aucune absente du dépôt : les onze de novembre et dix-neuf récentes (`20261118120000` à `20261208090000`). Vingt-huit vérifiées par l'API (tables, colonnes, fonctions appelées à vide, données réordonnées). Les deux qui ne se lisent pas par l'API (`20261124160000`, index ; `20261126160000`, contrainte `works_at`) ne s'inscrivent que si le catalogue montre leur effet.
- Reste : l'auteur colle l'inscription, puis relance la requête d'écart, qui doit être vide.
