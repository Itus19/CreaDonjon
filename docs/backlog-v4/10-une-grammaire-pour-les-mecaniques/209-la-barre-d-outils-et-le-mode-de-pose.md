# ☑ V4-209 — Le plan : une barre d'outils et un seul mode de pose · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Chaque mode du plan a sa consigne et ses boutons (« Terminer », « Valider », « Retourner »). Une fois le ticket fait, la barre du §2.3 existe et Zone, Mur et Déplacer partagent le même mode de pose.

**À faire.**
- Forme : le geste sur le plan (§2.3).
- **Maquette d'abord** (MJ, téléphone d'une joueuse), validée par l'auteur.
- `PoseZone` et `PoseTeleportation` deviennent des outils de la barre ; la poussée, le saut, la Bourrasque et la lanterne passent par « Déplacer » ou par la direction du même mode.
- Une pose demandée par une rangée ouvre ce mode et lui rend la main.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Zone, mur, téléportation et poussée se posent avec la même consigne, le même aperçu et « Annuler » / « Valider » au même endroit.
- [x] Pendant une pose, aucun jeton ne bouge (test).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-208.

**Ce qui a été fait** (27 décembre 2026).
- **Esquisse A retenue** (`barre-du-plan/esquisses.html`, fichiers du projet), prise sans attendre selon la consigne d'autonomie de l'auteur ; il corrige après coup s'il le souhaite. Barre au-dessus du plan, bandeau de pose dessous.
- **La barre** (`plan/BarreDuPlan.tsx`) : la vue, puis Zone, Mur, Déplacer. Un outil sans objet est absent ; un seul choix s'ouvre d'un toucher, plusieurs se déplient. « Obstacles et abris » et « Pièges » suivent et gardent leur nom jusqu'à V4-210.
- **Le mode de pose** (`plan/BandeauDePose.tsx`, logique pure et testée dans `lib/ui/plan/poses.ts`) : la consigne, « 2 créatures prises », « Annuler » puis « Valider ». Rien ne part au serveur avant « Valider », y compris pour un mur, un vent ou une lanterne, qui partaient à la dernière touche. Une touche de plus ajuste. Toucher un jeton pose à son emplacement.
- **Rangées** : `Zone` prend les sorts de zone, la direction de la Bourrasque et de la lanterne ; `Mur`, la pose, les coudes, la poussée et le côté brûlant ; `Déplacer`, la téléportation et le saut choisi dans la capsule (qu'on peut toujours glisser).
- **Une rangée demande une pose** (`plan/PoseSurLePlan.tsx`, `lib/ui/hotesDuPlan.ts`) : si le plan du combat est à l'écran, il prend la main et la rangée attend ; sinon un plan s'ouvre dans la fiche, avec le même mode. La fenêtre d'annonce de déplacement garde le sien, parce qu'elle couvre l'écran.
- **Corrigé au passage** : l'aperçu d'un mur qui repousse compte maintenant une créature qui porte une lanterne ou une aura, et ne compte plus une créature à 0 PV, comme le serveur.
- Aucune requête de plus, aucune migration.
