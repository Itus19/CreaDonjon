# ☐ V4-385 — Le troupeau vit : naissances par saison, fourrage, hiver, pertes · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Demande de l'auteur** (31 décembre 2026) : « dans les bêtes et animaux il y a bien la natalité qui est simulée ? En élevage, par saison, etc. ? » La réponse était non.

**Objectif.** Un troupeau possédé grandit et rétrécit de lui-même, saison après saison, selon l'espèce, la pâture et l'hiver. Le personnage peut tenir un élevage comme un atelier ; un PNJ aussi, par la même règle.

**Déjà là, à reprendre et non à refaire** (vérifié le 31 décembre). La réserve d'une contrée suit la saison et s'épuise, par crans (`src/core/nature/reserve.ts`, V4-75 à 79) : c'est un niveau, pas des naissances. Le bétail d'une ville est fondu dans sa récolte ; une razzia en coûte 5 % (`sim/recoltes.ts`, `PERTE_DU_BETAIL`), et le bétail perdu pèse sur la récolte suivante (V4-333). L'abondance de `livestock` existe (`economie/`). Le troupeau est l'un des six genres de bien (`specs/societes.md` §12.3), sans règle de croissance. Les bêtes du catalogue (`nature/catalogue.ts`) n'ont ni portée ni gestation.

**Lignes directrices.** `specs/societes.md` §5.9, « Le troupeau qui croît » : la table des espèces, les trois temps d'une saison (naissances, pertes, ce qu'on retire), la borne de la pâture, la symétrie, et ce qui change pour le sauvage.

**Travail.**
- Noyau pur, tests d'abord : `src/core/economie/troupeau.ts` (ou à côté de la propriété si elle est déjà codée) : un pas par saison sur un compte de têtes par espèce et par âge (jeunes, adultes), à graine fixe.
- La table des espèces en donnée, chaque chiffre vérifié à une source ou marqué « choix maison ».
- La saison des naissances lue dans le climat du lieu, comme la réserve ; jamais un calendrier fixe.
- Les pertes branchées sur ce qui existe : météo de l'hiver, réserve de prédateurs, épizootie, razzia, vol.
- Ce qu'on retire rejoint les denrées existantes (viande, lait, laine, cuir) au prix du lieu.
- Le sauvage : la saison des naissances donnée à raconter (`nature/aRaconter.ts`), sans rien compter de plus.
- L'écran : une ligne « troupeau » dans l'écran de propriétaire de V4-299, pas un écran de plus.

**Critères d'acceptation.**
- [ ] Dix brebis bien nourries donnent, sur trois ans et à graine fixe, un troupeau dans une fourchette écrite au test.
- [ ] Un hiver sans fourrage fait perdre des têtes, avec une cause lisible.
- [ ] Le troupeau d'un PNJ et celui du personnage suivent le même calcul (test).
- [ ] Une saison de cent troupeaux coûte moins d'une milliseconde (mesuré).
- [ ] Les histoires déjà tirées ne changent pas ; brancher l'abondance de la ville sur la somme des troupeaux attend le banc (V4-262).

**Dépend de.** V4-294 (posséder un bien) ; V4-299 pour la ligne à l'écran.
