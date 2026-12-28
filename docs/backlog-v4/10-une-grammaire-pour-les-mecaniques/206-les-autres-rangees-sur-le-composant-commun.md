# ☑ V4-206 — Les autres rangées passent sur le composant commun · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, il ne reste aucune rangée d'action écrite à part.

**À faire.**
- Forme : la rangée d'action (§2.2).
- Y passer `RangeesObjetsJetes`, `SeLibererDeZone` (se libérer, éteindre, retendre, ramasser, libérer un allié), `SeTenirPret`, `ChoixDeLActionRestante`, `LigneDeSelle`, `LumiereDeLaCreature`, et les actions de base du volet de combat.
- Le bouton d'une rangée qui a un choix s'écrit « Verbe ▸ » (§4).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Plus aucun composant de `components/shell/combat/` ni de `components/shell/initiative/` ne dessine sa propre rangée.
- [x] Les tests de ces gestes passent sans changement de comportement.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-205.

**Ce qui a été fait** (27 décembre 2026). Toutes les rangées du combat passent par `RangeeDAction` : celles du ticket, et aussi les attaques et les sorts d'un personnage (`ActionsParticipant`) et la créature pilotée. Les appels au serveur n'ont pas changé.
- **Le composant** sait en plus écrire une phrase entière, ouvrir la fiche courte (petit « i », appui long) et porter une commande libre (liste déroulante). Au doigt, ses boutons font 44 px de haut.
- **Ce qui se voit** : « Aider », « Monter », « Influencer », « Étudier », « Utiliser », « Se tenir prêt » et la lumière déplient leur choix sous la rangée, à la place d'un menu ou d'un bouton « … ». Le résultat d'une action de base s'écrit sous la rangée jouée, plus en bas de la liste.
- **Les gestes de secours** (se libérer, éteindre, ramasser, retendre, secouer, mettre le feu) ont chacun leur rangée, avec leur coût en puce et le DD dessous. Une erreur s'y lit en rouge.
- Dans le suivi du MJ, « Se tenir prêt » et les secours passent sous la barre des petits boutons de la ligne.
