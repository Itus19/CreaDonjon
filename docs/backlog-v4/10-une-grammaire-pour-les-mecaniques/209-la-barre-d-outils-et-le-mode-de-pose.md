# ☐ V4-209 — Le plan : une barre d'outils et un seul mode de pose · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Chaque mode du plan a sa consigne et ses boutons (« Terminer », « Valider », « Retourner »). Une fois le ticket fait, la barre du §2.3 existe et Zone, Mur et Déplacer partagent le même mode de pose.

**À faire.**
- Forme : le geste sur le plan (§2.3).
- **Maquette d'abord** (MJ, téléphone d'une joueuse), validée par l'auteur.
- `PoseZone` et `PoseTeleportation` deviennent des outils de la barre ; la poussée, le saut, la Bourrasque et la lanterne passent par « Déplacer » ou par la direction du même mode.
- Une pose demandée par une rangée ouvre ce mode et lui rend la main.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Zone, mur, téléportation et poussée se posent avec la même consigne, le même aperçu et « Annuler » / « Valider » au même endroit.
- [ ] Pendant une pose, aucun jeton ne bouge (test).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-208.

**Ce qui a été fait** (à remplir à la clôture).
