# ☑ V4-327 — La terre à bout se voit : réserve, étal et raison dite · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche `terres` garde les terres qui ont cédé (`history_present.land`), mais en partie seule une phrase du récit le dit. Une fois le ticket fait, la personne qui joue le constate sans modèle : on trouve moins à cueillir et à chasser, la ressource épuisée manque à l'étal, et le moteur dit pourquoi.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- `nature/reserve.ts` lit `land` : la réserve du pays baisse selon la nature de la ruine (sol lessivé, forêt rasée, mine vidée…).
- `economie/abondance.ts` et `prix.ts` : la ressource épuisée de la ville n'est plus abondante ; la raison rendue nomme la terre (« les coupes sont à blanc depuis l'an … »).
- La page de la ville garde sa ligne ; la plume reçoit le fait.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [x] Dans une ville dont la forêt a cédé, le bois n'est plus abondant et la raison le dit (test du noyau).
- [x] La réserve de cueillette d'un pays à la terre lessivée est plus basse qu'à côté (test).
- [x] Un monde sans `land` se comporte comme avant.

**Dépend de.** V4-263. Indépendant du banc.

**Ce qui a été fait** (30 décembre 2026).
- **La réserve** (`nature/reserve.ts`) : une contrée porte la terre qui a cédé autour d'elle (`terre`). Elle vient de `terreDuPresent` (résumé de l'histoire), ou de la page de la ville à défaut. La table `CE_QUE_LAISSE_LA_TERRE` dit ce que chaque nature de ruine laisse de chaque famille :
  - une forêt rasée garde 35 % de son bois et 60 % de son gros gibier ;
  - un champ lessivé, raviné, salé ou en poussière donne moins de racines, de fruits et d'herbes ;
  - le poisson ne change pas.
  La cueillette, la chasse, la traque et le marché suivent, puisqu'ils lisent la même contrée (`pays.ts`, `recolte.ts`, `marche.ts`).
- **L'étal** (`economie/abondance.ts`) : le présent du commerce lit `present.land`. La ville à la terre à bout perd des crans sur ce qu'elle produisait (`CE_QUE_RETIENT_LA_TERRE` : le bois et la viande pour une forêt rasée ; le grain, les légumes et parfois le bétail pour les champs). Elle n'est plus jamais abondante, par elle-même, de ce qu'elle a perdu. Ce qu'il en reste vient des voisines.
- **La raison** (`prix.ts`) : il y a une nouvelle raison `terre`, avec la nature et l'année, quand la denrée serait moins rare sans la terre perdue. La famine et la monnaie seule restent dites d'abord. La phrase (`denreesFr.ts`) est par exemple « Les coupes sont à blanc depuis l'an 280, et la terre d'ici n'en donne plus guère. » Elle se dit même quand le prix n'est pas encore cher, et elle va au récit comme toute raison de prix.
- **La page et la plume** : la page de la ville gardait déjà sa ligne. La plume reçoit le fait par la ligne du marché.
- **Coût** : aucune requête de plus. Le calcul « sans la terre » ne se fait qu'une fois, et seulement si une raison le demande.
