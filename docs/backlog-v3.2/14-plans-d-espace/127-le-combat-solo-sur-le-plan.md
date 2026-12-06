# ☑ V3.2-127 — Le combat solo sur le plan · `M` · sans modèle IA · Modèle conseillé : Opus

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

**Deuxième partie faite (6 décembre).** Quand les participants sont posés sur le plan, le tour des PNJ s'y joue (`src/core/rules/npcPlanMoves.ts` et `soloNpcTurns.ts`).
- La zone d'un PNJ se lit dans sa distance au personnage.
- Au corps à corps, un PNJ va au contact en ligne droite, sans dépasser sa vitesse (lue dans la fiche allégée, 9 m sinon). Trop loin, il fait le chemin qu'il peut et ne frappe pas.
- Un tireur à découvert gagne d'abord l'abri demi ou trois quarts le plus proche, d'où il peut encore tirer, puis tire.
- Le mobilier abrite la cible d'un PNJ : sa CA augmente du bonus, et le fait le dit (« contre CA 15 (abri : +2) »). Sans ligne d'attaque (abri total), le PNJ ne tire pas.
- Les places gagnées s'écrivent sur les participants. Sans plan, le combat se joue par zones, comme avant.

**Troisième partie faite (6 décembre).**
- Les sorts lisent l'abri (`soloSpells.ts`) : un sort d'attaque ajoute +2 ou +5 à la CA de la cible et est refusé derrière un abri total (« total_cover », avant tout dé) ; une sauvegarde de Dextérité gagne le même bonus. Le fil le dit : « (abri : +2) ».
- Une créature debout sur la ligne de tir (son corps à un demi-mètre du segment) donne un demi-abri (`coverBetween(…, creatures)`), pour le personnage comme pour les PNJ ; une créature à 0 PV ne fait pas écran.
- Les déplacements contournent les meubles (`src/core/rules/planPaths.ts`, un Dijkstra sur la trame d'un demi-mètre, sans couper les coins) : aller au contact, se mettre à l'abri, aller vers un repère.
- En combat, « je m'approche du comptoir » ou « je rejoins Garin » déplace la ligne du personnage, pas plus loin que sa vitesse en un tour, et relit les zones des présents depuis sa place (`placerDansLePlan` → `deplacerEnCombat`). Le mouvement n'est pas décompté d'un tour à l'autre : chaque tour solo repart avec toute sa vitesse.

**Quatrième partie faite (6 décembre).** Le plan se montre aussi en combat : l'onglet « Plan » du Monde (V3.2-140, `vueDuPlan.ts`) dessine les participants à leur place de combat, leur étiquette pour nom, avec le même filtre de vue (un participant hors de vue ne part pas). Toucher le plan déplace la ligne du personnage par le chemin qui contourne les meubles. Le mouvement du round est compté dans le compte de tour de sa ligne (`turn_usage`, daté comme l'économie d'action, ADR 0076) : toucher le plan et écrire « je rejoins Garin » partagent la même vitesse, qui revient au round suivant, après le tour des PNJ. Tout parcouru : « Ton personnage a déjà fait tout son mouvement ce round-ci. » **Écart assumé** : l'onglet du Monde tient lieu de fenêtre repliable (il se replie avec le volet), plutôt qu'une fenêtre de plus par-dessus le fil.

**Coût.** À chaque attaque d'arme du personnage : la scène, les blocs du lieu et, en combat, les lignes des participants. À chaque tour de PNJ sur le plan : une lecture des blocs du lieu, et une écriture par PNJ qui s'est déplacé. À chaque sort d'attaque ou de sauvegarde de Dextérité : la mesure de l'abri par cible (la scène, les blocs du lieu, les lignes du combat). En combat, une phrase avec un verbe de déplacement : les lignes du combat, les blocs du lieu et une écriture de la ligne du personnage. Les chemins sont calculés en mémoire, sans lecture. L'onglet Plan en combat lit les lignes du combat au lieu des noms des présents ; un toucher lit le combat, écrit la ligne du personnage puis la scène (les zones).
