# ☑ V3.2-130 — Noyau : le plan d'une ville, tiré depuis sa page · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Le modèle porté (V3.2-159, 160) sait tirer une ville ; il reste à la tirer depuis la ville du wiki, pour que la même ville rende toujours le même plan et que ce plan respecte ce qu'Azgaar en dit (le wiki l'emporte). Partie 4 du portage (ADR 0132, amendement du 6 décembre).

**À faire.**
- Lire dans l'export d'Azgaar les traits de chaque ville (remparts, citadelle, place, temple, bidonville, port) et les garder, facultatifs, dans le bloc `settlement` ; une ville importée avant n'en a pas, et le modèle les tire alors au sort.
- `planDeVille(settlement)` pur : population vers nombre de parcelles, graine dérivée de celle de la ville, traits imposés au modèle (un temple garanti ou retiré, des taudis aux portes, une côte pour un port).
- La sortie est une donnée simple en mètres (quartiers, bâtiments, murailles, tours, portes, rues, routes, eau), sans objet du modèle ; rien n'est stocké.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le même appel rend toujours le même plan ; une ville sans remparts n'en a pas.
- [x] Un temple, une citadelle ou un port d'Azgaar se retrouvent dans le plan.

**Dépend de.** V3.2-160.

**Ce qui a été fait** (6 décembre). `src/core/worldgen/ville/planDeVille.ts` : `planDeVille({ seed, population, townFeatures? })` rend un `TownPlan` en mètres (quartiers et leurs bâtiments, muraille, citadelle, place, rues, eau, rayon) ; `patchCountFor` donne 6, 10, 15, 24 ou 40 parcelles selon la population. Le bloc `settlement` gagne `townFeatures` (facultatif, sans changement de version), lu dans l'export d'Azgaar (`import.ts`). Le modèle gagne trois options qui ne sont pas dans l'original : un temple garanti ou retiré, des taudis aux portes, et une côte (les parcelles au-delà de la ville, du côté tiré de la graine, deviennent la mer). Mesure : l'unité du modèle vaut environ 2,5 m, pas 1 m (`METRES_PER_UNIT`, noté dans l'ADR 0132). Critères vérifiés dans `planDeVille.test.ts` et `import.test.ts`. Le côté de la mer est tiré au sort, Azgaar ne le donnant pas dans les champs lus ; le lire depuis la cellule du port reste possible plus tard. Aperçu : `plans-d-espace/villes-portees.html` dans les fichiers du projet.
