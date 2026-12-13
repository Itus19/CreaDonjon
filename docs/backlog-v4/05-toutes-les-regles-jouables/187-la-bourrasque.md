# ☐ V4-187 — La Bourrasque : une ligne de vent qui part du lanceur, repousse et disperse les gaz · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-181 (13 décembre, PR 379) a laissé : Bourrasque n'est pas jouable, et c'est elle qui disperse les nuages (Nappe de brouillard, Nuage nauséabond, Brume mortelle : « à moins qu'un vent fort la disperse »).

**À faire.**
- **Lire d'abord** : `docs/adr/0172-le-mur-est-une-zone-qui-dure.md` (gaz `scene.gas`, `wall.repels_gas`), `src/core/rules/zones.ts`.
- **Une nouvelle forme de zone** : une ligne de 18 m sur 3 m qui part du porteur dans une direction choisie (aujourd'hui, une ligne n'est qu'un mur) ; la direction se change par une action Bonus.
- **Esquisses d'abord** (règle de l'auteur) : comment on choisit la direction sur le plan, à la table et au téléphone ; en solo, vers la cible nommée.
- Sauvegarde de Force à la pose et à la fin du tour dans la ligne : repoussé de 4,50 m le long de la ligne (brique C11).
- Se déplacer vers le lanceur dans la ligne coûte le double.
- Un gaz que la ligne touche est dispersé : son sort prend fin (Brume mortelle, Nappe de brouillard, Nuage nauséabond).

**Critères d'acceptation**
- [ ] Une Brume mortelle touchée par la Bourrasque prend fin.
- [ ] Une créature qui finit son tour dans la ligne et rate sa sauvegarde est repoussée de 4,50 m.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-181.
