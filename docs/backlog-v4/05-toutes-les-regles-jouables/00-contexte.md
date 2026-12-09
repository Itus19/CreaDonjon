# Backlog V4 — 5. Toutes les règles jouables

Le pilier « durée » du cap (`docs/CAP.md` §3) : un jeu qui tient 100 à 300 heures demande que le moteur applique seul **toutes** les règles de D&D 2024, à tous les niveaux (ADR 0059, ADR 0100). Le relevé du dépôt (`docs/couverture-srd.md`) en est loin : 7 % des aptitudes et dons, 22 % des sorts, aucun objet magique, 17 % des monstres, 13 % des états.

Demande de l'auteur (8 décembre) : toutes les classes et sous-classes jouables à 100 %, les siennes comprises, et chaque phase d'un tour prise en compte (action, action bonus, réaction).

Demande du 9 décembre : d'abord mettre tout le Manuel des joueurs 2024 dans la variante de la table, avec ses fiches et la création de personnage, pour jouer avec les joueuses (V4-53, le plus urgent) ; puis ramener toutes les mécaniques à des briques communes (V4-54). Le même jour, l'auteur demande de commencer par les sorts : une fiche de sort standard et un outil pour en créer (V4-55), puis la même chose pour les dons et aptitudes, les classes et sous-classes, les espèces et historiques, les objets et les créatures (V4-56 à V4-60), avec un seul éditeur de fiche pour tous.

Relecture du 9 décembre (Fable, `docs/audit/2026-12-09-relecture-regles-jouables.md`) : les lignes directrices du vocabulaire unique et de l'éditeur sont dans `specs/editeur-de-fiche.md` ; V4-61 prend une fois la décision du vocabulaire, V4-62 finit le Manuel après V4-53.

## L'ordre

1. V4-53, tout de suite ; V4-30 en même temps.
2. V4-62, puis V4-54 (le catalogue de briques, sur un échantillon).
3. V4-61 (le vocabulaire unique dans le noyau).
4. V4-55 (sorts), puis V4-56 (dons, aptitudes, états).
5. V4-57, V4-58, V4-59, V4-60 : V4-59 peut se faire à côté de V4-57 ou V4-58.
6. V4-63 : l'éditeur de fiche unique, quand toutes les fiches sont restructurées.

Inventaire V4-30 (9 décembre, `docs/audit/2026-12-09-inventaire-regles-jouables.md`) : en solo un tour n'est qu'un geste ; V4-64 (le tour en plusieurs gestes), puis V4-65 à V4-68 (réactions, actions communes) passent **avant** toute classe complète. V4-69 trie les fiches 2014 restées dans le ruleset. Ordre des classes proposé : guerrier, roublard, magicien, puis les autres ; l'auteur a choisi le guerrier en premier (V4-70).

Décisions de l'auteur du 9 décembre : ce chantier avance en parallèle du récit, une famille à la fois ; le texte entier des règles personnelles va en base ; le vocabulaire commun est celui des aptitudes, étendu ; les fiches d'abord, l'outil de création ensuite.

## Les règles qui tiennent

- **Le contenu de règles est de la donnée** : le SRD 5.2.1 en français est dans le dépôt (CC BY 4.0, `NOTICE.md`) ; ce qui vient des livres de l'auteur vit en base ou dans `data/personnel/`, jamais dans Git (skill `saisir-regles`).
- **La mécanique va dans les briques typées** ; le moteur ne connaît que les briques (`docs/etude-regles-jouables.md`). Une brique qui manque est un ticket de moteur, pas un cas particulier.
- **Jamais l'IA pour trancher une règle** (règle 8). Une règle ouverte se résout par un choix contraint ou une table.
- Ce chantier vit surtout dans `src/core` : tests d'abord, sans base ni Vercel.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-30](30-inventorier-les-regles-jouables.md) | ☑ | Opus | sans | Inventorier les règles jouables et planifier le chantier, classe par classe |
| [V4-53](53-les-regles-du-manuel-a-la-table.md) | ☐ | Opus | sans | Les règles du Manuel 2024 dans la variante de la table : fiches du wiki et création de personnage |
| [V4-54](54-des-briques-communes-pour-toutes-les-mecaniques.md) | ☐ | Opus | sans | Relire toutes les mécaniques et les ramener à des briques communes |
| [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md) | ☐ | Opus | sans | Une fiche de sort standard, en peu de blocs |
| [V4-56](56-des-fiches-de-dons-et-d-aptitudes-standard.md) | ☐ | Opus | sans | Des fiches de dons, d'aptitudes et d'états standard |
| [V4-57](57-des-fiches-de-classes-et-sous-classes-standard.md) | ☐ | Opus | sans | Des fiches de classes et de sous-classes standard |
| [V4-58](58-des-fiches-d-especes-et-d-historiques-standard.md) | ☐ | Opus | sans | Des fiches d'espèces et d'historiques standard |
| [V4-59](59-des-fiches-d-objets-standard.md) | ☐ | Opus | sans | Des fiches d'objets magiques et d'équipement standard (dont le parchemin de sort) |
| [V4-60](60-des-fiches-de-creatures-standard.md) | ☐ | Opus | sans | Des fiches de créatures standard |
| [V4-61](61-un-seul-vocabulaire-d-effets.md) | ☐ | Opus | sans | Un seul vocabulaire d'effets dans le noyau : l'ADR, les schémas, la lecture des anciennes fiches (lignes directrices : Fable) |
| [V4-62](62-le-reste-du-manuel.md) | ☐ | Opus | sans | Le reste du Manuel 2024 dans la variante de la table : 24 sous-classes, 12 historiques, l'aasimar |
| [V4-63](63-l-editeur-de-fiche-unique.md) | ☐ | Opus | sans | L'éditeur de fiche unique : créer et modifier ses règles, toutes familles (lignes directrices : Fable) |
| [V4-64](64-le-tour-solo-en-plusieurs-gestes.md) | ☐ | Opus | sans | Le tour du personnage en solo, en plusieurs gestes : action, action bonus, déplacement, Attaque supplémentaire |
| [V4-65](65-attaques-d-opportunite-et-reactions-des-pnj.md) | ☐ | Opus | sans | Les attaques d'opportunité et les réactions des PNJ et des monstres |
| [V4-66](66-esquiver-se-desengager-foncer-aider.md) | ☐ | Opus | sans | Esquiver, Se désengager, Foncer et Aider, jouées par le moteur |
| [V4-67](67-se-tenir-pret.md) | ☐ | Opus | sans | Se tenir prêt |
| [V4-68](68-la-lutte-et-la-bousculade.md) | ☐ | Opus | sans | La lutte et la bousculade, et l'état Empoigné |
| [V4-69](69-trier-les-aptitudes-venues-de-2014.md) | ☐ | Opus | sans | Trier les fiches d'aptitude venues de la base 2014 |
| [V4-70](70-le-guerrier-complet.md) | ☐ | Opus | sans | Le guerrier complet, niveaux 1 à 20, Champion compris |
