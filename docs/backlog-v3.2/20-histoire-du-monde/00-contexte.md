# Backlog V3.2 — 20. L'histoire du monde simulée

Demande de l'auteur (7 décembre, fil « Régler l'âge, le calendrier et l'âge du monde ») : un vrai moteur qui simule l'histoire sur l'âge du monde choisi (300 à 2 000 ans) : la montée et la chute des États, l'économie, les guerres, les migrations et l'émigration, la température, les catastrophes naturelles. Spec : `specs/histoire-du-monde.md` ; décision : ADR 0137.

## Ce qui existe

- Le monde abstrait (`src/core/worldgen/world.ts`) et l'import Azgaar (`azgaar/import.ts`).
- La couche 1 (`history/simulate.ts`) : fondations, guerres sans effet, fins de règne ; plafond de 500 événements.
- Les couches 2 et 3 (`history/lineages.ts`, V3.2-146) : maisons, souverains, usurpations, exils ; le tamis des rancunes (V3.2-115).
- Après le présent (ADR 0135) : `history/apres.ts` (règnes) et `history/guerresApres.ts` (guerres, conquêtes, villes).
- L'âge du monde réglable au curseur : V3.2-184 (thème 11).

## Les règles qui tiennent

- La méthode de Dwarf Fortress, pas son contenu (ADR 0104 §7). Le moteur décide, l'IA raconte (règles 8 et 9).
- Chaque partie a son monde, et rien ne suppose une carte particulière (ADR 0126).
- Noyau pur et déterministe (règle 19) ; jamais lancé dans une route (ADR 0109, G3).
- L'histoire est réservée au MJ : la personne qui joue la découvre en jouant (règle 5, ADR 0104 §3).

## Modèle

L'auteur a choisi le 7 décembre de confier à Fable la **conception** de la suite du chantier (V3.2-187 à 201), pas son code : Fable a écrit les règles communes (spec §12) et les lignes directrices de chaque ticket (formules de départ, champs d'état, pièges, cibles de réglage, tests) ; Opus code d'après elles, un ticket par PR. Si une ligne directrice se révèle fausse à l'usage, on la corrige dans le ticket et on le dit dans « Ce qui a été fait » ; les cibles de réglage (spec §12.8) ne se changent qu'avec l'accord de l'auteur.

## Choix de l'auteur (7 décembre)

- **H1 : A**, le passé est libre, le présent de la carte est tenu (convergence, V3.2-192).
- **H2 : c**, la frise, une section « Histoire » des pages, les royaumes disparus et les ruines, et des figures avec leur page (V3.2-194, V3.2-200).
- **H3 : 2**, le même moteur tourne pendant l'absence et à chaque année de jeu (V3.2-196) ; une ville où arrive le personnage est rattrapée à la saison (V3.2-201, précision de l'auteur).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-185](185-spec-et-adr-du-moteur-d-histoire.md) | ☐ | Opus | sans | Concevoir le moteur d'histoire : spec et ADR |
| [V3.2-186](186-le-pas-annuel-et-l-etat-du-monde.md) | ☑ | Opus | sans | Le noyau : l'état du monde simulé, le pas annuel et le journal |
| [V3.2-187](187-le-climat-et-les-recoltes.md) | ☐ | Opus | sans | Le climat et les récoltes : siècles froids, sécheresses, hivers volcaniques |
| [V3.2-188](188-les-catastrophes.md) | ☐ | Opus | sans | Les catastrophes : crues, séismes, éruptions, incendies, épidémies qui voyagent |
| [V3.2-189](189-la-population-et-les-migrations.md) | ☐ | Opus | sans | La population et les migrations : croissance, réfugiés, peuples mêlés, ruines |
| [V3.2-190](190-l-economie.md) | ☐ | Opus | sans | L'économie : production, commerce par les routes, trésors, âges d'or et crises |
| [V3.2-191](191-la-politique-et-les-guerres.md) | ☐ | Opus | sans | La politique : guerres aux effets réels, révoltes, sécessions, effondrements |
| [V3.2-192](192-tenir-le-present-de-la-carte.md) | ☐ | Opus | sans | Tenir le présent de la carte : convergence et règlement final |
| [V3.2-193](193-le-tamis-et-la-frise.md) | ☐ | Opus | sans | Le tamis et la frise : ce qu'on raconte, siècle par siècle |
| [V3.2-194](194-le-wiki-recoit-l-histoire.md) | ☐ | Opus | sans | Le wiki reçoit l'histoire : section Histoire, royaumes disparus, ruines |
| [V3.2-195](195-le-present-du-jeu-herite-de-l-histoire.md) | ☐ | Opus | sans | Le présent du jeu hérite de l'histoire : richesse, fléaux, peuples, climat |
| [V3.2-196](196-le-meme-moteur-apres-le-present.md) | ☐ | Opus | sans | Le même moteur après le présent : pendant l'absence et à chaque année de jeu |
| [V3.2-197](197-simuler-dans-un-web-worker.md) | ☐ | Opus | sans | La simulation tourne dans un Web Worker, avec une barre d'avancement |
| [V3.2-198](198-la-frise-filtree-et-la-carte-a-une-date.md) | ☐ | Opus | sans | La frise filtrée par genre, et la carte à une date |
| [V3.2-199](199-religions-legendes-et-artefacts.md) | ☐ | Opus | sans | Couche 4 : religions qui se répandent, légendes, artefacts |
| [V3.2-200](200-les-figures-de-l-histoire.md) | ☐ | Opus | sans | Les figures de l'histoire : généraux, chefs de révolte, fondateurs, héros |
| [V3.2-201](201-le-rattrapage-a-l-arrivee-dans-une-ville.md) | ☐ | Opus | sans | Arriver dans une ville rattrape ce qu'elle a vécu depuis la dernière simulation |
