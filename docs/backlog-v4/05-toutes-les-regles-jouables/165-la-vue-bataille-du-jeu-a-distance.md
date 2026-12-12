# ☐ V4-165 — La vue Bataille dans le jeu à distance · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'écran du jeu à distance (`/mj/distance`, ADR 0103) n'a ni plan ni combat. L'écran de bataille est construit pour servir aussi là : même coquille à trois colonnes, le journal du bas devenant le fil de la partie.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Attendre le choix de l'auteur (carte de décision du 12 décembre restée sans réponse) avant de commencer.
- Ajouter une vue « Bataille » à `JeuMjDistance` et à l'écran à distance des joueuses, qui réutilise les composants de V4-158 et V4-163.
- « Montrer le plan » aux joueuses : le réglage déjà décidé (jeu-a-distance, AD-E8).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] À distance, le MJ ouvre la vue Bataille et y mène un combat ; le fil reste lisible en bas.
- [ ] Une joueuse à distance voit le plan si le MJ l'a montré.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158, V4-163.

**Ce qui a été fait** (à remplir à la clôture).
