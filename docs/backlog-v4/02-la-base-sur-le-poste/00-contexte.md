# Backlog V4 — 2. La base sur le poste

Jouer hors ligne et ne plus consommer la base en ligne en solo demande une base sur la machine. Chez l'auteur, Docker la fait tourner, mais l'essai V4-8 a montré qu'il ne laisse pas assez de mémoire à l'IA locale sur 16 Go ; pour d'autres MJ il faudra l'embarquer dans l'installateur, et V4-9 dit à quel prix. L'échange des sauvegardes de partie avec la base en ligne (ADR 0140) vient ensuite.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- **Jamais** `--linked`, jamais les clés du projet en ligne dans un script local.
- **Une migration appliquée n'est jamais modifiée** (règle 14) : V4-10 s'arrête et demande.
- **Cible locale** (règle 24) : aucune extension Postgres hors de la liste, le stockage par son interface.
- Partie solo : la sauvegarde entière la plus récente gagne, sans fusion (ADR 0140).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-8](08-essayer-la-base-locale-avec-l-ia-locale.md) | ☑ | Sonnet | **avec** | Essayer la base locale avec l'IA locale allumée |
| [V4-9](09-essayer-la-base-sans-docker.md) | ☐ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite |
| [V4-10](10-une-base-neuve-se-monte-sans-retouche.md) | ☐ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro |
| [V4-11](11-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☐ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve |
| [V4-12](12-le-lanceur-local-complet.md) | ☐ | Sonnet | sans | Un double-clic lance le jeu en local : base, app et fenêtre de jeu |
| [V4-13](13-la-sauvegarde-la-plus-recente-gagne.md) | ☐ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne |
