# ☐ V4-155 — Poser vite les jetons du combat à la table, sur une grille de 1,50 m · `M` · sans modèle IA · Modèle conseillé : Sonnet (écran)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demandé par l'auteur le 11 décembre 2026. À la table avec une MJ humaine, copier en quelques secondes, en début de combat, la disposition des figurines sur le plan du combat (écran de la MJ), puis les déplacer à la main ; le moteur (auras, zones qui durent, attaques d'opportunité, poussée, téléportation) lit déjà ces positions. Le plan actuel (V3.1-170) est sans grille : on y ajoute une grille de 1,50 m et la pose rapide.

**À faire.**
- Esquisses d'abord (`/mnt/project-files/poser-les-jetons/esquisses.html`, A, B recommandée, C), puis le choix de l'auteur.
- Grille de cases de 1,50 m, jetons aimantés au centre d'une case, distance affichée « N cases · M m » (diagonale = 1 case, règles 2024).
- Pose rapide : réserve « À poser », « Tout ranger » ; selon l'esquisse choisie, saisie facultative « à N cases de… » (première case libre à cette distance, côté au choix, correction à la main).
- Rester compatible avec la pastille manuelle « Dans l'aura de… » (V4-146) : sans jetons, la pastille sert ; avec jetons, l'aura se lit sur le plan.

**Critères d'acceptation**
- [ ] Quatre PJ et un monstre se posent en moins d'une minute ; chaque jeton occupe une case.
- [ ] Les distances s'affichent en cases et en mètres ; la diagonale compte une case.
- [ ] Les zones, auras et attaques d'opportunité se mettent à jour quand on glisse un jeton.
- [ ] Les joueuses ne voient que leur vue filtrée ; le solo est inchangé.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V3.1-170 (plan), V4-108 (zones).
