# ☐ V4-153 — Réagir aux sauvegardes imposées par un PNJ et aux jets d'un allié à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-150. Le moteur sait juger le Contre-charme (sauvegarde ratée contre Charmé ou Effrayé, `PendingRoll.conditions`) et les Mots cinglants sur un test, mais deux endroits ne s'arrêtent pas pour une réaction.

**À faire.**
- **Solo** : la sauvegarde que le sort ou l'attaque d'un PNJ impose au personnage (`resoudreSortDePnj`, `resoudreAttaquePnj`) ouvre la fenêtre du personnage, avec les états qu'impose l'échec. Préalable : ces états ne sont pas encore posés sur le personnage en solo (seule la table lit `lance.ratees`, `monstresALaTable.ts`) ; les poser par l'exécuteur (V4-120). Du même coup Indomptable et l'Inspiration héroïque sur ces sauvegardes.
- **Table** : la fenêtre d'une sauvegarde demandée à un PJ, ou d'un test de monstre, propose aussi les réactions des autres PJ du combat, chacune à sa joueuse ou son joueur, sans qu'on lise la fiche d'un autre (lecture signée, ADR 0073 ; aujourd'hui `selfReactorPool`).
- Esquisses avant de coder si l'écran change (`BandeauReaction` pour un jet qui n'est pas le sien), choix de l'auteur.

**Critères d'acceptation**
- [ ] En solo, un barde qui rate sa sauvegarde contre le sort Terreur d'un PNJ peut la relancer avec l'Avantage (Contre-charme), et l'état n'est posé que si la relance échoue.
- [ ] À la table, le Contre-charme du barde est proposé sur la sauvegarde ratée d'un allié à 9 m contre Charme-personne.
- [ ] À la table, les Mots cinglants sont proposés sur le test réussi d'un monstre à 18 m.
- [ ] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-150, V4-120.
