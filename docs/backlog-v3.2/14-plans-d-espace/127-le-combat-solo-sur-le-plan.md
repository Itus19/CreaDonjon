# ☐ V3.2-127 — Le combat solo sur le plan · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- À l'ouverture d'un combat (ADR 0121), les positions de la scène deviennent celles du plan de combat ; le mobilier donne l'abri.
- Le plan s'affiche dans une fenêtre repliable (décision du 18 novembre), en réutilisant `PlanCombat`. Le dessin et la ligne de vue suivent l'ADR 0133 (V3.2-139, 140).
- Les tactiques des PNJ (moral, but, V3.2-73) choisissent leurs déplacements sur le plan.

**Critères d'acceptation**
- [x] Un adversaire derrière un comptoir (abri demi) a +2 à la CA contre une attaque à distance.
- [x] Un combat dans une scène sans plan se joue comme aujourd'hui.

**Dépend de.** V3.2-125.

**Première partie faite (6 décembre).**
- `src/core/rules/planCover.ts` (`coverBetween`, `coverAcBonus`) applique les règles 2024 : un meuble intact traversé par le segment de l'attaquant à la cible l'abrite, et seul le meilleur abri compte. L'abri demi donne +2 à la CA, l'abri aux trois quarts +5. Avec un abri total, on ne peut pas viser : l'attaque est refusée (`total_cover`), et aucun combat ne s'ouvre. La règle vaut aussi au corps à corps, à travers un comptoir.
- À l'ouverture du combat, chacun entre là où il se tenait dans le plan (`pos_x`, `pos_y`).
- L'attaque d'arme du personnage (`abriDeLaCible`) mesure l'abri sur les positions de la scène avant le combat, et sur celles des participants pendant. Sans plan ou sans position, rien ne change.

**Reste.**
- Les attaques des PNJ et les sorts d'attaque ne lisent pas encore l'abri.
- Les créatures ne donnent pas encore d'abri.
- Les PNJ ne choisissent pas encore leurs déplacements sur le plan.
- La fenêtre repliable du plan attend le dessin (V3.2-140).

**Coût.** À chaque attaque d'arme du personnage : la scène, les blocs du lieu et, en combat, les lignes des participants.
