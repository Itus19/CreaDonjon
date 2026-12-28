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

**Ce qui a été fait** (27 décembre 2026). Aucune route changée, aucune lecture de plus.
- `RangeeDAction` gagne la phrase entière d'une règle, le petit « i » et l'appui long ; `PastilleDeChoix` sert toutes les options d'un choix déplié. Au doigt, boutons et pastilles font 44 px.
- Passés dessus : `RangeesObjetsJetes`, `SeLibererDeZone`, `SeTenirPret`, `ChoixDeLActionRestante` (qui ne rend plus que son choix), `LigneDeSelle`, `LumiereDeLaCreature` et les treize actions de base du volet, « Aider » compris (autrefois un menu).
- Dans le volet, un seul choix déplié à la fois, et le résultat s'écrit sous la rangée jouée, plus en bas de la liste.
- `SeLibererDeZone` : ses six gestes suivent le même chemin ; un geste réussi garde sa rangée, sans bouton, le temps de lire le résultat.
- Les mots du §4 partout : « Verbe ▸ » seulement quand il reste un choix (« Tenter », « Poser », « Achever » jouent aussitôt), « Passer » au lieu de « Laisser » pour la Paume vibratoire.
- Au petit écran du MJ, « Se tenir prêt » et les gestes de secours ont leur rangée sous les boutons de la ligne.

**Laissé de côté.** « Se cacher » et le menu « Action… » de la ligne du suivi (petit écran) restent des boutons de la ligne : le volet de la créature a déjà ces rangées.
