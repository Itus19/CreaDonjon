# ☐ V4-150 — Réagir aux jets des autres : Mots cinglants sur les dégâts et les tests des PNJ, Contre-charme pour un allié · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les réactions du barde (V4-145) sont écrites et le moteur sait les juger (`eligibleReactions` : le test réussi d'un ennemi, la sauvegarde ratée contre Charmé ou Effrayé). Il manque des fenêtres là où les jets se font sans s'arrêter. Sorti de V4-145.

**À faire.**
- **Solo, tour des PNJ** : ouvrir la fenêtre du personnage sur les dégâts d'un PNJ qui le touche (Mots cinglants, et toute réaction sur des dégâts : Esquive instinctive est déjà jouée ailleurs), sur le test d'un PNJ (s'échapper d'une lutte, chercher, se cacher) et sur la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage (`resoudreSortDePnj`, `resoudreAttaquePnj`), avec les états qu'impose l'échec (`PendingRoll.conditions`) : Contre-charme, et du même coup Indomptable ou l'Inspiration héroïque sur ces sauvegardes.
- **Table** : la sauvegarde demandée à un PJ n'ouvre de fenêtre qu'à ses propres réactions (`selfReactorPool`). Le Contre-charme d'un barde pour un allié à 9 m demande que la fenêtre propose aussi les réactions des autres PJ du combat, chacun à son joueur, sans qu'une joueuse lise la fiche d'une autre (lecture signée, ADR 0073). Même chose pour les tests des monstres à la table.
- Esquisses si l'écran change (la fenêtre existe déjà : `BandeauReaction`), choix de l'auteur avant de coder.

**Critères d'acceptation**
- [ ] En solo, un barde du Savoir retire son dé aux dégâts d'un ogre qui le touche, et au test d'un bandit qui s'échappe de sa lutte.
- [ ] En solo, un barde qui rate sa sauvegarde contre le sort Terreur d'un PNJ peut la relancer avec l'Avantage (Contre-charme).
- [ ] À la table, le Contre-charme du barde est proposé sur la sauvegarde ratée d'un allié à 9 m contre Charme-personne.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-145.
