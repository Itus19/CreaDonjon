# ☐ V4-264 — Mesurer sur la Surface, récrire les budgets, et faire tenir les fourchettes par un test · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les budgets de temps sont dépassés de 2 à 16 fois sans que personne ne s'arrête, et `master` porte 15 écarts au banc (`docs/audit/2026-12-30-moteur-de-simulation.md` §3, §4.5). Une cible qu'on dépasse sans conséquence n'en est plus une. Une fois le ticket fait, les cibles viennent d'une mesure sur la machine de l'auteur, et un écart de réglage fait échouer un test.

**À faire.**
- Avec l'auteur (dix minutes) : sur la Surface, `npm run apercu:budget -- anteau.json 1 2000 1`, et le script de mesure de l'audit (histoire entière, une année de jeu, une saison, tailles). Ce geste ferme aussi V4-233.
- Récrire `specs/histoire-du-monde.md` §9 et §12.9 d'après la mesure : un budget par couche égal à la mesure plus un quart, un total, et les tailles (résumé, instantané) à la place des 150 ko et 70 ko d'origine.
- Corriger les trois fourchettes de réglage en écart sur dix graines d'Anteau (`liens_peu_frequente`, `bandes_vivantes`, `bandes_chez_les_vaincus`), ou relever la fourchette en disant pourquoi.
- Un test (`banc.test.ts`, marqué lent, hors `test:core`) qui joue les fourchettes de réglage sur une carte de taille moyenne suivie par Git : une carte générée par l'outil embarqué (V4-244), réduite au monde abstrait. Anteau reste hors du dépôt. Les temps ne sont pas dans le test (ils dépendent de la machine).
- La consigne du dossier (`.claude/rules/`) dit de lancer ce test avant de fusionner un changement de couche.

**Critères d'acceptation**
- [ ] Le tableau des mesures de la Surface est dans le ticket et dans la spec.
- [ ] `npm run apercu:budget` ne signale plus d'écart de réglage sur dix graines d'Anteau.
- [ ] Le test lent échoue si l'on dérègle une constante (vérifié une fois à la main).

**Dépend de.** L'auteur, pour la mesure.

**Ce qui a été fait** (à remplir à la clôture).
