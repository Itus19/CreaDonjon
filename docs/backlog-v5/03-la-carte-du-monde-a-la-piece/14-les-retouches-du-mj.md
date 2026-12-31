# ☐ V5-14 — Le MJ retouche la carte : le monde, la contrée et la ville · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Après l'import, le MJ ne peut ni ajouter un village, ni effacer une route, ni poser une forêt (`docs/audit/2026-12-30-generation-de-carte.md` §4.8). Une fois le ticket fait, il retouche chaque palier dans l'app, et toute retouche s'annule.

**Lignes directrices (V5-10).** L'ADR 0222 (points 6 à 9) et `specs/generation-du-monde.md` §12.5 et §12.7 font foi ; esquisse **R1** (`/mnt/project-files/carte-paliers/esquisses.html`).
- **Un seul type de bloc**, `map_edits`, de la forme du §12.5 : sur la fiche du monde pour le Monde, sur la page de la ville pour sa contrée et son plan. Ajouté à `GM_ONLY_BLOCK_TYPES`, hors palette, écarté des liens de partage (le test de couverture de `publicShare` le vérifie). `block_type` n'est pas contraint en base : aucune migration attendue ; si la vérification dit le contraire, le SQL entier va à l'auteur.
- **Une retouche s'ancre à un endroit** (identifiant, case du quadrillage, point en mètres), jamais à un rang dans un tirage. Bornes : 400 retouches et 64 ko par bloc, 200 cellules par `paint`.
- **Appliquer** : une fonction pure par palier, `(tirage, retouches) -> carte`, comme `applyPlanEdits` ; elle rend aussi les **orphelines**. Le moteur n'efface jamais une retouche.
- **La simulation** (défaut de l'ADR 0222, point 9, tant que l'auteur n'a pas répondu à la carte de V5-10) : la retouche vaut à partir de son `jour` ; une ville retirée devient un lieu d'aventure « ville morte » daté ; une ville ajoutée est fondée ce jour-là ; rien du passé n'est rejoué. Une carte réimportée sur un monde mené par une personne garde les pages et rejoue les retouches ; une partie solo en cours ne se réimporte pas.
- **L'écran** : la forme « le geste sur le plan » (`specs/grammaire-des-mecaniques.md` §2.3). Un outil **Carte** (MJ) dans `BarreDuPlan`, des pinceaux par palier (tableau de l'esquisse), `BandeauDePose` pour poser, `BandeauDePeinture` pour peindre des cases ou des cellules ; la liste des retouches dans un volet, avec « Retirer » et « Reposer ». Aucune barre à part.
- La personne qui joue ne reçoit jamais le bloc : la carte retouchée passe par les mêmes filtres que la carte tirée.

**À faire.**
- Une liste de retouches par palier, dans un bloc réservé au MJ, appliquée par-dessus le tirage (comme `space_plan`). La base tirée n'est jamais modifiée.
- Monde : ajouter, retirer, déplacer, renommer une ville, une route, un lieu ; repeindre le biome ou la hauteur d'un groupe de cellules.
- Contrée : poser ou retirer un village, un bois, un pont. Ville : épingler un lieu sur un bâtiment, ajouter ou raser un bâtiment, un mur.
- L'écriture passe par `canEditEntity` et Zod ; le bloc est écarté des liens publics.
- Ce que la simulation en fait, selon le choix de l'auteur dans V5-10.
- L'écran, d'après l'esquisse de V5-10.
- **Changement de schéma à valider** : un type de bloc nouveau. S'il demande une migration, son SQL entier est montré à l'auteur avant la fusion.

**Critères d'acceptation**
- [ ] Une ville ajoutée par le MJ se voit sur la carte, se visite, et entre dans le voyage.
- [ ] Une retouche annulée rend le tirage d'origine.
- [ ] Une personne qui joue ne reçoit rien d'une retouche qu'elle ne connaît pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-10, V5-11.

**Ce qui a été fait** (à remplir à la clôture).
