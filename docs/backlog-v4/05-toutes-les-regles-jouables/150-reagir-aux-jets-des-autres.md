# ☑ V4-150 — Réagir aux jets des autres : Mots cinglants sur les dégâts et les tests des PNJ · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les réactions du barde (V4-145) sont écrites et le moteur sait les juger (`eligibleReactions` : le test réussi d'un ennemi, la sauvegarde ratée contre Charmé ou Effrayé). Il manque des fenêtres là où les jets se font sans s'arrêter. Sorti de V4-145.

**À faire.**
- **Solo, tour des PNJ** : ouvrir la fenêtre du personnage sur les dégâts d'un PNJ qui le touche (Mots cinglants, et toute réaction sur des dégâts : Esquive instinctive est déjà jouée ailleurs), sur le test d'un PNJ (s'échapper d'une lutte, chercher, se cacher) et sur la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage (`resoudreSortDePnj`, `resoudreAttaquePnj`), avec les états qu'impose l'échec (`PendingRoll.conditions`) : Contre-charme, et du même coup Indomptable ou l'Inspiration héroïque sur ces sauvegardes.
- **Table** : la sauvegarde demandée à un PJ n'ouvre de fenêtre qu'à ses propres réactions (`selfReactorPool`). Le Contre-charme d'un barde pour un allié à 9 m demande que la fenêtre propose aussi les réactions des autres PJ du combat, chacun à son joueur, sans qu'une joueuse lise la fiche d'une autre (lecture signée, ADR 0073). Même chose pour les tests des monstres à la table.
- Esquisses si l'écran change (la fenêtre existe déjà : `BandeauReaction`), choix de l'auteur avant de coder.

**Critères d'acceptation**
- [x] En solo, un barde du Savoir retire son dé aux dégâts d'un ogre qui le touche, et au test d'un bandit qui s'échappe de sa lutte.
- [ ] En solo, un barde qui rate sa sauvegarde contre le sort Terreur d'un PNJ peut la relancer avec l'Avantage (Contre-charme) → **V4-153**.
- [ ] À la table, le Contre-charme du barde est proposé sur la sauvegarde ratée d'un allié à 9 m contre Charme-personne → **V4-153**.
- [x] Tests d'abord ; `npm run typecheck && npm run lint && npm run test:unit` passent.

**Dépend de.** V4-145.

## Ce qui a été fait

Fait sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord »).

- **Dégâts d'un PNJ en solo.** Quand un PNJ touche le personnage, `frapper` (`soloNpcTurns.ts`) demande `fenetreSurDegatsDePnj` (`soloRollWindow.ts`) : si la fiche porte une réaction sur un jet de dégâts, le tour des PNJ se met en pause (`scene.npcEnPause.surLesDegats`), la fenêtre s'ouvre (origine `solo_npc_turn`), et la reprise applique les dégâts modifiés (« N avant la réaction »). Mots cinglants y retire son dé ; Esquive instinctive du roublard y devient jouable aussi au tour des PNJ.
- **Test d'un PNJ en solo.** Quand un PNJ réussit à se dégager de la lutte du personnage, `seDegager` demande `fenetreSurTestDePnj` : la reprise relit `reussi` (`rollWindowResume.ts`) et le PNJ reste agrippé si la réaction l'a fait échouer (`scene.npcEnPause.degagement`).
- Aucune fenêtre n'est ouverte quand la fiche n'a pas de réaction qui s'y applique : le tour des PNJ reste d'un seul tenant.
- Tests : `soloNpcTurnsReactions.test.ts` (dégâts réduits, pause puis reprise, dégagement raté, aucun arrêt sans réaction).

## Limites

- **V4-153** : la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage en solo (Contre-charme, Indomptable), et à la table les réactions d'un allié sur le jet d'un autre PJ ou d'un monstre (Contre-charme pour un allié, Mots cinglants sur le test d'un monstre).
- Les autres tests d'un PNJ en solo (chercher, se cacher) n'ouvrent pas de fenêtre : ils se font hors du regard du personnage.
