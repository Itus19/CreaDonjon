# ☐ V4-403 — Un objet vient de quelque part : un peuple, une ville, une époque · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le niveau d'un objet ne doit pas suivre le personnage mais qui l'a fait. Une fois le ticket fait, le moteur sait dire, pour un lieu et une année, quelles matières, quels niveaux d'artisan, quelle part de magie et quels éléments favoris donnent ses objets.

**À faire.**
- `src/core/butin/provenance.ts` : `provenanceDe(monde, lieu, année, graine)` (spec §7), d'après l'abondance des denrées (V4-84), les institutions et savoirs (V4-39, V4-36, V4-344), la place de la magie (V4-42), les domaines des dieux (V4-384), l'empreinte de la contrée (V4-98), la langue (V4-37).
- Rien n'est gardé : la provenance se recalcule de l'histoire. Aucune lecture de plus par tour (`docs/QUOTAS.md`).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une ville sans fer donne plus de bronze et d'os qu'une ville qui en produit (test).
- [ ] Une capitale avec une école donne des factures plus hautes qu'un hameau, sur mille tirages (test).
- [ ] Au réglage de magie « aucune », aucun objet enchanté ne sort (test).
- [ ] Une foi du Soleil pose plus souvent la Lumière et le Feu (test).

**Dépend de.** V4-401, V4-402.

**Ce qui a été fait** (à remplir à la clôture).
