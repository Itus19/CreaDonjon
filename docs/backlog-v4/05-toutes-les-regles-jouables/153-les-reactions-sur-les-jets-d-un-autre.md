# ☑ V4-153 — Réagir aux sauvegardes imposées par un PNJ et aux jets d'un allié à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-150. Le moteur sait juger le Contre-charme (sauvegarde ratée contre Charmé ou Effrayé, `PendingRoll.conditions`) et les Mots cinglants sur un test, mais deux endroits ne s'arrêtent pas pour une réaction.

**À faire.**
- **Solo** : la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage (`resoudreSortDePnj`, `resoudreAttaquePnj`) ouvre la fenêtre du personnage, avec les états qu'impose l'échec. Préalable : ces états ne sont pas encore posés sur le personnage en solo (seule la table lit `lance.ratees`, `monstresALaTable.ts`) ; les poser par l'exécuteur (V4-120). Du même coup Indomptable et l'Inspiration héroïque sur ces sauvegardes.
- **Table** : la fenêtre d'une sauvegarde demandée à un PJ, ou d'un test de monstre, propose aussi les réactions des autres PJ du combat, chacune à sa joueuse ou son joueur, sans qu'on lise la fiche d'un autre (lecture signée, ADR 0073 ; aujourd'hui `selfReactorPool`).
- Esquisses avant de coder si l'écran change (`BandeauReaction` pour un jet qui n'est pas le sien), choix de l'auteur.

**Critères d'acceptation**
- [x] En solo, un barde qui rate la sauvegarde qu'une capacité d'un PNJ lui impose (un regard qui effraie) peut la relancer avec l'Avantage (Contre-charme), et l'état n'est posé que si la relance échoue. (Les sorts de PNJ qui imposent un état ne sont pas encore lancés en solo : `sortDuTour` les écarte.)
- [x] À la table, le Contre-charme du barde est proposé sur la sauvegarde ratée d'un allié à 9 m contre Charme-personne (esquisse A choisie par l'auteur le 11 décembre : chacun son bandeau).
- [ ] À la table, les Mots cinglants sont proposés sur le test réussi d'un monstre à 18 m → **V4-156** (sorti de V4-154) (le moteur ne lance aujourd'hui aucun test de monstre à la table).
- [x] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-150, V4-120.

## Ce qui a été fait

Sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord », 11 décembre).

- **Solo, capacité d'un PNJ à sauvegarde** (souffle, regard, toile : `resoudreSauvegardePnj`) : la sauvegarde ratée du personnage ouvre sa fenêtre (`fenetreSurSauvegardeDuPj`, `soloRollWindow.ts`) avec l'état qu'impose l'échec (`PendingRoll.conditions`), si sa fiche porte une réaction sur une sauvegarde. Le tour se met en pause (`scene.npcEnPause.sauvegardeDuPj` : la capacité et les dégâts déjà lancés) ; la reprise refait l'issue sans relancer de dé (`issueDeSauvegardeRefaite`, `actionsDeSauvegarde.ts`, Esquive totale comprise). Le reste de la zone est appliqué tout de suite.
- `IssueDeSauvegarde` dit le d20 gardé et l'échec d'office (aucune fenêtre alors).
- Tests : `actionsDeCreature.test.ts`, `soloNpcTurnsReactions.test.ts`.
- **Table, esquisse A (chacun son bandeau)** : quand le MJ envoie une demande de sauvegarde à un PJ et que l'échec impose un état, `reactionsDesAllies` (`rollWindows.ts`, droits du MJ) note les réactions que les AUTRES PJ du combat pourraient jouer sur cet échec (Contre-charme à 9 m) dans `effect.allies` de la demande. À la réponse de la joueuse ratée, `interveneOnRoll(alliesSiRate)` ajoute leurs lignes à la fenêtre (titre avec le nom de la cible). La joueuse de l'allié répond « Utiliser » : `answerRollWindow` joue l'activation avec SES droits (`parSonJoueur`) et date sa réaction par la voie signée ; la reprise par l'autrice n'applique que la relance. Aucune joueuse ne lit la fiche d'une autre ; pas de migration. Coût : à la demande seulement si l'échec impose un état, une lecture de fiche par autre PJ du combat.
- Test d'intégration : `contreCharmeAllie.integration.test.ts` (MJ, deux joueuses).

## Limites

- **V4-154** (fait) : en solo, les sauvegardes qu'impose la touche d'une attaque de PNJ (`resoudreAttaquePnj`) et les sorts de PNJ qui imposent un état (que `sortDuTour` n'offre pas encore) ; à la table, un test de monstre lancé par le moteur (Mots cinglants), et les capacités à sauvegarde d'un monstre sur un PJ (`monstresALaTable.ts`, jouées sans fenêtre). Le test d'un monstre à la table est parti dans **V4-156**.
- Un PJ dont la sauvegarde est saisie par le MJ (et non par sa joueuse) n'ouvre pas de fenêtre, comme avant.
