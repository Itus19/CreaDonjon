# ☐ V4-161 — Obstacles et abris sur le plan du combat · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le MJ veut poser des cases d'obstacle sur le plan, qui comptent ou non comme abri. Règles 2024 : abri partiel +2 à la CA et aux sauvegardes de Dextérité (la moitié du corps cachée, ou une autre créature sur la ligne), abri important +5 (les trois quarts), abri total : la cible ne peut pas être visée directement.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- S'appuyer sur V4-152 (la cible de modificateur `cover` du noyau) : ce ticket apporte la source « plan ».
- Noyau, tests d'abord (`src/core/rules`) : l'abri entre deux cases d'après les obstacles et les créatures sur la ligne, le plus fort gagne.
- Quatre types de case : mur (bloque, abri total), abri important, abri partiel, terrain difficile (coût double, déjà compté pour les zones).
- Stockage : changement de schéma à prévoir (les obstacles d'un combat). S'arrêter, écrire l'ADR court, montrer le SQL complet à l'auteur avant d'appliquer ; RLS : écriture MJ seulement, lecture par la vue filtrée des joueuses.
- Écran MJ : bouton « Obstacles et abris », on clique des cases, gomme, « Terminé ». L'outil de dés montre l'abri lu sur le plan (« Abri partiel : +2 ») ; le MJ peut l'ignorer ou en ajouter un à la main.
- Les joueuses voient les obstacles, pas les réglages.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Un mur entre l'attaquant et la cible : la cible ne peut pas être visée, l'outil le dit.
- [x] Une caisse (abri partiel) sur la ligne : CA +2 au jet, affiché dans le verdict.
- [x] Une autre créature sur la ligne donne l'abri partiel.
- [x] Le MJ peut ignorer l'abri proposé ; le journal le note.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-152, V4-155.

**Ce qui a été fait** (à remplir à la clôture).

### Première passe (serveur, 12 décembre 2026)

- **Noyau** (tests d'abord, `src/core/rules/obstaclesDuCombat.ts`) : `zObstacles` (cases entières, une sorte par case, 2 000 au plus), `abriParLesObstacles` (même mesure que le mobilier du solo, `coverBetweenRects` ; une ligne qui longe le bord d'une case ne compte pas ; la case où l'on se tient n'abrite pas ; une créature debout sur la ligne donne l'abri partiel ; le plus fort gagne), `surTerrainDifficile` ; `coutDuPas` lit aussi un terrain difficile autre que les zones.
- **Stockage** : ADR 0167, migration `20261212100000_obstacles_du_combat` (`combats.obstacles`), **à appliquer avant la fusion**, avec l'accord de l'auteur.
- **Serveur** : `PUT …/combats/[id]/obstacles` (MJ, Zod) ; à l'attaque (arme, monstre, sort), la CA de la cible prend le plus fort de l'abri du plan et de celui d'une aura (V4-152) ; un mur sur la ligne refuse le jet (« entièrement à l'abri ») avant tout dé ou emplacement ; le MJ impose l'abri par `cover` (`none` pour l'ignorer, `half`, `three_quarters`), noté « À la main » au journal ; le pas d'un PJ compte double sur une case de terrain difficile peinte.
- **Contre la vraie base** (12 décembre, migration appliquée par l'auteur) : `obstaclesDuCombat.integration.test.ts` passe les quatre premiers critères côté serveur (mur : jet refusé ; caisse : +2 dit au verdict ; créature debout : +2 ; MJ qui ignore : « À la main »).
- **Reste** : l'écran (bouton « Obstacles et abris », peinture, gomme, « Terminé » ; l'abri dans l'outil de dés, avec « ignorer » et « ajouter ») attend l'écran de bataille du MJ (V4-158) ; la vue des joueuses dessine les cases.

### Seconde passe (écran, 13 décembre 2026)

- Lecture : `obstacles` entre dans `COMBAT_COLUMNS` (aucune requête de plus) et dans la vue des joueuses (`playerCombatView`, comme la lumière : ce n'est pas un secret).
- Plan : les cases peintes se dessinent chez le MJ et chez les joueuses, un motif par sorte (mur plein, hachures serrées pour l'abri important, légères pour l'abri partiel, points pour le terrain difficile), avec une légende.
- MJ : « Obstacles et abris » dans la barre du plan ; la barre de peinture de la maquette (Mur, Abri important, Abri partiel, Terrain difficile, Gomme, Terminé, plus Annuler) ; clic ou glissé, les jetons ne bougent pas pendant la peinture ; « Terminé » envoie un seul PUT.
- Outil de dés (MJ, attaque avec deux jetons posés) : l'abri lu sur le plan, « Ignorer », « + Abri partiel », « + Abri important », « Reprendre le plan » ; un mur grise « Lancer ». Le choix part dans `cover`.
- Logique pure : `lib/ui/obstaclesPlan.ts` (tests).
- Limites : le mode Liste (téléphone du MJ) ne peint pas et n'affiche pas l'abri dans l'outil de dés ; chez la joueuse, l'abri n'est pas annoncé avant le jet (sa vue n'a pas les PV ni les états des créatures sur la ligne), le verdict du serveur le dit.
