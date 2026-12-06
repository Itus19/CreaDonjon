# 0134 — Les consignes de Claude se chargent à la demande

**Date :** 2026-12-05
**Statut :** acceptée (l'auteur : « fais les corrections pour baisser la consommation de tokens », fil « Réduire la consommation de tokens Claude »). Mise en œuvre : V3.2-149 à 152.

## Contexte

L'audit du 5 décembre (`docs/audit/2026-12-05-consommation-tokens.md`) montre qu'un ticket « écran + route » faisait lire 100 000 à 160 000 jetons de documentation avant la première ligne de code : `CLAUDE.md` envoyait lire des documents entiers (`SCHEMA.md` avant chaque ticket, `SECURITE.md` pour sa seule liste du §2), et ces documents portaient leur propre historique.

## Options envisagées

- **A.** Raccourcir les documents de règles. Perd de l'information, et ne règle pas le fait qu'on les lit en entier.
- **B.** Garder les documents, mais les lire par section, sortir l'historique dans `docs/historique/`, et faire porter les « quand lire quoi » par des règles à chemins de Claude Code (`.claude/rules/*.md` avec `paths:`), chargées seulement quand la session touche les fichiers concernés.

## Décision

**B.** `CLAUDE.md` garde, toujours chargés : la langue, le projet, les 24 règles absolues mot pour mot, le cap du solo, la méthode, quand s'arrêter, ce qu'il ne faut pas faire, le vocabulaire, et une table réduite aux documents sans dossier (backlog, architecture, schéma, index des ADR, PDD, tests, specs). Les consignes propres à un dossier vivent dans `.claude/rules/` : `base-et-migrations`, `noyau`, `interface`, `routes-et-serveur`, `ia`. La saisie de règles devient le skill `saisir-regles`.

## Conséquences

- `CLAUDE.md` passe de 221 à moins de 200 lignes (18 → 15 Ko), et une session ne charge que les consignes des dossiers qu'elle touche.
- Une règle à chemin n'est pas vue tant qu'aucun fichier de son dossier n'est ouvert : pour planifier, `CLAUDE.md` dit de lire la règle du dossier visé. Après un compactage, Claude Code la recharge au prochain fichier touché.
- Un dossier nouveau qui a ses propres consignes ajoute son chemin à une règle existante, ou une règle nouvelle ; une règle absolue ne quitte jamais `CLAUDE.md`.
