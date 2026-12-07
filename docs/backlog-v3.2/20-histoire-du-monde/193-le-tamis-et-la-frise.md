# ☐ V3.2-193 — Le tamis et la frise : ce qu'on raconte, siècle par siècle · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À 2 000 ans, le plafond de 500 événements écarte toutes les fins de règne et deux tiers des fondations : la frise d'un monde ancien est plus pauvre que celle d'un monde jeune.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Importance de chaque événement (morts, villes touchées, rang des États, durée).
- Tamis avec couverture par siècle ; nouveaux genres d'entrée de frise (catastrophe, épidémie, famine, migration, économie, révolte, sécession, chute, ville prise, ville ruinée, traité, climat), libellés dans `messages/`.
- Plafond mesuré (cible 1 500 pour 2 000 ans) et noté dans `docs/QUOTAS.md`.
- Résumé compact dans `generated_world` (spec §7.2) : maîtres successifs, pics de population, ruines, royaumes disparus, climat du présent.
- Le tamis des rancunes (`siftGrudges`) relit aussi les villes perdues et les royaumes déchus.

**Sous-tâches Haiku** : Libellés des nouveaux genres dans `messages/`.

**Critères d'acceptation**
- [ ] Chaque siècle d'un monde de 2 000 ans a au moins une entrée de frise (test).
- [ ] La taille de la frise et du résumé, pour Anteau à 2 000 ans, est mesurée et sous le plafond noté.
- [ ] Même chronique réécrite : aucune entrée en double (identifiants stables, test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
