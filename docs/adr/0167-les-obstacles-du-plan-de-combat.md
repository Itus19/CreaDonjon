# ADR 0167 — Les obstacles du plan de combat

Statut : proposé (V4-161, 12 décembre 2026)

**Contexte.** Le MJ veut peindre des cases d'obstacle sur le plan du combat (V4-155, grille de 1,50 m) : mur, abri important, abri partiel, terrain difficile. L'abri qu'elles donnent doit se lire à chaque attaque (V4-152 : le plus fort des abris compte), et le terrain difficile au coût du pas. Le solo a déjà l'abri du mobilier d'un plan d'espace (ADR 0132), mais la table n'a aucun plan d'espace : ses obstacles appartiennent au combat.

**Options.**
1. Une colonne `combats.obstacles jsonb` (liste de cases).
2. Une table `combat_obstacles` (une ligne par case, RLS propre).
3. Des zones qui durent (V4-108) détournées en obstacles.

**Décision.** Option 1. Une liste de cases `{ c, r, k }`, validée par Zod (`zObstacles`, `src/core/rules/obstaclesDuCombat.ts`), écrite d'un bloc par le MJ quand il clique « Terminé ». La RLS de `combats` suffit : écriture par l'administrateur du monde, lecture par les membres (les joueuses voient les cases, comme sur la table). L'abri ne se stocke pas (règle 16) : `abriParLesObstacles` le recalcule, ligne de centre à centre, mesure partagée avec le mobilier (`coverBetweenRects`). Une table à part coûterait une lecture de plus à chaque attaque et une RLS de plus pour quelques centaines de cases ; les zones portent une durée et une source qu'un mur n'a pas.

**Conséquences.** Une migration (`20261212100000_obstacles_du_combat`) ; `combats` est déjà publié en temps réel, la peinture du MJ arrive donc aux écrans des joueuses sans canal neuf. Le cas « obstacle de taille variable » (un rocher de 3 × 3 cases) se peint case par case. Un futur éditeur de cartes (jeu à distance) pourra copier ces cases dans un plan d'espace.
