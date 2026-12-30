# ☐ V4-277 — Les lois ont des gagnants et des perdants, et on les conteste (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder la conception de [V4-276](276-concevoir-les-lois-et-la-contestation.md) : une loi pèse sur des groupes et non sur l'État entier, un groupe lésé et organisé conteste par degrés, et le pouvoir cède, réprime ou retire la loi. Dans l'histoire simulée comme au présent du jeu.

**À faire** (détail dans les lignes directrices que V4-276 écrira ici).
- Le noyau d'abord, tests d'abord : la forme de société et ses groupes, l'effet d'une loi par groupe, le grief, le degré, l'issue. Que des données pour le catalogue.
- Les couches `edits`, `reponses`, `societe`, `politique` lisent ces effets à la place de `EFFETS_DANS_L_HISTOIRE`. Aucune couche nouvelle (V4-261).
- Le journal dit la cause : telle émeute pour telle loi, telle loi retirée après telle grève.
- Au présent : les événements de la semaine et le tamis (V4-222) reçoivent ces faits ; le personnage peut s'en mêler par les faits qui pèsent (V4-220).
- Le banc de cohérence gagne ses mesures (lois contestées, issues), sur dix graines d'Anteau.

**Lignes directrices** (Fable, 30 décembre, d'après `specs/societes.md` §2 et l'ADR 0200). Après V4-270 (les valeurs) et le banc de V4-262.

Dans l'ordre, un commit par étape, tests d'abord :
1. **`groupesDe(ville)`** (`worldgen/groupes.ts`) : les dix genres du §2.2, lus sur le présent ; trois mesures et un poids. Test : une ville sans institution n'a que des groupes peu organisés.
2. **`formeDeSociete(ville)`** : les huit formes, dans l'ordre du §2.3 ; la société à ordres est le cas par défaut, et une ville sans valeurs nouvelles est toujours à ordres (le monde d'aujourd'hui).
3. **Les axes du régime** (`worldgen/regimeAxes.ts`) : les dix listes fermées, `regimeDeDepart`, `nomDuRegime`, `justiceDe`, `droitsDe`. Huit entiers par État dans `sim/politique.ts`, facultatifs ; trois vestiges.
4. **La table des effets par groupe** (données, `economie/politiques.ts` et `worldgen/lois.ts`) : chaque ligne porte un champ `source` (une référence relue, ou `"maison"`). Un test refuse une ligne sans source. Retirer `stabilite` et `richesse` d'`EFFETS_DANS_L_HISTOIRE` ; garder `recette`.
5. **Le grief et le seuil** (`worldgen/contestation.ts`) : les formules du §2.9, telles quelles. Tests des deux critères d'acceptation ci-dessous, à graine fixe.
6. **L'échelle et les issues**, branchées sur ce qui existe : `revoltes` (degré 6), `violences` (répression, émeute), `reponses` (charte), les migrations (départ), le trésor (meneurs achetés).
7. **Les faits qui déplacent le régime** (§2.4), un par commit, chacun avec sa cause au journal.
8. **Les demandes de loi** dans `sim/edits.ts`.
9. **Les peuples sans ville** dans `sim/bandes.ts` : trois genres à la fin de la liste, plafond de seize à part.
10. **Le présent** : événements de la semaine, tamis (V4-222), jour d'assemblée au calendrier, deux faits qui pèsent (`contest_helped`, `contest_broken`), la page de l'État.
11. **Le banc** : lois contestées, issues, noms de régime par monde ; l'écart avec les histoires d'avant, sur dix graines.

À ne pas faire : garder un groupe, une forme, un nom de régime, un droit ou un grief ; tirer un régime ; ajouter une couche ; écrire le mot « fasciste » dans l'interface ; donner un effet à la ligne « trop de prétendants » sans l'accord de l'auteur. Les écrans (page de l'État, bloc « Régime ») passent par des esquisses.

**Critères d'acceptation**
- [ ] À graine fixe, une loi qui lèse un groupe organisé sous un pouvoir faible est contestée ; la même sous un pouvoir tenu ne l'est pas au grand jour.
- [ ] Le régime d'un État se lit sur ses axes, chaque changement nomme sa cause, et un peuple qui vote ses lois porte d'abord son grief au vote.
- [ ] Une société sans classes joue sans erreur et conteste à sa façon.
- [ ] Chaque contestation du journal nomme sa loi, et chaque loi retirée sa contestation.
- [ ] Le temps du pas annuel ne monte pas de plus de 5 % sur Anteau.
- [ ] Les histoires déjà simulées se relisent (champs optionnels de l'instantané).

**Dépend de.** V4-276. Attend le banc de partie V4-262, comme les autres codes du thème.

**Ce qui a été fait** (en lots, une PR chacun ; à compléter à la clôture).
- **Lot 1 : lire une société et un régime** (étapes 1, 2 et la partie pure de l'étape 3). `worldgen/groupes.ts` : `groupesDe`, `formeDeSociete`, et `villeDuPresent`, qui lit la page d'une ville. `worldgen/regimeAxes.ts` : les huit axes gardés et leur schéma, le régime de départ, le déplacement d'un axe et son vestige, les quatorze noms, qui a voix et ce qu'un groupe pèse, qui juge, les neuf droits. Rien ne les appelle encore : ni l'histoire ni le jeu ne changent. Mesuré sur Anteau, 2 000 ans : environ neuf groupes par ville ; quatre villes sur cinq à ordres, une sur six tenue par un temple, trente-cinq de lignages, trois marchandes ; aucune de castes ni de scribes dans ce monde-là.
- **Lot 2 : ce qu'une loi fait à chaque groupe, et le grief** (étapes 4 et 5). `worldgen/lois.ts` : les sept politiques, les dix-sept traces qui sont des lois, les huit servitudes et les commerces de l'ombre, ligne à ligne, chacune avec sa source (toutes « maison » à ce jour) ; un test refuse une ligne sans source. `worldgen/contestation.ts` : le tort, le grief, le risque, le seuil. `EFFETS_DANS_L_HISTOIRE` devient `RECETTE_DANS_L_HISTOIRE` : les histoires changent donc un peu. Sur deux graines d'Anteau, 2 000 ans, la population reste à 0,2 % près et il tombe moins d'États (168 puis 119, 194 puis 183) ; l'écart sur dix graines reste à mesurer avec l'étape 11.
- **Lot 3 : l'échelle et les issues** (étape 6), derrière le réglage du monde `politique` (`simple` par défaut, `alive`). `worldgen/contestation.ts` porte les sept degrés et les sept issues ; `history/sim/contestations.ts` les fait vivre dans le pas de la politique, sans couche nouvelle ; un événement `contest` nomme la loi, le groupe, le degré et l'issue, et la loi retirée cite sa contestation. **On conteste les édits et les traces qui sont des lois** ; la servitude et les commerces de l'ombre gardent leurs révoltes et leurs décrets d'avant. Un tort léger ne dépasse pas la supplique ; des meneurs achetés se taisent dix ans, pris, vingt. Mesuré sur Anteau, 2 000 ans : de 600 à 850 contestations selon la graine et le réglage du pas, population finale inchangée ; **environ 6 % du pas annuel, un peu au-dessus des 5 % visés**, à trancher au banc du lot 5. Corrigé au passage : un État né l'an dernier n'avait pas encore de capitale pour la monnaie, les édits et le vice, si bien que dix fois un an ne valaient pas toujours dix ans ; les histoires tirées à partir d'aujourd'hui changent donc un peu, même au réglage simple.
- **Lot 4, première partie : les régimes bougent, et l'on réclame des lois** (étapes 7 et 8). `worldgen/deplacements.ts` : onze faits du journal, un seul pas par an, le plus lourd d'abord, et vingt ans entre deux faits ordinaires (choix maison, sans quoi un trône et une assemblée se renversaient tous les dix ans) ; `history/sim/regimes.ts` les lit l'année finie. `worldgen/demandes.ts` : ce que chaque genre de groupe réclame, et ce que le pouvoir répond ; une fois par génération, le groupe de la capitale qui parle le plus fort demande, et un refus devient une contestation qui commence à la supplique. Un vestige qui donnait voix à un groupe lui est une ouverture ; ce qui blesse la légitimité dépend de ce qui la fonde ; plus il y a de mains, plus un édit tarde ; un pouvoir qui ne tient qu'à une personne ne lui survit pas sans crise. **Laissé de côté** : la conquête (un État conquis disparaît, il n'a plus de régime ; à reprendre avec les tutelles de V4-278), et l'interdit d'un vice réclamé par le clergé, qui réclame à la place l'interdit de l'alcool ou un tribunal de la foi. Anteau, 2 000 ans, deux graines : 1 000 à 1 400 contestations (à la fin, une par État tous les cinquante ans environ), 480 à 540 déplacements de régime, 600 demandes ; environ 7 % du pas annuel. Au réglage simple, rien ne change.
- **Lot 4, seconde partie : les peuples sans ville** (étape 9). Pasteurs, chasseurs et gens de mer (`sim/peuplesSansVille.ts`) naissent, au réglage « vivante » seulement, là où la terre ou la mer les nourrit et où l'on tient à sa liberté plus qu'aux rangs ; ils troquent, ne prennent rien sur les routes, se fixent parfois dans une grande ville, et la faim qui dure en fait des pillards ou des pirates. Seize au plus, à part des bandes. Anteau, 2 000 ans : treize vivent au présent. **Laissé de côté** : leur service armé auprès d'un État en guerre et le tribut, et leur rencontre sur la route (le voyage ne connaît encore que les bandes et les compagnies) ; en ville, on en parle déjà.
- **À faire** : garder les huit entiers et les vestiges dans `sim/politique.ts` (avec le premier fait qui les déplace), puis les étapes 6 à 11.
