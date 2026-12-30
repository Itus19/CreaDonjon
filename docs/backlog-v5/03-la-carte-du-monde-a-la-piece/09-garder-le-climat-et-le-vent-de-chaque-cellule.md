# ☐ V5-9 — Garder le climat et le vent de chaque cellule ; lire le climat d'un endroit quelconque · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'import ne garde la température et la pluie d'Azgaar que sous les villes ; le vent n'est pas gardé du tout (`docs/audit/2026-12-30-generation-de-carte.md` §4.2). Hors des villes, le moteur prend le climat de la ville la plus proche, même derrière un col. Une fois le ticket fait, tout point de la carte a son climat.

**À faire.**
- Tests d'abord, sur une petite carte d'essai : `climatDe(géométrie, point)` rend température, pluie, altitude, côte et vent dominant de la cellule.
- À l'import (`azgaar/geometry.ts`), garder par cellule la température et la pluie, quantifiées sur un octet chacune, et la bande de vent de sa latitude. Champs facultatifs du bloc `map_geometry` : une carte importée avant reste lisible et retombe sur le climat des villes.
- Le voyage et la contrée d'un tronçon (`nature/pays.ts`) lisent le climat de l'endroit, plus celui de la ville proche.
- Dire le poids ajouté au bloc (cible : moins de 30 ko sur Anteau) et vérifier qu'aucune requête ne s'ajoute par tour.
- Relire dans le code d'Azgaar (dépôt public, non minifié) comment il calcule vents et pluie, et l'écrire en dix lignes dans `specs/generation-du-monde.md` §8.

**Critères d'acceptation**
- [ ] Le climat d'un point quelconque est lisible dans le noyau, testé.
- [ ] Une carte importée avant ce ticket se joue sans changement.
- [ ] Le poids ajouté est mesuré et écrit ici.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
