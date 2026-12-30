# ☐ V5-18 — Les routes naissent du commerce, sur le relief · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'ensemble des liens est fixé par la carte : deux villes qu'elle n'a pas reliées ne le seront jamais, et aucun tracé ne passe par un col ou un gué (`docs/audit/2026-12-30-generation-de-carte.md` §4.7). Une fois le ticket fait, dans un monde généré, les routes naissent, se fréquentent, s'entretiennent et s'effacent, et la carte les dessine telles qu'elles sont.

**À faire.**
- Tests d'abord, d'après les lignes directrices de V5-16 : le chemin le moins coûteux entre deux villes voisines sur les cellules ; les liens naissent du trafic au lieu d'être donnés.
- Les points de passage (col, gué, pont) deviennent des lieux, avec leur péage ou leur fort quand un État les tient.
- L'entretien selon le trésor de l'État ; une route sans entretien se dégrade (la règle de V4-214).
- La carte dessinée montre le genre simulé (sentier, route, effacé), pour les mondes générés comme pour les cartes importées.
- Une carte dessinée par l'auteur garde ses routes au présent.
- Budget du pas annuel dit et tenu.

**Critères d'acceptation**
- [ ] Sur dix graines, le réseau du présent relie toutes les villes vivantes d'un même État, et aucune route ne traverse une chaîne ailleurs qu'à un col.
- [ ] Une ville fondée hors carte finit reliée à plus d'une voisine si son commerce le justifie.
- [ ] Le banc de cohérence tient.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-16, V5-17, V4-266, et le banc de partie entière (V4-262).

**Ce qui a été fait** (à remplir à la clôture).
