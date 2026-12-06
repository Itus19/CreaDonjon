# ☑ V3.2-132 — Afficher le plan de ville, au fil des découvertes · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le plan de ville s'affiche dans le volet de la carte, dessiné selon l'ADR 0133 (V3.2-140) ; seules les rues et les bâtiments découverts sont dessinés (brouillard de guerre, ADR 0117), filtrés côté serveur.
- Le service lit la ville (bloc `settlement`) et ses lieux (relation `part_of`, genre par `placeTypeOf`, dans l'ordre de création), puis appelle `planDeVille` et `batimentsDesLieux` (V3.2-130, 131).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Un bâtiment non découvert n'est jamais envoyé au client.

**Dépend de.** V3.2-131.

**Ce qui a été fait** (6 décembre).
- **Filtre et route (Opus).** `src/core/worldgen/ville/vueDeVille.ts` (`vueDeVilleConnue`) garde la muraille, la place, l'eau, les bâtiments des lieux découverts et celui où l'on est, et seulement les tronçons de rue devant eux. Aucun bâtiment anonyme ni non découvert ne part, ni sa forme ni son nom.
- **Service.** `src/server/services/villeConnue.ts` trouve la ville par la chaîne `part_of` de la scène et range ses lieux par date de création. Il coûte six lectures en quatre vagues, à l'ouverture de l'onglet seulement.
- **Route.** `GET /api/campaigns/[campaignId]/ville` (Zod sur l'adresse, session vérifiée).
- **Écran (dev-sonnet, relu par Opus).** `components/carte/PlanDeVille.tsx`, en SVG avec les jetons de la charte. `OngletCarte` lit la ville en même temps que la carte, dans le même chargement, et propose le sélecteur « Ville | Monde ».
- **Catalogue.** La section `carte-du-monde` est à jour.
- **Critère.** Il est vérifié par `vueDeVille.test.ts` et `villeConnue.test.ts` : un lieu non découvert n'apparaît ni par son nom ni par sa forme.
- **Reste à l'écran.** Voir « À vérifier par l'auteur ».
