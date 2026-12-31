# ☑ V4-385 — Le troupeau vit : naissances par saison, fourrage, hiver, pertes · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Dix brebis bien nourries donnent, sur trois ans et à graine fixe, un troupeau dans une fourchette écrite au test.
- [x] Un hiver sans fourrage fait perdre des têtes, avec une cause lisible.
- [x] Le troupeau d'un PNJ et celui du personnage suivent le même calcul (test).
- [x] Une saison de cent troupeaux coûte moins d'une milliseconde (mesuré).
- [x] Les histoires déjà tirées ne changent pas ; brancher l'abondance de la ville sur la somme des troupeaux attend le banc (V4-262).

**Dépend de.** V4-294 (posséder un bien) ; V4-299 pour la ligne à l'écran.

**Ce qui a été fait** (31 décembre).
- `src/core/economie/troupeau.ts` : la table des six espèces, sourcée ligne à ligne, et `saisonDeTroupeau`, un pas par saison à graine fixe sur les adultes et les petits de chaque portée. Naissances, vieillesse, faim, sécheresse, prédateurs, épizootie, razzia, vol, ventes, lait, laine, œufs ; chaque perte garde sa cause.
- `src/core/nature/periode.ts` : la saison du lieu (printemps au nord, six mois plus tard au sud, pluies sous les tropiques), la même pour la réserve sauvage, les naissances et le récit.
- `src/core/fonctions/elever.ts` : le troupeau est un bien comme un autre, compté par la même saison pour un PNJ et pour le personnage. La pâture vient des communs de la ville et de ses propres terres ; plusieurs troupeaux se la partagent.
- En jeu : « J'achète un troupeau de dix brebis », garder ou vendre les petits, payer un berger, soigner, vendre une part ou le tout. Cela se lit et se règle dans la carte « Ce que tu possèdes ». Un troupeau se confie comme le reste (V4-297), s'hérite, se saisit après un an d'impayés. Pas de migration.
- Le sauvage : la saison des naissances se donne à raconter avec les traces du grand gibier et des prédateurs, sans rien compter.

**Mesuré.** Dix brebis bien nourries : environ vingt-deux têtes après trois ans, de onze à trente et une sur deux mille tirages (le test accepte de dix à trente-cinq), et une quinzaine de pièces d'or par an. Cent troupeaux tiennent sous la milliseconde par saison (test).

**Sources et choix maison.** Portées, lait et œufs : *The Anonymous Husbandry* (XIIIe siècle, trad. Lamond) ; pertes et fertilité : Otte et Chilonda, FAO, 2002 ; prix des bêtes et du fourrage : SRD ; épizootie : la gale de 1279 (Slavin, 2016). Maison : la laine, le prix des œufs, la mortalité des juments et des poules, la charge de la pâture par milieu, la fréquence des razzias, des vols et des épizooties. La viande et le cuir sont dans le prix de la bête vendue, pas vendus à part.

**Limites.** Aucun PNJ ne tient encore de troupeau en ville : la règle l'attend, V4-301 la fera jouer. L'abondance de `livestock` d'une ville reste ce qu'elle était, jusqu'au banc V4-262. L'épizootie se tire par pays, par saison et par espèce, sans être un événement de l'histoire du monde. L'écran de propriétaire de V4-299 reprendra la ligne montrée aujourd'hui dans la carte. Pas encore joué dans une vraie partie.
