# ☑ V3.2-201 — Arriver dans une ville rattrape ce qu'elle a vécu depuis la dernière simulation · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Demande de l'auteur (7 décembre) : loin du personnage, le monde n'avance qu'à l'année (V3.2-196). Quand le personnage arrive dans une ville, la simulation doit rattraper le temps écoulé depuis la dernière simulation de cette ville jusqu'au jour de l'arrivée, et montrer ce qui a changé. Un brouillard de guerre de la simulation : détaillé près du personnage, grossier ailleurs.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) §8 · ADR 0137.

**À faire.**
- Un pas saisonnier des couches locales (climat de la région, récoltes, catastrophes, population et migrations) pour une ville seule, graine par ville, couche et saison.
- À l'arrivée (`setScene`, à côté du rattrapage hebdomadaire de V3.2-35), rattraper de la date de dernière simulation de la ville jusqu'au jour présent ; garder cette date par ville dans `generated_world`.
- Les faits du monde (guerres, frontières, règnes) restent annuels : le rattrapage les lit sans les décider.
- Le pas annuel suivant part de ce que le rattrapage a écrit pour cette ville, sans le retirer.
- Ce qui a changé depuis la dernière visite passe au récit de l'arrivée, dans la limite des sens du personnage (règles 5 et 11).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, surtout §12.7 (la fraction d'année), et §8. Ce ticket ne crée pas de règles : il rejoue, pour une ville et par saison, les fonctions par ville que les couches locales exposent déjà.

- **Une fonction** : `rattraper(instantané, monde, ville, date)` rend le nouvel instantané (seule la ville, sa région et les flux avec ses voisines ont changé) et la liste de ce qui a changé. Pure, dans le noyau.
- **Les saisons** : quatre par an, d'après le calendrier de la partie ; `faitJusqua` (année, saison) par ville, dans l'instantané. On rattrape les saisons entières écoulées depuis `faitJusqua` jusqu'à la date d'arrivée ; la saison en cours n'est pas faite.
- **Le climat de l'année** : s'il n'est pas encore tiré pour l'année en cours, le rattrapage fait passer la couche climat de cette année (§12.7) ; le pas annuel la trouvera faite.
- **Les tirages** : `tirage(graine de la couche et de l'année, ville, saison)` (§12.4) : même ville, même date, même résultat ; revenir le lendemain ne tire rien de neuf.
- **Les voisines** : le rattrapage **lit** l'état des villes reliées tel que le dernier pas annuel l'a laissé (malade, en famine, en guerre). Une ville voisine malade à la fin de l'année passée peut contaminer la ville à une saison de l'année en cours. Les migrants qui partent de la ville sont **notés** (`fluxEnAttente` vers chaque voisine) et versés aux voisines au pas annuel suivant : le rattrapage ne modifie jamais une autre ville, sinon il faudrait la rattraper aussi.
- **Les faits du monde** (guerre, maître, règne) : lus, jamais décidés. Si la ville est prise pendant l'année en cours, c'est le pas annuel qui le dira, à la fin de l'année.
- **Pas de contradiction** : le pas annuel de l'année `Y`, pour une ville déjà rattrapée de `k` saisons, ne fait que le reste (`dt = (4 − k) / 4`), saute la récolte si l'automne est passé, et ne retire aucun fléau que le rattrapage a écrit. Les événements écrits par le rattrapage portent leur saison et gardent leur identifiant stable ; le pas annuel ne les réécrit pas.
- **L'arrivée** : dans `setScene`, à côté du rattrapage hebdomadaire (V3.2-35), dans la même transaction. Coût : une lecture et une écriture de l'instantané, déjà chargé pour le tour ; le dire dans `docs/QUOTAS.md`. Si le personnage reste dans une ville, elle est rattrapée à chaque changement de saison.
- **Ce que le récit reçoit** : la liste des changements **visibles** depuis la dernière visite, structurée (population en hausse ou en baisse de plus de 15 %, famine, épidémie, incendie, crue, réfugiés, murailles abattues), filtrée par ce que le personnage peut voir ou entendre (règles 5 et 11) ; ce que seul le MJ sait (la cause lointaine) va dans la partie réservée du contexte (ADR 0117). Première visite : rien à comparer, on ne dit que l'état présent.

*Tests.* Ceux du ticket, plus : rattraper saison par saison jusqu'à la fin de l'année, puis passer l'année, laisse à la ville la même population (à 1 % près) et les mêmes fléaux que passer l'année sans rattrapage sur une ville isolée ; le rattrapage ne modifie aucune autre ville ; la somme des flux en attente est versée une seule fois.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Même ville, même date d'arrivée : même rattrapage, et revenir le lendemain ne retire rien (test).
- [x] Une épidémie partie d'une ville voisine peut avoir atteint la ville à l'arrivée, à la bonne saison (test).
- [x] L'année suivante du monde ne contredit pas ce que le rattrapage a écrit pour la ville (test).
- [x] Le récit de l'arrivée reçoit les changements visibles depuis la dernière visite (test du contexte du tour).

**Dépend de.** V3.2-196 (et les couches 187 à 189).

**Ce qui a été fait** (à remplir à la clôture).

*Première partie (le cœur, 7 décembre).* `rattraper({ instantane, world, siteId, jusqua: { annee, saison }, graineDePartie })` dans `history/rattrapage.ts` rend le nouvel instantané, la liste des changements (population avant et après, fléaux avec leur saison, famine commencée ou qui dure, maladie) et les événements. `faitJusqua` par ville (en saisons absolues) et les fléaux rattrapés (`frappes`) vivent dans `state.rattrapage`, gardé par l'instantané. Chaque couche locale expose sa saison : `catastrophesDeLaSaison`, `recolteDeLaSaison` (la récolte tombe à l'automne, la famine se décide là), `vivreUneSaison` ; le pas annuel saute ce qui est fait (`saisonsFaites`) et ne fait que le reste (`dt = (4 − k) / 4`). Les tirages régionaux (éruptions, séismes, sauterelles) sont rejoués dans le même ordre (`tiragesDeRegion`) ; les fléaux rattrapés rejoignent l'événement régional de l'année sans rejouer leurs morts. Six tests : déterminisme, saison en cours non faite, aucune autre ville touchée, épidémie d'une voisine à la bonne saison, même population (1 %) et mêmes fléaux qu'une année sans rattrapage sur une ville isolée, tempête rattrapée gardée dans l'événement annuel.
Écarts aux lignes directrices : les séismes, les éruptions et les migrations restent annuels (ils touchent plusieurs villes) ; pas de `fluxEnAttente`, puisque la ville rattrapée n'envoie pas de migrants avant le pas annuel ; l'arrondi de l'instantané garde désormais l'entier au-dessus de 100 (trois chiffres utiles effaçaient la croissance d'une saison). Le coût en requêtes (aucune dans cette partie, tout est dans le noyau) se mesure avec l'arrivée, en deuxième partie.

*Deuxième partie (l'arrivée, 7 décembre).* `rattraperLaVilleDeLaScene` (`server/services/rattrapageDeLaVille.ts`) tourne dans `setScene` à l'arrivée, après les intrigues, et dans `turnLoop` à chaque jour qui passe (rien si la saison n'a pas changé). La saison vient du calendrier (`saisonDeLaSimulation`, `scene.ts`) : la saison de la météo, l'hiver du début de l'année comptant pour le printemps qui vient ; sans date au jour près, le quart de l'année. L'instantané se récrit avec la version lue du monde généré (refus : rien ne change ni ne se raconte) ; les événements du rattrapage entrent dans la frise, publics. La dernière visite de chaque ville (quarante au plus) vit dans la scène (`visitesDesVilles`) ; `laVisite` (`history/visite.ts`) compare et rend les changements visibles (population ±15 %, crue, incendie, tempête, sauterelles, séisme, éruption, famine, épidémie, murailles abattues, autre bannière), devenus nouvelles de la scène (faits établis du tour suivant), et le secret du MJ (chiffres, ville d'origine de l'épidémie, début et manque de la famine) dans `retourEnVille`, que le contexte du tour ajoute aux secrets tant qu'on reste dans la ville (ADR 0117). Tests : `visite.test.ts` (5) et `rattrapageDeLaVille.test.ts` (5, dont le contexte du tour). Coût : `docs/QUOTAS.md`.
Écarts : l'instantané garde les fléaux des trois dernières années (il les vidait), pour que la visite suivante les compare ; les réfugiés ne se disent pas à part (le pas annuel les verse à la population, dont la hausse se voit) ; le bloc « Ville » de la page n'est pas récrit par le rattrapage, seulement au pas annuel.
