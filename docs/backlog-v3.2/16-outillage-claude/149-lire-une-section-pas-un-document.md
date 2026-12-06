# ☑ V3.2-149 — Lire une section, pas un document · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Le levier le plus rentable, sans risque : les mêmes règles, lues par morceaux.

- `package.json` : `npm run ticket -- V3.2-147` affiche le seul ticket demandé (du titre `### … V3.2-147 —` au titre suivant), quel que soit le backlog (V3, V3.1, V3.2). Script Node sans dépendance dans `scripts/`.
- `package.json` : `npm run test:unit` = `vitest run --project unit`, avec un reporter court qui ne détaille que les échecs.
- `CLAUDE.md`, « Méthode de travail » : « vérifie qu'il ne contredit rien dans `docs/SCHEMA.md` » devient « lis dans `docs/SCHEMA.md` les sections des tables que le ticket touche (sommaire au §0) ». La table des documents dit, pour `SECURITE.md`, « la liste de contrôle du §2 », pour le backlog, « le ticket seul (`npm run ticket`) ».
- `CLAUDE.md`, « Avant de dire qu'une tâche est terminée » : en itérant, `npm run test:unit` ou le fichier touché ; la suite complète une fois avant de pousser (inchangé).

**Critères d'acceptation**
- [x] `npm run ticket -- V3.2-140` n'affiche que V3.2-140 ; un numéro inconnu le dit et sort en erreur.
- [x] `npm run test:unit` ne lance aucun fichier `*.integration.test.ts`.
- [x] `CLAUDE.md` ne demande plus de lire un document entier quand une section suffit.

**Fait le 5 décembre** (PR #138) : `scripts/ticket.mjs` (V3, V3.1 et V3.2), `npm run test:unit` (5 255 tests, 90 s, aucun fichier d'intégration), `CLAUDE.md` renvoie aux sections de `SCHEMA.md`, au §2 de `SECURITE.md` et au ticket seul. Les planches du catalogue restent lues en entier jusqu'à V3.2-153.
