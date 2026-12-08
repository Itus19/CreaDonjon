# Backlog V4 — 5. Toutes les règles jouables

Le pilier « durée » du cap (`docs/CAP.md` §3) : un jeu qui tient 100 à 300 heures demande que le moteur applique seul **toutes** les règles de D&D 2024, à tous les niveaux (ADR 0059, ADR 0100). Le relevé du dépôt (`docs/couverture-srd.md`) en est loin : 7 % des aptitudes et dons, 22 % des sorts, aucun objet magique, 17 % des monstres, 13 % des états.

Demande de l'auteur (8 décembre) : toutes les classes et sous-classes jouables à 100 %, les siennes comprises, et chaque phase d'un tour prise en compte (action, action bonus, réaction).

## Les règles qui tiennent

- **Le contenu de règles est de la donnée** : le SRD 5.2.1 en français est dans le dépôt (CC BY 4.0, `NOTICE.md`) ; ce qui vient des livres de l'auteur vit en base ou dans `data/personnel/`, jamais dans Git (skill `saisir-regles`).
- **La mécanique va dans les briques typées** ; le moteur ne connaît que les briques (`docs/etude-regles-jouables.md`). Une brique qui manque est un ticket de moteur, pas un cas particulier.
- **Jamais l'IA pour trancher une règle** (règle 8). Une règle ouverte se résout par un choix contraint ou une table.
- Ce chantier vit surtout dans `src/core` : tests d'abord, sans base ni Vercel.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-30](30-inventorier-les-regles-jouables.md) | ☐ | Opus | sans | Inventorier les règles jouables et planifier le chantier, classe par classe |
