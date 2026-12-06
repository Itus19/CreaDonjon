# ☑ V3.2-160 — Porter le modèle de ville et les quartiers de TownGeneratorOS · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Parties 2 et 3 du portage (ADR 0132, amendement du 6 décembre) : la ville elle-même, encore sans lien avec Azgaar. Parcelles, murailles et portes, rues et routes, quartiers typés et empreintes des bâtiments.

**À faire.**
- `Model`, `CurtainWall`, `Topology`, `Patch`, `Cutter` et les quartiers (`wards/`), sous `src/core/worldgen/ville/`.
- L'aléa appartient au modèle ; une génération ratée recommence avec la suite de l'aléa, bornée (l'original boucle sans fin) ; toute autre erreur remonte.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Même graine et mêmes options : même ville.
- [x] Des villes de 6, 15 et 40 parcelles sortent complètes, avec et sans muraille ni citadelle.

**Dépend de.** V3.2-159.

**Ce qui a été fait** (6 décembre, PR #157). `modele.ts` (`new Model({ nPatches, seed, plaza?, citadel?, walls? })`), `murailles.ts`, `topologie.ts`, `patch.ts`, `decoupe.ts`, `quartiers.ts` (13 genres, `kind` en identifiant technique). Tests dans `modele.test.ts` : déterminisme, 36 villes de trois tailles, le temple et l'administration bordent la place. Aperçu de trois villes tirées telles quelles : `plans-d-espace/villes-portees.html` dans les fichiers du projet.
