# Backlog V3.2 — 15. Le rendu des cartes

Question de l'auteur (5 décembre) : un rendu en caractères colorés à la Dwarf Fortress conviendrait-il aux cartes, ou fait-il perdre du visuel pour rien face à Azgaar ? Une démo jouable compare les deux habillages sur les mêmes données : https://claude.ai/artifact/AcxzegBPwYesirmwjK9aVL

Choix de l'auteur (fil « Comparer rendu ASCII et carte Azgaar ») : **l'hybride**. La carte du monde dessinée façon Azgaar ; les plans d'espace dessinés sur leur trame, avec un caractère pour tout objet qui n'a pas encore de dessin. Décision : ADR 0133.

## Ce qui existe (vérifié le 5 décembre)

- **La carte gardée** : le bloc `generated_world` (`src/core/schemas/blocks/generatedWorld.ts`) garde le monde abstrait (villes, États, liens), **sans aucune géométrie** : ni cellules, ni côtes, ni rivières.
- **Les plans d'espace** : spécifiés par l'ADR 0132 et V3.2-122 à 132, pas encore construits.
- **Qui voit qui** : niveaux de lumière et sens (`src/core/rules/perception.ts`, ADR 0078), sans calcul de ligne de vue sur un plan.
- **Le plan de combat à table** : `components/shell/combat/PlanCombat.tsx`.
- **La démo** : un lancer d'ombres, une carte de lumière par case et le dessin des deux habillages, en canvas 2D sans bibliothèque. Copie dans les fichiers du projet (`apercu-ascii/index.html`) : elle sert de croquis, pas de code à reprendre tel quel.

## Ordre recommandé

V3.2-139 dès que V3.2-122 est fusionné, puis 140. Pour la carte du monde : 141, puis 142, puis 143. Les deux suites sont indépendantes.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-139](139-noyau-la-lumiere-et-la-vision.md) | ☑ | Opus | sans | Noyau : la lumière et la vision sur la trame d'un plan |
| [V3.2-140](140-dessiner-un-plan-d-espace-avec.md) | ☑ | Sonnet | sans | Dessiner un plan d'espace, avec repli sur un caractère |
| [V3.2-141](141-garder-la-geometrie-de-la-carte.md) | ☑ | Opus | sans | Garder la géométrie de la carte à l'import |
| [V3.2-142](142-la-carte-du-monde-dessinee-limitee.md) | ☑ | Opus | sans | La carte du monde dessinée, limitée à ce que sait le personnage |
| [V3.2-143](143-les-calques-de-la-carte-le.md) | ☑ | Sonnet | sans | Les calques de la carte : le groupe, le brouillard de guerre, la météo, le jour et la nuit |
