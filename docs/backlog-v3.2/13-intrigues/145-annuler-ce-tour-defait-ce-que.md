# ☑ V3.2-145 — « Annuler ce tour » défait ce que le moteur a fait vivre pendant le tour · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Demande de l'auteur (5 décembre). Pendant un tour, le passage d'une semaine fait vivre les intrigues : elles avancent, naissent, posent des indices, écrivent des effets (régime, attitudes, liens, frise, fiches). Seule l'intrigue déjouée par une quête était relevée (V3.2-112) ; le reste survivait à l'annulation.

- Le rattrapage déclenché par un tour relève chaque écriture dans le journal du tour, comme l'intrigue déjouée : l'état d'avant de chaque bloc `intrigue` changé, les intrigues nées (leur fiche), les indices posés, les effets de bord.
- « Annuler ce tour » les défait : blocs remis, fiches nées retirées, paragraphes d'indice retirés.
- Le fil rouge (`chaptersOpened`, `enemyId`) vit dans la scène, déjà remise par l'annulation.

**Critères d'acceptation**
- [x] Tests : un tour qui fait naître une intrigue, puis annulé, la retire ; un indice posé pendant le tour est retiré ; un bloc avancé revient à son état d'avant (`turnUndo.test.ts`).

**Fait (5 décembre).**
- Le passage d'une semaine pendant un tour (`turnLoop`) et un déplacement proposé par la narration (`moveSceneAfterNarration` → `setScene`) donnent leur session au moteur des intrigues, qui relève chaque écriture (`releveDuTour`).
- Relevés : l'état d'avant de chaque bloc `intrigue` changé (`intrigue_before`), toute fiche née (`entity_created` : l'intrigue, la page d'un notable), les blocs texte où un indice est posé (`block_before`, `block_created`), la quête liée passée en échec (`block_before`), en plus des effets déjà relevés (régime, attitudes, liens, frise).
- La prophétie apprise pendant le tour porte un relevé du tour comme source : elle s'oublie avec lui, comme tout savoir des PNJ.
- « Annuler ce tour » retire une fiche née pendant le tour (suppression douce) et tous ses liens, ce qui rend aussi le notable à son état calculé.
- Hors d'un tour (le panneau de scène, l'ouverture), rien n'est relevé : il n'y a pas de tour à annuler.

**Limites.** Le nom donné par l'habillage à une fiche déjà née n'est pas remis (il le sera au prochain habillage) ; la proposition d'IA consignée dans `ai_proposals` reste, comme journal.
