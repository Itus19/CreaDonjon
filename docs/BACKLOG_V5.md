# Backlog V5 — Le hors ligne, puis la carte du monde à la pièce

**Version :** 1.0 — 8 décembre 2026
**Ouvert à la demande de l'auteur** (fil « Mettre à plat la direction du projet », cap validé le 8 décembre, `docs/CAP.md`). **Il ne démarre pas avant la fin du backlog V4**, sauf demande de l'auteur.

## La cible

L'étape C : **la base embarquée dans l'app installée, sans Docker**, pour jouer en solo et préparer hors ligne. La base en ligne ne sert plus que de portail aux personnes qui jouent dans leur navigateur, et de nuage pour les sauvegardes de l'auteur. Puis le wiki de la table hors ligne, avec arbitrage.

Depuis le 30 décembre (demande de l'auteur) : **la carte, du monde à la pièce** (thème 3). Azgaar ne donne plus que la terre, l'histoire décide des villes et des routes, un palier « contrée » naît entre le monde et la ville, la météo suit le relief, le MJ retouche chaque palier. Audit : `docs/audit/2026-12-30-generation-de-carte.md`.

Décisions : ADR 0140 (la sauvegarde la plus récente gagne), ADR 0141 (le wiki de la table hors ligne), ADR 0142 (l'app sur le poste). Lignes directrices : `specs/app-sur-le-poste.md`. Ces tickets viennent du backlog V4 (anciens V4-9 à V4-14).

## Ordre recommandé

1. **V5-1**, l'essai sans Docker, décide de la voie ; les tickets de la base embarquée s'écrivent d'après lui.
2. **V5-2 et V5-3** servent dans tous les cas (une base neuve se monte sans retouche).
3. **V5-4**, le lanceur avec Docker, est à revoir d'après V4-8 et V5-1 : il n'est plus recommandé sur une machine de 16 Go.
4. **V5-5**, l'échange des sauvegardes au lancement et à la fermeture.
5. **V5-6**, le wiki de la table hors ligne, en dernier.
6. **La carte, du monde à la pièce** (thème 3, demande de l'auteur du 30 décembre) : V5-8, 9 et 10 peuvent partir tout de suite ; puis V5-11 à 15 ; V5-16 à 18 changent les histoires et attendent le banc de partie entière (V4-262). Ce thème ne dépend pas de la base embarquée et peut avancer à côté.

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
| [V5-8](backlog-v5/03-la-carte-du-monde-a-la-piece/08-une-seule-table-du-climat-par-biome.md) | ☐ | Opus | sans | Une seule table du climat par biome | — |
| [V5-9](backlog-v5/03-la-carte-du-monde-a-la-piece/09-garder-le-climat-et-le-vent-de-chaque-cellule.md) | ☐ | Opus | sans | Garder le climat et le vent de chaque cellule ; lire le climat d'un endroit quelconque | — |
| [V5-10](backlog-v5/03-la-carte-du-monde-a-la-piece/10-concevoir-les-paliers-et-les-retouches.md) | ☐ | Fable | sans | Concevoir les cinq paliers et les retouches du MJ : ADR, spécification, esquisses | — |
| [V5-11](backlog-v5/03-la-carte-du-monde-a-la-piece/11-la-contree-a-la-demande.md) | ☐ | Opus | sans | La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs | — |
| [V5-12](backlog-v5/03-la-carte-du-monde-a-la-piece/12-l-ecran-des-paliers.md) | ☐ | Sonnet | sans | L'écran des paliers : du monde à la pièce dans l'onglet Carte | — |
| [V5-13](backlog-v5/03-la-carte-du-monde-a-la-piece/13-le-plan-de-ville-lit-son-site-et-sa-societe.md) | ☐ | Opus | sans | Le plan d'une ville lit son site et sa société | — |
| [V5-14](backlog-v5/03-la-carte-du-monde-a-la-piece/14-les-retouches-du-mj.md) | ☐ | Opus | sans | Le MJ retouche la carte : le monde, la contrée et la ville | — |
| [V5-15](backlog-v5/03-la-carte-du-monde-a-la-piece/15-la-meteo-se-deplace.md) | ☐ | Opus | sans | La météo se déplace, et la saison ferme des passages | — |
| [V5-16](backlog-v5/03-la-carte-du-monde-a-la-piece/16-concevoir-les-routes-qui-naissent.md) | ☐ | Fable | sans | Concevoir les routes qui naissent et la capacité d'accueil d'une terre | — |
| [V5-17](backlog-v5/03-la-carte-du-monde-a-la-piece/17-une-terre-qui-dit-ce-qu-elle-nourrit.md) | ☐ | Opus | sans | Une terre qui dit ce qu'elle nourrit : la capacité d'accueil par cellule | — |
| [V5-18](backlog-v5/03-la-carte-du-monde-a-la-piece/18-les-routes-naissent-du-commerce.md) | ☐ | Opus | sans | Les routes naissent du commerce, sur le relief | — |
