# Backlog V3.2 — 14. Les plans d'espace

Question de l'auteur (29 novembre) : une grille viendra à terme (« je fouille la zone » autour de moi n'est pas « je fouille la rue »), mais comment l'articuler avec la génération du monde, où chaque partie a sa carte et où les détails n'existent qu'une fois découverts ?

Choix de l'auteur (fil « Concevoir la grille avec la génération du monde ») : **un plan en mètres pour chaque espace, tiré à la demande à graine fixe** (option B), puis, en seconde étape, **le plan de ville tiré à la première visite** depuis les traits d'Azgaar. Décision : ADR 0132.

## Ce qui existe (vérifié le 29 novembre)

- **La géométrie sans cases** : positions en mètres, distances, cônes, lignes, sphères (`src/core/rules/geometry.ts`, ADR 0077) ; le plan de combat à table (`PlanCombat`).
- **Qui voit qui** : lumière, sens, Invisible et Caché (`src/core/rules/perception.ts`, ADR 0078).
- **Les espaces** : le bloc `rooms` (`src/core/schemas/blocks/rooms.ts`) : identifiant, nom, description, exposition. Aucune géométrie.
- **Les indices de lieu** posés à l'arrivée en paragraphe dissimulé (V3.2-121), sans place précise dans le lieu.
- **Les graines** : `deriveSeed` (`src/core/worldgen/seed.ts`), graine de partie (ADR 0126).

## Ordre recommandé

V3.2-122 et 123 d'abord (noyau pur, testable en millisecondes). Puis 124 (ce qui change), 125 (positions dans la scène), 126 (fouille et indices), 127 (le combat sur le plan), 128 (le récit lit le plan). La seconde étape (129 à 132) commence par l'étude du portage, 129.

---


## Seconde étape : le plan de ville à la demande

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-122](122-noyau-le-plan-d-un-espace.md) | ☑ | Opus | sans | Noyau : le plan d'un espace, tiré à graine fixe |
| [V3.2-123](123-les-gabarits-d-espace.md) | ☑ | Sonnet | sans | Les gabarits d'espace |
| [V3.2-124](124-ce-qui-change-dans-un-plan.md) | ☑ | Opus | sans | Ce qui change dans un plan est mémorisé |
| [V3.2-125](125-les-positions-dans-la-scene-solo.md) | ☑ | Opus | sans | Les positions dans la scène solo |
| [V3.2-126](126-fouiller-a-portee-et-la-place.md) | ☑ | Opus | sans | Fouiller à portée, et la place des indices |
| [V3.2-127](127-le-combat-solo-sur-le-plan.md) | ☑ | Opus | sans | Le combat solo sur le plan |
| [V3.2-128](128-le-recit-lit-le-plan.md) | ☑ | Opus | **avec** | Le récit lit le plan |
| [V3.2-129](129-etude-porter-towngeneratoros.md) | ☑ | Opus | sans | Étude : porter TownGeneratorOS |
| [V3.2-159](159-porter-la-geometrie-de-towngeneratoros.md) | ☑ | Opus | sans | Porter la géométrie de TownGeneratorOS |
| [V3.2-160](160-porter-le-modele-de-ville-et-les-quartiers.md) | ☑ | Opus | sans | Porter le modèle de ville et les quartiers de TownGeneratorOS |
| [V3.2-130](130-noyau-le-plan-d-une-ville.md) | ☑ | Opus | sans | Noyau : le plan d'une ville, tiré depuis sa page |
| [V3.2-131](131-raccorder-les-lieux-du-wiki-au.md) | ☑ | Opus | sans | Raccorder les lieux du wiki au plan de ville |
| [V3.2-132](132-afficher-le-plan-de-ville-au.md) | ☑ | Sonnet | sans | Afficher le plan de ville, au fil des découvertes |
| [V3.2-163](163-marcher-dans-les-rues-de-la-ville.md) | ☑ | Opus | sans | Marcher dans les rues de la ville, d'un tronçon à l'autre |
| [V3.2-171](171-flaner-dans-les-rues-sans-but.md) | ☐ | Opus | **avec** | Flâner dans les rues, d'un tronçon à l'autre, sans but |
