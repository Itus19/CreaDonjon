# Backlog V4 — 10. Une grammaire pour les mécaniques

Demande de l'auteur (18 décembre 2026) : à force d'esquisses, une mécanique à la fois, les boutons et les fenêtres se sont dispersés. Réunir le plus de règles possible sous les mêmes boutons, aux mêmes endroits.

Conception : `specs/grammaire-des-mecaniques.md`, ADR 0179. État des lieux et esquisses de principe : page « Une seule grammaire pour les mécaniques de jeu » (fichiers du projet, `unifier-les-mecaniques/esquisses.html`).

## Les règles qui tiennent

- **Sept formes, pas une de plus** sans ADR : la demande, la rangée d'action, le geste sur le plan, la capsule du tour, l'option au jet, la pastille sur la créature, l'outil du MJ hors combat.
- **La brique choisit la forme** (tableau du §3 de la grammaire) ; tout ticket qui montre une mécanique écrit « Forme : … ».
- **Aucun changement du moteur ni de la base** dans ce thème : ce sont les écrans qui convergent (une exception demandée par l'auteur : la brique « option au jet » de V4-211). Aucune requête de plus (`docs/QUOTAS.md`).
- **Le code fait foi pour l'apparence** : converger ne redessine rien, sauf les deux maquettes prévues (V4-202, V4-209).

## Ordre

V4-200 (la grammaire, fait) s'applique tout de suite aux tickets nouveaux. Les chantiers partent **après le bloc « Toutes les règles jouables »** (choix de l'auteur du 18 décembre 2026) : V4-201 (la planche), puis la demande (V4-202, 203, 204), la rangée (V4-205, 206), la capsule (V4-207), V4-211, et le plan en dernier (V4-208, 209, 210), quand les fils sur les murs et les lumières ont fusionné.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-200](200-ecrire-la-grammaire-des-mecaniques.md) | ☑ | Fable | sans | Écrire la grammaire des mécaniques : état des lieux, sept formes, ADR et tickets |
| [V4-201](201-la-planche-mecaniques-du-catalogue.md) | ☑ | Sonnet | sans | La planche « Mécaniques » du catalogue : les sept formes côte à côte |
| [V4-202](202-la-demande-une-carte-commune.md) | ☑ | Opus | sans | La demande : une seule carte pour toute question posée par le jeu |
| [V4-203](203-les-demandes-de-la-table-sur-la-carte-commune.md) | ☐ | Sonnet | sans | À la table, toutes les demandes passent par la carte commune |
| [V4-204](204-les-demandes-du-solo-sur-la-carte-commune.md) | ☐ | Sonnet | sans | En solo, toutes les demandes passent par la carte commune du fil |
| [V4-205](205-la-rangee-d-action-commune.md) | ☐ | Sonnet | sans | La rangée d'action : un seul composant, les rangées des monstres d'abord |
| [V4-206](206-les-autres-rangees-sur-le-composant-commun.md) | ☐ | Sonnet | sans | Les autres rangées passent sur le composant commun |
| [V4-207](207-la-capsule-du-tour-commune.md) | ☐ | Sonnet | sans | La capsule du tour : la même à la table et en solo |
| [V4-208](208-le-plan-decoupe-en-calques.md) | ☐ | Opus | sans | Le plan découpé en calques, sans rien changer à l'écran |
| [V4-209](209-la-barre-d-outils-et-le-mode-de-pose.md) | ☐ | Opus | sans | Le plan : une barre d'outils et un seul mode de pose |
| [V4-210](210-terrain-pieges-et-lumiere-dans-la-barre.md) | ☐ | Sonnet | sans | Terrain, pièges et lumière entrent dans la barre du plan |
| [V4-211](211-les-ressources-de-classe-en-pastilles-communes.md) | ☑ | Opus | sans | Les ressources de classe en pastilles, sans fichier par classe |
