# ☐ V3.2-167 — Ce qui se dit en ville : la rumeur grandit, se déforme et voyage · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un meurtre vu sur la place d'un bourg est su d'une grande partie du bourg en deux jours ; un larcin vu d'un seul témoin reste confidentiel.
- [ ] La même graine donne les mêmes déformations.
- [ ] Une rumeur atteint la ville voisine plus tard, plus faible.

**Dépend de.** V3.2-166.

**Ce qui a été fait** (à remplir à la clôture).
