# ☐ V4-276 — Concevoir les lois, leurs effets et la contestation, pour toute forme de société · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre). Aujourd'hui une loi ne naît que d'une crise (édits §28, traces §15, lois de succession §23 de `specs/histoire-du-monde.md`), son effet est un chiffre unique sur tout l'État (`EFFETS_DANS_L_HISTOIRE`), et personne ne la conteste pour ce qu'elle lui fait. Une fois le ticket fait, une spec dit : comment une société est rangée (y compris sans classes), qui gagne et qui perd à chaque loi, comment la contestation naît, monte et finit, et d'où vient chaque chiffre. Aucun code : V4-277 code d'après ce document.

**Le défaut à ne pas refaire.** L'auteur trouve Democracy 4 réglé avec un biais : des effets posés comme évidents que la recherche ne confirme pas. Notre table des édits a le même défaut : presque toute intervention y coûte de la richesse et de la stabilité, sans source. Règle du ticket : **chaque effet porte sa source, ou la mention « choix maison »**, dans un tableau que l'auteur peut discuter ligne à ligne. Un effet contesté par la recherche vaut zéro par défaut.

**1. Comment une société est rangée.** Les cinq parts de `worldgen/societe.ts` (qui possède, travaille, prie, porte les armes, est à l'écart) supposent une société à ordres. La conception pose une **forme de société** par peuple ou par ville, lue sur ce qui existe (mœurs, taille, richesse, servitude, institutions), jamais tirée seule, et dit quels **groupes** y portent des intérêts. À étudier, liste à fermer :
- sans rangs : bandes et villages où l'on empêche quiconque de commander (Clastres, *La Société contre l'État*) ; le prestige se gagne en donnant ;
- à rangs sans classes : lignages, clans, classes d'âge, maisons ; on naît dans un groupe, pas dans une richesse ;
- qui change avec la saison : hiérarchie le temps d'une chasse ou d'un hiver, égalité le reste de l'an (Graeber et Wengrow, *Au commencement était…*, thèse discutée, voir Scheidel) ;
- à ordres : qui prie, qui combat, qui travaille (Duby, Dumézil ; Piketty, *Capital et idéologie*, « sociétés ternaires ») ;
- à castes : métier et rang hérités, pureté (Dumont) ;
- à esclaves ; marchande (cités de guildes et de patriciat) ; tenue par un temple ; tenue par un État de scribes ;
- et ce que D&D ajoute : espèces à longue vie, magie, dieux présents.
Les groupes d'une société ne sont donc pas toujours des classes : un clan, une classe d'âge, un culte, un corps de métier, une espèce, un quartier. Weber sert de garde-fou : la richesse, le rang et le parti sont trois échelles distinctes. La conception dit ce que deviennent les cinq parts actuelles : gardées comme un cas, ou remplacées par des groupes selon la forme. Elle se lit avec V4-269 (coutumes) et V4-272 (mœurs de départ).

**2. Une loi a des gagnants et des perdants.** Pour chaque loi du catalogue (les sept politiques d'édit, les traces qui sont des lois, la succession, la servitude, les interdits de V4-88, les statuts du vice) : ce qu'elle change pour chaque groupe (bourse, sûreté, rang, liberté), et non un seul chiffre pour l'État. Une loi peut aussi être **réclamée** : un groupe organisé pousse pour elle ; le pouvoir la donne, la refuse ou la vend. Dire ce qui reste aux crises.

**3. La contestation.** Ce que la recherche dit, à vérifier à la source avant d'écrire la spec :
- le grief vient d'une **norme violée**, pas de la faim seule : « l'économie morale » (E. P. Thompson sur les émeutes du pain ; James C. Scott) ; un prix juste rompu soulève plus qu'une disette acceptée ;
- grief = dureté vécue × illégitimité du pouvoir, et l'on agit selon le risque d'être pris (Epstein 2002, « Modeling civil violence », PNAS : un modèle à agents simple, la meilleure base de calcul) ;
- la misère ne suffit pas : il faut une **organisation** et une **ouverture** (Tilly ; McCarthy et Zald) ; nos institutions, cultes, clans et bandes sont ces organisations ;
- l'attente déçue pèse plus que la misère stable (Gurr ; la courbe en J de Davies) ;
- chacun a son seuil et suit les autres (Granovetter), et l'on cache ce qu'on pense sous un pouvoir dur jusqu'au jour où tout bascule (Kuran) : c'est le « plus d'événements cachés » de `specs/vie-du-monde.md` ;
- trop de prétendants pour trop peu de places, avec un peuple appauvri et un trésor vide, font les grandes crises (Goldstone, Turchin : thèse discutée, prévisions non éprouvées) ;
- la résistance du quotidien précède la révolte : traîner, cacher le grain, fuir (Scott, *Les Armes des faibles*) ; **partir** est une réponse (Hirschman, *Défection et prise de parole*), et nos migrations existent déjà ;
- la certitude d'être pris dissuade, pas la dureté de la peine (Nagin) ; la répression peut éteindre ou enflammer.
La conception en tire une **échelle** fermée (murmure, résistance du quotidien, supplique, refus de l'impôt, grève ou fermeture des ateliers, émeute, révolte, départ), ce qui fait monter d'un degré, et les **issues** : concession, loi retirée, meneurs achetés, répression, charte, scission. Chaque issue laisse une trace que les couches lisent déjà. La forme de société change l'échelle : sans État, on ne conteste pas une loi, on quitte le chef ou on le raille.

**4. Les jeux à regarder** (comme pour Dwarf Fortress en V4-269 : la méthode, pas le contenu).
- **Victoria 3** : des groupes d'intérêt pèsent selon leur poids ; chaque personne devient radicale ou loyale quand son niveau de vie tombe ou monte, qu'on la discrimine ou qu'on ignore ses demandes ; un mouvement se forme pour ou contre une loi, et finit en révolution (journal de développement n° 14, Paradox). Le plus proche de ce qu'on veut.
- **Democracy 4** : le graphe de causes et d'effets, lisible, à garder ; ses coefficients, non.
- **Crusader Kings 3** (déjà cité en `specs/vie-du-monde.md`) : factions de vassaux, contrôle, opinion. **Frostpunk** : une loi soulage un mal et coûte de l'espoir. **Tropico**, **Suzerain**, **Songs of Syx** : à regarder, et dire ce qu'on prend ou non.
- Et les modèles savants, plus sobres que les jeux : Epstein (grief et légitimité), Granovetter (seuils), Turchin (pression structurelle).

**5. Le poids.** Pas d'agent par habitant. Le calcul reste par ville et par groupe, sur des agrégats, dans les couches qui existent (`edits`, `reponses`, `societe`, `politique`) : le gel de V4-261 tient. Au présent, la chaîne loi, grief, degré, issue donne des faits au tamis (V4-222) et aux événements de la semaine.

**À rendre.** Une section de `specs/histoire-du-monde.md` et une de `specs/vie-du-monde.md` ; le tableau des effets avec ses sources ; un ADR si les cinq parts changent ; les lignes directrices de V4-277. Les questions qui demandent un choix de l'auteur sont posées à part, avec une recommandation.

**Critères d'acceptation**
- [ ] Chaque effet du tableau porte une source vérifiée ou « choix maison ».
- [ ] Au moins une forme de société sans classes et une sans État sont décrites de bout en bout : leurs groupes, ce qui y tient lieu de loi, comment on y conteste.
- [ ] La chaîne loi, groupe lésé, organisation, degré, issue est écrite en règles qu'un test peut vérifier.
- [ ] Ce qu'on prend à chaque jeu cité, et ce qu'on ne prend pas.
- [ ] Aucune couche nouvelle ; rien de stocké qui se recalcule (règle 16).

**Dépend de.** Rien pour concevoir. À lire avec V4-269 et V4-273.

**Sources ouvertes le 30 décembre.** [Journal n° 14 de Victoria 3](https://forum.paradoxplaza.com/forum/threads/victoria-3-dev-diary-14-political-movements.1490045/) · [Epstein 2002](https://pmc.ncbi.nlm.nih.gov/articles/PMC128592) · [*The Dawn of Everything*](https://en.wikipedia.org/wiki/The_Dawn_of_Everything). Les autres références sont citées de mémoire et se vérifient pendant le ticket.

**Ce qui a été fait** (à remplir à la clôture).
