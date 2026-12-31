# ☑ V5-14 — Le MJ retouche la carte : le monde, la contrée et la ville · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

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
- [x] Une ville ajoutée par le MJ se voit sur la carte, se visite, et entre dans le voyage.
- [x] Une retouche annulée rend le tirage d'origine.
- [x] Une personne qui joue ne reçoit rien d'une retouche qu'elle ne connaît pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-10, V5-11.

**Ce qui a été fait** (31 décembre 2026).

- **Le bloc `map_edits`** (`src/core/schemas/blocks/mapEdits.ts`), réservé au MJ, hors palette, écarté des liens publics. Aucune migration. Le Monde se range sur la page de la frise, la contrée et le plan sur la page de la ville du pays, qui naît s'il le faut.
- **Les règles pures** (`src/core/worldgen/retouches/`), une par palier : le tirage n'est jamais modifié, tout retirer le rend, et ce qui ne trouve plus sa place est rendu orphelin.
- **Le Monde** : villes, routes et lieux d'aventure s'ajoutent, se retirent, se déplacent, se renomment ; le biome et la hauteur se repeignent, sur la terre seule. Une ville ajoutée entre dans le voyage, et ses pages naissent quand on approche.
- **La contrée** : villages, hameaux, chemins, ponts, gués, sol, lieux épinglés. **La ville** : lieux épinglés sur un bâtiment, bâtiments, murs, portes.
- **L'écriture** (`retouchesDeLaCarte.ts`, route `/api/worlds/:slug/retouches`) : l'écran n'envoie qu'une intention, le serveur calcule le reste.
- **Le passage d'année** : la simulation lit toujours la carte tirée. Une ville retirée tombe en ruine tout de suite (`tomberEnRuine`) ; sans cela, des migrants la repeuplaient dans l'année.
- **L'écran** : la pastille « Carte » sur la carte du MJ, essayée dans un navigateur sur un monde d'essai, à 1100 et 390 px.

**Écarts avec les lignes directrices.** L'outil est sur la carte du MJ (page de la frise), et non dans la `BarreDuPlan` : celle-ci ne sert que le combat. La réimportation d'une carte sur un monde existant n'existe pas dans l'app : il n'y a rien à rejouer.

**Limites connues.** Une ville ajoutée n'est pas simulée : l'histoire l'ignore, sa page garde ce que le MJ y écrit. Une année passée, une ruine reste dans l'histoire même si la retouche est annulée. Annuler l'ajout d'une ville laisse sa page au wiki. Une route ajoutée peut déplacer, près d'elle, des villages que personne n'a encore vus. Les intrigues et les menaces lisent encore les noms tirés. Pas essayé sur la vraie base.
