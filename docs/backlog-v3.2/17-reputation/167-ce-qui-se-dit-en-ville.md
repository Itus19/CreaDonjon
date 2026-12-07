# ☑ V3.2-167 — Ce qui se dit en ville : la rumeur grandit, se déforme et voyage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Un haut fait vu doit devenir ce qu'on dit du personnage dans la ville, puis ailleurs, sans simuler chaque conversation. C'est l'agrégat de l'ADR 0104 : la rumeur vit au niveau de la ville et de la faction.

**À faire.**
- Noyau pur (`src/core/reputation/`, tests d'abord) : une rumeur par haut fait et par ville, avec sa **portée** (part de la population qui l'a entendue), qui grandit avec les heures selon la gravité, le nombre de témoins et la taille de la ville, et s'éteint avec le temps.
- **Déformation** à graine fixe : exagération, mauvais coupable, mobile inventé ; la rumeur garde sa véracité (`is_true`) pour le MJ.
- **Voyage** vers les villes voisines par les routes d'Azgaar, comme les rumeurs de la semaine (V3.2-35), avec retard ; une faction l'apprend par ses membres.
- Calcul paresseux, au passage du temps de la scène (`vivreLesHeures`), jamais par sondage (QUOTAS Q1).
- Les rumeurs fausses de `npc_rumour` (ADR 0122) entrent dans la même réserve.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un meurtre vu sur la place d'un bourg est su d'une grande partie du bourg en deux jours ; un larcin vu d'un seul témoin reste confidentiel.
- [x] La même graine donne les mêmes déformations.
- [x] Une rumeur atteint la ville voisine plus tard, plus faible.

**Dépend de.** V3.2-166.

**Ce qui a été fait.**
- `src/core/reputation/rumeur.ts` (12 tests) : `porteeDansLaVille` (plafond par gravité et témoins, montée selon la taille, demi-vie, légende sans fin), `porteeDansLaFaction` (0,8 après un jour), `deformation` à graine fixe (liste fermée, plus probable loin et avec peu de témoins), `rumeursDuPorteur` (les rumeurs d'une ville ou d'une faction, voyage par `distanceEnSauts`, 36 h et une portée divisée par deux par saut, sauts plafonnés par gravité), `renommee` et `bandeDeRenommee`. `facetteDeRumeur` = `rumour:<deed_id>`.
- `src/server/services/reputation.ts`, `lireLaReserveDeRumeurs` : les hauts faits de la partie (une lecture ; rien de plus quand il n'y en a pas), la ville de chacun déduite de l'arbre des lieux (premier ancêtre portant un bloc « Ville »), la population tirée pour la partie (`settlementForGame`). Rien n'est stocké (règle 16, ADR 0136).
- Annuler un tour qui a effacé un haut fait fait oublier sa rumeur partout (`deleteNpcKnowledgeByFacets`, `turnUndo.ts`).

**Écarts.**
- Calcul à la demande (au tour, à l'arrivée), pas dans `vivreLesHeures` : la portée n'est qu'une fonction de l'heure, inutile de la recalculer heure par heure.
- Les rumeurs fausses de `npc_rumour` (ADR 0122) restent dans `npc_knowledge` de leur PNJ et n'entrent pas dans la réserve de la ville : elles n'ont pas de haut fait d'origine. À reprendre si l'auteur veut qu'un mensonge fasse le tour de la ville.
