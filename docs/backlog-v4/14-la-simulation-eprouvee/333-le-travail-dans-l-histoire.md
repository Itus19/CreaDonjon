# ☑ V4-333 — Le travail dans l'histoire : bras qui manquent, enclosure, guildes, morts au travail (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce qui fait changer un régime de travail au fil de l'histoire, et ce que cela change (`specs/societes.md` §5.6, §5.7, §5.9, §5.10), sans couche nouvelle.

**Lignes directrices** (Fable, 30 décembre). Une cause par commit :
1. La bascule dans la couche `societe` : recalcul avant et après, événement `labour_shift` avec sa cause, **un secteur par ville et par pas**.
2. Les bras qui manquent ou abondent : le glissement des liens et le facteur du prix du travail (±30 %).
3. Les lois `wage_cap` et `enclosure` dans la table des lois de V4-277 ; les trois conditions qui font tenir un commun.
4. Les guildes : en réglage `vivant`, l'effet `richesse` vaut 1 ; ce que la guilde ferme (`entry`).
5. Le visage du grief selon le lien (grève, redevance refusée, outil brisé, départ des compagnons, fuite), sur l'échelle existante.
6. Les morts et les constructs au travail ; les maîtres à longue vie.
7. Le bétail perdu pèse sur la récolte suivante.

À ne pas faire : donner à un régime un bonus de production ; faire épuiser la terre plus vite par un commun ; ajouter un degré à l'échelle de la contestation.

**Critères d'acceptation**
- [x] À graine fixe, une épidémie qui ôte un cinquième d'une ville fait monter le prix du travail et glisser un lien, cause au journal.
- [x] Une loi `enclosure` fait basculer un commun et grossit la part « à l'écart ».
- [x] Le pas annuel ne monte pas de plus de 2 % ; réglage `simple` inchangé à l'octet.

**Dépend de.** V4-332, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre).
- Noyau `src/core/worldgen/travail.ts` : les bras (`short`, `plenty`) font glisser les liens de la terre et des ateliers ; `facteurDuPrixDuTravail` (±30 %, l'usage ne bouge pas, la couronne plafonne, la guilde paie plus haut) ; `communTient` ; les lois `wage_cap` et `enclosure` ; `changementDuTravail` nomme la cause d'une bascule par des essais contrefactuels ; le visage du grief selon le lien ; les morts et les constructs au travail ; `maitresALongueVie`.
- Lois : `wage_cap` et `enclosure` dans les traces (`reponses.ts`), leurs effets et la norme heurtée (`lois.ts`) ; les possédants les réclament quand les bras ou la terre manquent (`demandes.ts`).
- Histoire : `sim/basculesDuTravail.ts`, événement `labour_shift` (journal, frise, récits, tamis) ; la contestation de « qui travaille » porte son visage (`face`) ; l'effet `richesse` des guildes vaut 1 en `vivant` ; l'enclosure grossit la part « à l'écart » ; la razzia d'une bande ôte un vingtième de la récolte.
- Mesures sur Anteau : `simple` identique à l'octet sur 10 graines × 1000 ans ; en `vivant`, 2000 ans en 11,7 s contre 11,8 s sans le travail (dans le bruit). Sans la lecture à tour de rôle et les bascules tenues, le pas coûtait +20 % et le journal comptait 23 000 bascules en mille ans ; il en compte 7 200.
- Tests : `travail.test.ts` (7 de plus), `sim/basculesDuTravail.test.ts` (épidémie, enclosure, octet).
- **Limites pour Gab** : le grief des morts au travail et celui des maîtres à longue vie (les compagnons qui partent, la guilde rivale) n'entrent pas dans la contestation, qui ne connaît que des lois ; un grief sans loi serait une brique nouvelle. `maitresALongueVie` est écrit mais pas encore lu par l'histoire. Le manque de bras lit des relevés hors de l'instantané : une histoire reprise d'un instantané relit pendant dix ans le plus haut de la ville.
