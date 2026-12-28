# ☑ V4-38 — Générer la carte du monde sans passer par un import : étude et choix · `M` · sans modèle IA · Modèle conseillé : Opus (étude, sans code livré)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La carte vient d'un fichier Azgaar que l'auteur fabrique et importe à la main ; c'est le plus gros manque pour « un monde neuf à chaque partie ». Une fois le ticket fait, on sait comment générer une carte depuis l'écran de nouvelle partie, et à quel prix.

**À faire.**
- Comparer trois voies, avec une estimation en tickets pour chacune :
  1. **réutiliser le générateur d'Azgaar** (licence MIT) : ce qu'il faut pour le faire tourner sans son interface, dans le navigateur ou sur le poste ; taille, durée, ce qu'on garde ;
  2. **un générateur maison plus simple**, qui ne produit que ce que la simulation lit (le « monde abstrait » de `src/core/worldgen/world.ts` : reliefs, climats, biomes, sites, routes, peuples de départ) ;
  3. **rester sur l'import**, en le rendant plus court (un bouton qui ouvre Azgaar, puis l'import).
- Dire ce que chaque voie donne à l'écran (la carte dessinée du solo lit la géométrie importée, ADR 0133).
- C'est une dépendance possible : nom, licence, taille (`docs/SECURITE.md` §6). L'auteur choisit.
- Rien n'est livré ; l'import actuel reste.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Les trois voies chiffrées, avec leurs limites.
- [x] Une recommandation soumise à l'auteur, et les tickets de la voie choisie.

**Dépend de.** Rien.

**Ce qui a été fait** (28 décembre 2026).
- **L'étude** : [docs/audit/2026-12-28-generer-la-carte.md](../../audit/2026-12-28-generer-la-carte.md), les trois voies chiffrées, avec un essai réel de la première.
- **Recommandation** : embarquer le générateur d'Azgaar dans un cadre isolé. Une carte complète en 3 s, sans réseau, que l'import lit déjà.
- **Les tickets de cette voie** : V4-244 à 246, à ne commencer qu'après le choix de l'auteur (c'est une dépendance).
- **Trouvé en route** : l'import refusait les cartes d'Azgaar 1.164, corrigé par V4-243.
