# ☑ V4-88 — Le marché noir et la contrebande · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un prix fixé, un monopole ou un interdit font naître un commerce caché. Une fois le ticket fait, la personne qui joue peut chercher ce commerce, y acheter et y vendre plus cher, et en courir le risque.

**À faire.**
- Là où une politique retire ou renchérit une denrée (V4-87), un marché noir existe, plus ou moins caché selon la répression du régime.
- Le trouver : contacts, réputation, Investigation ou Persuasion, DD choisi par le moteur ; les PNJ du milieu se tirent à graine fixe à la découverte.
- Les prix : plus hauts que l'officiel à l'achat, meilleurs que l'officiel à la vente d'une denrée interdite.
- Le risque : être vu, dénoncé, fouillé à la porte d'une ville ; les peines viennent de la loi du lieu (V4-47), les suites de la réputation (`specs/reputation.md`).
- Passer une denrée taxée ou interdite sans payer : un jet à l'octroi, avec ses suites.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Sous un interdit, la denrée ne s'achète qu'au marché noir, à un prix plus haut (test).
- [x] Plus la répression est forte, plus le marché noir est difficile à trouver et le risque élevé (test).
- [x] Être pris applique une peine de la loi du lieu et une trace dans la réputation (test).

**Dépend de.** V4-87, V4-47.

**Ce qui a été fait** (28 décembre 2026)
- **Le moteur** (`src/core/economie/marcheNoir.ts`) : ce qui s'y vend, à quel prix, le DD pour le trouver, le risque, la porte d'une ville ([spec, §6.3](../../../specs/economie-des-denrees.md)).
- **Trouver quelqu'un** : un jet par jour et par ville ; la personne naît au wiki à la rencontre, et se revoit sans jet.
- **Acheter et vendre** chez elle : les lots, et quelques objets introuvables sur les étals ; l'encadré « Sous le manteau » du comptoir.
- **Être pris** : un délit de contrebande dans la loi du lieu, une trace dans la réputation, la marchandise saisie.
- **Passer une porte en douce** : la fouille et le péage, au même jet.

**À savoir**
- Le prix « plus haut que l'officiel » vaut pour ce qui est interdit, rationné ou réquisitionné. Sous une taxe, un monopole, un permis ou une régie, la fraude vend au contraire un peu moins cher : sinon personne n'irait.
- En base, la trace est de nature « escroquerie », et sa phrase dit la contrebande : une nature à part demanderait une migration.
- Le marché noir n'existe que dans une ville de la carte, comme le comptoir.
