# ☑ V3.2-115 — Trouver des intrigues dans la chronique (tamisage) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Plus tard. Quand la chronique saura produire des figures et des trahisons (couches 2 et 3, `specs/generation-du-monde.md` §9.2), un tamis cherche des motifs d'histoire dans ses faits (« A a trahi B ; un descendant de B vit ; A est au pouvoir ») et les donne comme conditions de distribution aux gabarits (méthode de Felt et Winnow, Kreminski : l'idée, pas le code).
- Le tamis est une fonction pure de la chronique figée : il ne crée aucun fait.

**Critères d'acceptation**
- [x] Tests sur une chronique de test : une trahison suivie d'une descendance vivante donne une rancune utilisable par un gabarit de vengeance (`sifting.test.ts`).

**Fait (5 décembre).**
- `src/core/intrigues/sifting.ts` : `siftGrudges` cherche dans la frise le motif « la maison A a renversé la maison B ; la lignée de B vit en exil ; A règne encore » (entrées `history:house`, `history:usurpation`, `history:exile` de V3.2-146). Une entrée écrite à la main n'en est pas une.
- `grudgeNotables` rend chaque rancune en deux notables de la ville d'exil : une personne de la lignée déchue (motif vengeance) et un·e émissaire de la maison au pouvoir (motif devoir), liés par une haine. Le gabarit « La vengeance » y trouve son vengeur et sa cible ; une intrigue qui les choisit leur donne une page, comme aux autres notables.
- `faireVivreLesIntrigues` ajoute ces notables au vivier d'une ville tirée d'une carte (`settlement.siteId`).

**Coût.** Les blocs `timeline` du monde, à chaque rattrapage d'une ville tirée d'une carte.

**Limite.** Seuls les mondes créés après V3.2-146 ont des maisons dans leur chronique. Un seul motif pour l'instant ; d'autres (une guerre perdue, une lignée éteinte) viendront avec d'autres couches.

**Dépend de.** V3.2-146 (couches 2 et 3 de l'histoire), V3.2-108.
