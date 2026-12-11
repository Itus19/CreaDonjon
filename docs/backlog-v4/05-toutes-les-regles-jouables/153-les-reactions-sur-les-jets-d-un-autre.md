# ☐ V4-153 — Réagir aux sauvegardes imposées par un PNJ et aux jets d'un allié à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-150. Le moteur sait juger le Contre-charme (sauvegarde ratée contre Charmé ou Effrayé, `PendingRoll.conditions`) et les Mots cinglants sur un test, mais deux endroits ne s'arrêtent pas pour une réaction.

**À faire.**
- **Solo** : la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage (`resoudreSortDePnj`, `resoudreAttaquePnj`) ouvre la fenêtre du personnage, avec les états qu'impose l'échec. Préalable : ces états ne sont pas encore posés sur le personnage en solo (seule la table lit `lance.ratees`, `monstresALaTable.ts`) ; les poser par l'exécuteur (V4-120). Du même coup Indomptable et l'Inspiration héroïque sur ces sauvegardes.
- **Table** : la fenêtre d'une sauvegarde demandée à un PJ, ou d'un test de monstre, propose aussi les réactions des autres PJ du combat, chacune à sa joueuse ou son joueur, sans qu'on lise la fiche d'un autre (lecture signée, ADR 0073 ; aujourd'hui `selfReactorPool`).
- Esquisses avant de coder si l'écran change (`BandeauReaction` pour un jet qui n'est pas le sien), choix de l'auteur.

**Critères d'acceptation**
- [x] En solo, un barde qui rate la sauvegarde qu'une capacité d'un PNJ lui impose (un regard qui effraie) peut la relancer avec l'Avantage (Contre-charme), et l'état n'est posé que si la relance échoue. (Les sorts de PNJ qui imposent un état ne sont pas encore lancés en solo : `sortDuTour` les écarte.)
- [ ] À la table, le Contre-charme du barde est proposé sur la sauvegarde ratée d'un allié à 9 m contre Charme-personne.
- [ ] À la table, les Mots cinglants sont proposés sur le test réussi d'un monstre à 18 m.
- [ ] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-150, V4-120.

## Ce qui a été fait

Sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord », 11 décembre).

- **Solo, capacité d'un PNJ à sauvegarde** (souffle, regard, toile : `resoudreSauvegardePnj`) : la sauvegarde ratée du personnage ouvre sa fenêtre (`fenetreSurSauvegardeDuPj`, `soloRollWindow.ts`) avec l'état qu'impose l'échec (`PendingRoll.conditions`), si sa fiche porte une réaction sur une sauvegarde. Le tour se met en pause (`scene.npcEnPause.sauvegardeDuPj` : la capacité et les dégâts déjà lancés) ; la reprise refait l'issue sans relancer de dé (`issueDeSauvegardeRefaite`, `actionsDeSauvegarde.ts`, Esquive totale comprise). Le reste de la zone est appliqué tout de suite.
- `IssueDeSauvegarde` dit le d20 gardé et l'échec d'office (aucune fenêtre alors).
- Tests : `actionsDeCreature.test.ts`, `soloNpcTurnsReactions.test.ts`.
