# ☑ V3.2-141 — Garder la géométrie de la carte à l'import · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [15-rendu-des-cartes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- À la création d'un monde depuis une carte Azgaar (G-7b), extraire une géométrie compacte : cellules (sommets, hauteur, biome, État, lac), rivières, routes et sentiers, côtes (lissées au dessin). Mesuré sur Anteau : 441 ko.
- Un bloc `map_geometry` réservé au MJ sur la fiche de la frise, à côté du `generated_world` (ADR 0133 amendé : un fichier réservé au MJ ne serait pas protégé par la barrière actuelle du stockage). Chaque monde copié (ADR 0126) garde son exemplaire.
- Une carte qu'on ne peut pas dessiner (champs absents) s'importe quand même, sans géométrie.
- Un monde importé avant ce ticket n'a pas de géométrie : la carte (V3.2-142) dira qu'il faut réimporter, sans erreur.
- `docs/QUOTAS.md` dit ce qu'une carte consomme en stockage.

**Critères d'acceptation**
- [x] Réimporter la même carte donne une géométrie identique (`geometry.test.ts`, vérifié aussi sur Anteau).
- [x] ~~Copier un monde ne duplique pas le fichier.~~ Remplacé (ADR 0133 amendé) : la copie emporte le bloc, ≈ 0,45 Mo de plus par partie, dit dans `docs/QUOTAS.md`.

**Dépend de.** G-7b (fait).
