# Backlog V4 — 5. Toutes les règles jouables

Le pilier « durée » du cap (`docs/CAP.md` §3) : un jeu qui tient 100 à 300 heures demande que le moteur applique seul **toutes** les règles de D&D 2024, à tous les niveaux (ADR 0059, ADR 0100). Le relevé du dépôt (`docs/couverture-srd.md`) en est loin : 7 % des aptitudes et dons, 22 % des sorts, aucun objet magique, 17 % des monstres, 13 % des états.

Demande de l'auteur (8 décembre) : toutes les classes et sous-classes jouables à 100 %, les siennes comprises, et chaque phase d'un tour prise en compte (action, action bonus, réaction).

Demande du 9 décembre : d'abord mettre tout le Manuel des joueurs 2024 dans la variante de la table, avec ses fiches et la création de personnage, pour jouer avec les joueuses (V4-53, le plus urgent) ; puis ramener toutes les mécaniques à des briques communes (V4-54). Le même jour, l'auteur demande de commencer par les sorts : une fiche de sort standard et un outil pour en créer (V4-55), puis la même chose pour les dons et aptitudes, les classes et sous-classes, les espèces et historiques, les objets et les créatures (V4-56 à V4-60), avec un seul éditeur de fiche pour tous.

## Les règles qui tiennent

- **Le contenu de règles est de la donnée** : le SRD 5.2.1 en français est dans le dépôt (CC BY 4.0, `NOTICE.md`) ; ce qui vient des livres de l'auteur vit en base ou dans `data/personnel/`, jamais dans Git (skill `saisir-regles`).
- **La mécanique va dans les briques typées** ; le moteur ne connaît que les briques (`docs/etude-regles-jouables.md`). Une brique qui manque est un ticket de moteur, pas un cas particulier.
- **Jamais l'IA pour trancher une règle** (règle 8). Une règle ouverte se résout par un choix contraint ou une table.
- Ce chantier vit surtout dans `src/core` : tests d'abord, sans base ni Vercel.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-30](30-inventorier-les-regles-jouables.md) | ☐ | Opus | sans | Inventorier les règles jouables et planifier le chantier, classe par classe |
| [V4-53](53-les-regles-du-manuel-a-la-table.md) | ☐ | Opus | sans | Les règles du Manuel 2024 dans la variante de la table : fiches du wiki et création de personnage |
| [V4-54](54-des-briques-communes-pour-toutes-les-mecaniques.md) | ☐ | Opus | sans | Relire toutes les mécaniques et les ramener à des briques communes |
| [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md) | ☐ | Opus | sans | Une fiche de sort standard, en peu de blocs, et un outil pour créer ses sorts |
| [V4-56](56-des-fiches-de-dons-et-d-aptitudes-standard.md) | ☐ | Opus | sans | Des fiches de dons, d'aptitudes et d'états standard, et leur création |
| [V4-57](57-des-fiches-de-classes-et-sous-classes-standard.md) | ☐ | Opus | sans | Des fiches de classes et de sous-classes standard, et leur création |
| [V4-58](58-des-fiches-d-especes-et-d-historiques-standard.md) | ☐ | Opus | sans | Des fiches d'espèces et d'historiques standard, et leur création |
| [V4-59](59-des-fiches-d-objets-standard.md) | ☐ | Opus | sans | Des fiches d'objets magiques et d'équipement standard, et leur création (dont le parchemin de sort) |
| [V4-60](60-des-fiches-de-creatures-standard.md) | ☐ | Opus | sans | Des fiches de créatures standard, et leur création |
