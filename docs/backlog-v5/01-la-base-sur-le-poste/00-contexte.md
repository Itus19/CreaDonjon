# Backlog V5 — 1. La base sur le poste

Jouer hors ligne et ne plus consommer la base en ligne en solo demande une base sur la machine. Chez l'auteur, Docker la fait tourner, mais l'essai V4-8 (backlog V4) a montré qu'il ne laisse pas assez de mémoire à l'IA locale sur 16 Go ; pour d'autres MJ il faudra l'embarquer dans l'installateur, et V5-1 dit à quel prix. L'échange des sauvegardes de partie avec la base en ligne (ADR 0140) vient ensuite.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- **Jamais** `--linked`, jamais les clés du projet en ligne dans un script local.
- **Une migration appliquée n'est jamais modifiée** (règle 14) : V5-2 s'arrête et demande.
- **Cible locale** (règle 24) : aucune extension Postgres hors de la liste, le stockage par son interface.
- Partie solo : la sauvegarde entière la plus récente gagne, sans fusion (ADR 0140).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V5-1](01-essayer-la-base-sans-docker.md) | ☑ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite |
| [V5-2](02-une-base-neuve-se-monte-sans-retouche.md) | ☑ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro |
| [V5-3](03-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☑ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve |
| [V5-4](04-le-lanceur-local-complet.md) | — | Sonnet | sans | Un double-clic lance le jeu en local (**remplacé** par V5-66 et la suite du thème) |
| [V5-5](05-la-sauvegarde-la-plus-recente-gagne.md) | ☐ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne |
| [V5-66](66-les-pieces-de-la-base-dans-l-installateur.md) | ☑ | Opus | sans | Les pièces de la base dans l'installateur |
| [V5-67](67-l-app-installee-demarre-et-arrete-sa-base.md) | ☑ | Opus | sans | L'app installée démarre, surveille et arrête sa base |
| [V5-69](69-les-fichiers-sur-le-disque.md) | ☐ | Opus | sans | Les images et les cartes se rangent sur le disque |
| [V5-70](70-les-migrations-de-la-base-du-poste.md) | ☐ | Opus | sans | Les migrations s'appliquent à la base du poste à chaque mise à jour |
| [V5-71](71-le-premier-demarrage-de-la-base.md) | ☐ | Sonnet | sans | Le premier démarrage : les règles et l'écran d'attente |
| [V5-72](72-la-table-en-ligne-le-solo-sur-la-machine.md) | ☐ | Opus | sans | La table en ligne, le solo sur la machine : deux bases dans une app |
| [V5-73](73-copier-ses-regles-personnelles.md) | ☐ | Opus | sans | Copier ses règles personnelles depuis la table |
| [V5-74](74-descendre-ses-parties-sur-la-machine.md) | ☐ | Sonnet | sans | Descendre ses parties solo sur la machine |
| [V5-75](75-les-traductions-officielles-dans-un-fichier.md) | ☐ | Opus | sans | Les règles du SRD en français sur une base neuve |
| [V5-76](76-l-identite-du-poste-hors-ligne.md) | ☐ | Opus | sans | L'identité du poste hors ligne, et la signature du moteur faite sur place |

## L'ordre

L'auteur a choisi le 1er janvier 2027 d'embarquer la base avec l'app (la voie 1 de V5-1), à côté du reste. V5-66 et V5-67 d'abord, sans effet sur les parties en cours ; puis V5-69, 70, 75 et 76 dans n'importe quel ordre ; V5-71 ; V5-72, le plus délicat ; enfin V5-73, V5-74 et V5-5. **V5-4 (le lanceur avec Docker) est remplacé par V5-66 et la suite du thème** : ne le prends pas.
