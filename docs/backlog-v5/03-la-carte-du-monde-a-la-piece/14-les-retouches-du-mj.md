# ☐ V5-14 — Le MJ retouche la carte : le monde, la contrée et la ville · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Après l'import, le MJ ne peut ni ajouter un village, ni effacer une route, ni poser une forêt (`docs/audit/2026-12-30-generation-de-carte.md` §4.8). Une fois le ticket fait, il retouche chaque palier dans l'app, et toute retouche s'annule.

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
