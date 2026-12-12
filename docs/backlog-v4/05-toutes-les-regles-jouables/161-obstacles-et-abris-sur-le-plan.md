# ☐ V4-161 — Obstacles et abris sur le plan du combat · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le MJ veut poser des cases d'obstacle sur le plan, qui comptent ou non comme abri. Règles 2024 : abri partiel +2 à la CA et aux sauvegardes de Dextérité (la moitié du corps cachée, ou une autre créature sur la ligne), abri important +5 (les trois quarts), abri total : la cible ne peut pas être visée directement.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- S'appuyer sur V4-152 (la cible de modificateur `cover` du noyau) : ce ticket apporte la source « plan ».
- Noyau, tests d'abord (`src/core/rules`) : l'abri entre deux cases d'après les obstacles et les créatures sur la ligne, le plus fort gagne.
- Quatre types de case : mur (bloque, abri total), abri important, abri partiel, terrain difficile (coût double, déjà compté pour les zones).
- Stockage : changement de schéma à prévoir (les obstacles d'un combat). S'arrêter, écrire l'ADR court, montrer le SQL complet à l'auteur avant d'appliquer ; RLS : écriture MJ seulement, lecture par la vue filtrée des joueuses.
- Écran MJ : bouton « Obstacles et abris », on clique des cases, gomme, « Terminé ». L'outil de dés montre l'abri lu sur le plan (« Abri partiel : +2 ») ; le MJ peut l'ignorer ou en ajouter un à la main.
- Les joueuses voient les obstacles, pas les réglages.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Un mur entre l'attaquant et la cible : la cible ne peut pas être visée, l'outil le dit.
- [ ] Une caisse (abri partiel) sur la ligne : CA +2 au jet, affiché dans le verdict.
- [ ] Une autre créature sur la ligne donne l'abri partiel.
- [ ] Le MJ peut ignorer l'abri proposé ; le journal le note.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-152, V4-155.

**Ce qui a été fait** (à remplir à la clôture).
