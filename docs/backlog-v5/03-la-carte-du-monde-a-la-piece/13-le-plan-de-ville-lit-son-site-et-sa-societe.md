# ☐ V5-13 — Le plan d'une ville lit son site et sa société · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le plan d'une ville ignore où elle est et qui y vit : la mer d'un port est tirée au hasard, le fleuve n'y passe pas, un village de 80 âmes a autant de quartiers qu'un bourg de 900 (`docs/audit/2026-12-30-generation-de-carte.md` §4.6). Une fois le ticket fait, le plan suit la carte et la société.

**Lignes directrices (V5-10).** L'ADR 0222 et `specs/generation-du-monde.md` §12.4, §12.6 et §12.8 font foi.
- **Le site vient de la contrée** (§12.4) : le côté de la mer, l'entrée et la sortie du fleuve, les directions des liens sont des entrées de `planDeVille`, plus un tirage. Sans géométrie (un vieux monde), le comportement d'aujourd'hui reste.
- **Un village ou un hameau** : une rue ou un carrefour bordé de maisons, leur parcelle derrière, pas de quartiers ni de mur (la méthode de Village de watabou, §12.8) ; un générateur à part, plus simple que le portage de la ville.
- **La rivière, les quais, les faubourgs le long des routes** : ce que la version en ligne de City a et que notre portage n'a pas (§12.8). À écrire ici, d'après la méthode, sans code repris.
- **L'emboîtement des pièces** : les huit points du §12.6, dans l'ordre. `batimentsDesLieux` regarde le besoin du lieu ; la découpe donne ses dimensions à chaque pièce ; `drawSpacePlan` gagne une entrée facultative « dimensions données » et « mur de chaque sortie ». Le tirage n'échoue jamais (point 6).
- **Changement de forme à valider** : deux champs facultatifs sur une pièce de `rooms`, `floor` et `next_to`, sans changer `__v`, sans migration ; `space_plan` gagne `tirage` (absent : 1). `docs/SCHEMA.md` le dit.
- **La version de tirage de la ville monte.** Avant : chaque lieu qui a une page reçoit sa place notée (ADR 0222, point 5), pour garder son bâtiment ou le plus proche. Les pièces qui ont des retouches gardent l'ancien tirage (§12.6, point 8).

**À faire.**
- Tests d'abord. Le site : la mer du côté que dit la géométrie, le fleuve à travers la ville, les portes face aux liens de la carte.
- La taille : un hameau et un village ont un plan à leur mesure (quelques maisons le long d'un chemin), sans muraille par défaut.
- La société (la méthode d'Ultima Ratio Regum) : quartier des métiers d'après les ressources, quartier riche et bas quartiers d'après les classes (V4-39), temple d'après la foi, quartier d'un peuple d'après les mœurs (V4-35), friche d'un quartier détruit (V4-220).
- Les pièces d'un lieu tiennent dans l'empreinte de son bâtiment (d'après V5-10).
- Les plans des villes déjà visitées changent : le dire dans le ticket, et garder la place des lieux qui ont une page.

**Critères d'acceptation**
- [ ] Un port a la mer du bon côté ; une ville de fleuve a son fleuve.
- [ ] Deux villes de même taille et de sociétés différentes ont des quartiers différents.
- [ ] Un lieu qui avait une page garde un bâtiment.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-10.

**Ce qui a été fait** (à remplir à la clôture).
