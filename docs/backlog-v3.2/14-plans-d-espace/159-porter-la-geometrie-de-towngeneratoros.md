# ☑ V3.2-159 — Porter la géométrie de TownGeneratorOS · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Première partie du portage choisi par l'auteur le 6 décembre (V3.2-129, ADR 0132) : les briques géométriques sur lesquelles TownGeneratorOS bâtit une ville, en TypeScript pur sous `src/core/worldgen/ville/`.

**À faire.**
- Points mutables comparés par identité, aléa à congruence en instance (plus de global), polygones, Voronoï, graphe et plus court chemin, utilitaires de tableaux.
- En-tête GPL-3.0 et attribution à Watabou dans chaque fichier ; entrée dans `NOTICE.md`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Les fonctions portées rendent, sur des cas faits à la main, ce que rend l'original.

**Dépend de.** V3.2-129.

**Ce qui a été fait** (6 décembre, PR #156, corrigé dans la PR #157). `point.ts`, `alea.ts`, `tableaux.ts`, `geomUtils.ts`, `polygon.ts`, `voronoi.ts`, `graph.ts`, tests dans `geometrie.test.ts`. La PR #157 a rétabli le calcul du cercle circonscrit sur les sommets dans l'ordre reçu, comme l'original : sur les sommets réordonnés, deux sommets à la même hauteur rendaient la tangente infinie et la triangulation bouclait sans fin (test de non-régression).
