# Backlog V5 — Le hors ligne

**Version :** 1.0 — 8 décembre 2026
**Ouvert à la demande de l'auteur** (fil « Mettre à plat la direction du projet », cap validé le 8 décembre, `docs/CAP.md`). **Il ne démarre pas avant la fin du backlog V4**, sauf demande de l'auteur.

## La cible

L'étape C : **la base embarquée dans l'app installée, sans Docker**, pour jouer en solo et préparer hors ligne. La base en ligne ne sert plus que de portail aux personnes qui jouent dans leur navigateur, et de nuage pour les sauvegardes de l'auteur. Puis le wiki de la table hors ligne, avec arbitrage.

Décisions : ADR 0140 (la sauvegarde la plus récente gagne), ADR 0141 (le wiki de la table hors ligne), ADR 0142 (l'app sur le poste). Lignes directrices : `specs/app-sur-le-poste.md`. Ces tickets viennent du backlog V4 (anciens V4-9 à V4-14).

## Ordre recommandé

1. **V5-1**, l'essai sans Docker, décide de la voie ; les tickets de la base embarquée s'écrivent d'après lui.
2. **V5-2 et V5-3** servent dans tous les cas (une base neuve se monte sans retouche).
3. **V5-4**, le lanceur avec Docker, est à revoir d'après V4-8 et V5-1 : il n'est plus recommandé sur une machine de 16 Go.
4. **V5-5**, l'échange des sauvegardes au lancement et à la fermeture.
5. **V5-6**, le wiki de la table hors ligne, en dernier.
6. **La carte, du monde à la pièce** (thème 3, demande de l'auteur du 30 décembre) : V5-7, l'audit, est fait ; les tickets de mise en œuvre s'écrivent après les deux choix de l'auteur (`docs/audit/2026-12-30-generation-de-carte.md` §9). Ce thème ne dépend pas de la base embarquée et peut avancer à côté.

Même format que les autres backlogs : ce fichier est l'index, chaque ticket a son fichier. Pour lire un ticket : `npm run ticket -- V5-1`.

## Tickets

| Ticket | État | Claude | IA du jeu | Titre | Ancien numéro |
|---|---|---|---|---|---|
| [V5-1](backlog-v5/01-la-base-sur-le-poste/01-essayer-la-base-sans-docker.md) | ☐ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite | V4-9 |
| [V5-2](backlog-v5/01-la-base-sur-le-poste/02-une-base-neuve-se-monte-sans-retouche.md) | ☐ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro | V4-10 |
| [V5-3](backlog-v5/01-la-base-sur-le-poste/03-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☐ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve | V4-11 |
| [V5-4](backlog-v5/01-la-base-sur-le-poste/04-le-lanceur-local-complet.md) | ☐ | Sonnet | sans | Un double-clic lance le jeu en local : base, app et fenêtre de jeu | V4-12 |
| [V5-5](backlog-v5/01-la-base-sur-le-poste/05-la-sauvegarde-la-plus-recente-gagne.md) | ☐ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne | V4-13 |
| [V5-6](backlog-v5/02-le-wiki-hors-ligne/06-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☐ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets | V4-14 |
| [V5-7](backlog-v5/03-la-carte-du-monde-a-la-piece/07-auditer-la-generation-de-carte.md) | ☑ | Fable | sans | Auditer la génération de carte : Azgaar, les projets ouverts, le zoom du monde à la pièce, le relief et la météo, les routes, les retouches du MJ | — |
