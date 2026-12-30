# ☐ V5-13 — Le plan d'une ville lit son site et sa société · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le plan d'une ville ignore où elle est et qui y vit : la mer d'un port est tirée au hasard, le fleuve n'y passe pas, un village de 80 âmes a autant de quartiers qu'un bourg de 900 (`docs/audit/2026-12-30-generation-de-carte.md` §4.6). Une fois le ticket fait, le plan suit la carte et la société.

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
