# ☑ V4-207 — La capsule du tour : la même à la table et en solo · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** La table a sa capsule dans `BandeauDeCombat`, le solo son `BandeauDuTour`. Une fois le ticket fait, un seul composant montre ce qui reste du tour, l'allure et « Finir le tour ».

**À faire.**
- Forme : la capsule du tour (§2.4).
- Extraire la capsule de `BandeauDeCombat` ; `BandeauDuTour` la rend au-dessus de la barre « Que fais-tu ? ».
- Le calcul reste celui du noyau (`resteDuTour`) ; aucune requête de plus.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Le solo et la table rendent le même composant, avec les mêmes pastilles dans le même ordre.
- [x] Une pastille dépensée reste visible, barrée, des deux côtés.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (27 décembre 2026). La capsule de la table est sortie dans `components/shared/CapsuleDuTour.tsx` ; le solo la rend, avec « Finir le tour » à sa droite. Le solo y gagne les points Réaction et Interaction et la barre de mouvement ; la relecture du fil dit si la réaction est dépensée, sans requête de plus. L'allure reste réglée à la table seulement : en solo, c'est la phrase qui la dit.
