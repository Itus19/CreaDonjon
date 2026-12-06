# ☐ V3.2-130 — Noyau : le plan d'une ville, tiré depuis sa page · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Le modèle porté (V3.2-159, 160) sait tirer une ville ; il reste à la tirer depuis la ville du wiki, pour que la même ville rende toujours le même plan et que ce plan respecte ce qu'Azgaar en dit (le wiki l'emporte). Partie 4 du portage (ADR 0132, amendement du 6 décembre).

**À faire.**
- Lire dans l'export d'Azgaar les traits de chaque ville (remparts, citadelle, place, temple, bidonville, port) et les garder, facultatifs, dans le bloc `settlement` ; une ville importée avant n'en a pas, et le modèle les tire alors au sort.
- `planDeVille(settlement)` pur : population vers nombre de parcelles, graine dérivée de celle de la ville, traits imposés au modèle (un temple garanti ou retiré, des taudis aux portes, une côte pour un port).
- La sortie est une donnée simple en mètres (quartiers, bâtiments, murailles, tours, portes, rues, routes, eau), sans objet du modèle ; rien n'est stocké.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le même appel rend toujours le même plan ; une ville sans remparts n'en a pas.
- [ ] Un temple, une citadelle ou un port d'Azgaar se retrouvent dans le plan.

**Dépend de.** V3.2-160.
