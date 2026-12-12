# ☑ V4-147 — Dire qu'une cible bouge à la table, et la Vague tonnante des PNJ · `S` · sans modèle IA · Modèle conseillé : Opus (moteur), Sonnet (écran)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Les limites de V4-113 (PR 328). À la table, on joue souvent sans carte : un déplacement forcé ou une téléportation ne doit pas déplacer un jeton d'office, mais dire qui bouge, de combien et dans quel sens (remarque de l'auteur, 11 décembre). En solo, un PNJ qui lance Vague tonnante doit repousser ceux qui ratent leur sauvegarde.

**À faire.**
- **Moteur (solo)** : le sort d'un PNJ qui porte un effet `move` forcé (Vague tonnante : 3 m sur un échec) repousse ou attire ceux qui ont raté la sauvegarde (ou que l'attaque a touchés), encore debout, sur le plan ou d'une zone, sans limite de taille (la botte Poussée garde la sienne).
- **Écran (table)** : esquisses `/mnt/project-files/pousser-teleporter/esquisses-fenetre-table.html` (A fenêtre au centre, B bandeau dans le suivi, C pastille sur la ligne) ; **l'auteur a choisi A** le 11 décembre. Dans les trois : rien ne bouge d'office ; sans plan affiché, le message seul ; avec un plan, un bouton applique le déplacement calculé (`jouerDeplacementsForces`) ou ouvre la pose de téléportation (esquisse A de V4-133) pour Foulée brumeuse lancée depuis la fiche.

**Critères d'acceptation**
- [x] En solo, un PNJ qui lance Vague tonnante repousse de 3 m le personnage qui rate sa sauvegarde (test `soloNpcTurnsSorts.test.ts`).
- [x] À la table, Vague tonnante ou Foulée brumeuse lancée depuis la fiche affiche le message choisi, et aucun jeton ne bouge sans le bouton.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-113.

**Ce qui a été fait (11 décembre).** Moteur : `pousseeDuPnj` (`soloNpcTurns.ts`) prend la cause, le sens et la levée de la borne de taille ; le sort d'un PNJ appelle le même geste pour chaque cible ratée. Les phrases de recul sont épicènes (« recule de 3 m », « X attire Y »). Table (esquisse A) : rien ne bouge d'office. Le serveur rend `annonces` (`src/core/rules/annonceDeDeplacement.ts`) avec l'activation (`jouerDeplacementsForces`, plus d'écriture à la table), le jet ciblé (Décharge répulsive, sort d'attaque qui repousse, échec d'office), le sort de zone à plusieurs cibles de V4-144 (chaque monstre qui rate est annoncé, la demande d'un PJ porte le recul), la réponse à une sauvegarde (le recul est figé dans `save_requests.effect.push`, sans migration : colonne jsonb) et le sort de téléportation lancé depuis la fiche (route `cast-spell`). Avec les jetons sur le plan, la place est signée (`jetonsDeDeplacement.ts`, même clé que le jeton de dégâts, dix minutes) : « Placer les jetons » la pose (route `combats/[id]/placer`, le MJ pour tous, une joueuse pour son jeton) ; « Choisir sur le plan » ouvre `PoseTeleportation` et la route `actions/teleport` vérifie distance, espace libre et vue, jeton à usage unique (heure inscrite dans l'état de jeu). Fenêtre : `components/shell/combat/FenetreDeplacement.tsx` (écran par Sonnet, relu), branchée à l'onglet Actions, à l'outil de dés, au bandeau de sauvegarde et à la liste du MJ.

Complété à la demande de l'auteur : une aptitude qui téléporte sans point choisi (soi, ou une autre créature visée) signe aussi la pose ; l'onglet Actions et le sort lancé depuis la fiche lisent les jetons au toucher de « Choisir sur le plan ». Le MJ pose une autre créature ; une joueuse, son seul jeton.

**Limites.** Les compagnons de Porte dimensionnelle se posent à la main.
