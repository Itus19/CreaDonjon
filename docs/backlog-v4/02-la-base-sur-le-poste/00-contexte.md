# Backlog V4 — 2. La base sur le poste (l'essai)

**8 décembre 2026 :** le hors ligne passe au backlog V5 (`docs/BACKLOG_V5.md`), à la demande de l'auteur. Il ne reste ici que l'essai V4-8, conclu.

Jouer hors ligne et ne plus consommer la base en ligne en solo demande une base sur la machine. Chez l'auteur, Docker la fait tourner, mais l'essai V4-8 a montré qu'il ne laisse pas assez de mémoire à l'IA locale sur 16 Go ; pour d'autres MJ il faudra l'embarquer dans l'installateur, et V5-1 dit à quel prix. L'échange des sauvegardes de partie avec la base en ligne (ADR 0140) vient ensuite.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- **Jamais** `--linked`, jamais les clés du projet en ligne dans un script local.
- **Une migration appliquée n'est jamais modifiée** (règle 14) : V5-2 s'arrête et demande.
- **Cible locale** (règle 24) : aucune extension Postgres hors de la liste, le stockage par son interface.
- Partie solo : la sauvegarde entière la plus récente gagne, sans fusion (ADR 0140).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-8](08-essayer-la-base-locale-avec-l-ia-locale.md) | ☑ | Sonnet | **avec** | Essayer la base locale avec l'IA locale allumée |
