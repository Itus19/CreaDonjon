# ☑ V3.2-129 — Étude : porter TownGeneratorOS · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Lire TownGeneratorOS (Watabou, GPL-3.0, Haxe) : taille, ce qu'il produit (remparts, quartiers, rues, bâtiments), ce qu'il demande en entrée, et ce qu'il faudrait porter en TypeScript pur pour `src/core`.
- Comparer avec un générateur écrit à la main, et avec toute autre bibliothèque ouverte trouvée.
- Amender l'ADR 0132 ; prévoir la notice dans `NOTICE.md` si du code est repris.

**Critères d'acceptation**
- [x] L'auteur choisit entre portage et écriture à la main, avec une estimation en tickets.

**Fait (6 décembre).** Étude écrite dans l'ADR 0132, amendement du 6 décembre : TownGeneratorOS fait 2 600 lignes utiles, sans dépendance hors un type `Point` ; recommandation de porter, en quatre tickets à la place de V3.2-130. **Choix de l'auteur (6 décembre) : porter.** Les quatre tickets prévus deviennent V3.2-159 (géométrie), V3.2-160 (modèle et quartiers, parties 2 et 3 réunies) et V3.2-130 (raccord à Azgaar).
