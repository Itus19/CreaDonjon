# ☑ V3.2-200 — Les figures de l'histoire : généraux, chefs de révolte, fondateurs, héros · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option c, choisie par l'auteur le 7 décembre : au-delà des souverains (V3.2-146), l'histoire fait naître des figures quand un événement en appelle une, et elles ont leur page. Une bataille décisive a son général, une révolte son chef, une ville son fondateur.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) §5.7 et §7.3 · ADR 0137.

**À faire.**
- `sim/figures.ts` : une figure naît d'un événement (bataille décisive, révolte, fondation d'une ville ou d'un État, catastrophe, migration), avec un nom tiré de son peuple, une maison quand elle en a une, ses dates, ses événements. Jamais de vie simulée au jour le jour.
- Le tamis garde les figures les plus marquantes ; la frise les nomme.
- Leur page naît à la découverte (bloc `character` avec naissance et mort, `relations` vers maison, État, batailles), réservée au MJ (règle 5).
- Une figure vivante au présent devient un PNJ de sa ville (fiche allégée, ADR 0118).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §5.7.

- **Après coup, pas dans le pas.** Les figures se tirent par une fonction pure du journal (`figuresOf(journal, monde)`, à côté de `lineages.ts`, pas dans `sim/`), avec une graine par événement (`history:figures`, identifiant de l'événement). Elles ne changent donc aucun tirage des couches, et on peut régler leur nombre sans toucher à l'histoire. Elles n'influencent pas les événements : le sort d'une bataille reste celui du moteur.
- **Qui naît de quoi.**

| Événement | Figure | Peuple |
|---|---|---|
| guerre finie par une victoire nette, ou ville prise | le général du vainqueur ; celui du vaincu si la défaite a coûté la capitale | peuple de la capitale de son État |
| sécession ou révolte | son chef (qui fonde la maison du nouvel État, en accord avec `lineages.ts`) | peuple premier du groupe |
| fondation d'un État ou d'une cité | son fondateur | peuple de la ville mère |
| épidémie, famine ou séisme de force 8 et plus | un héros, une sainte, un médecin | peuple premier de la ville la plus touchée |
| exode de plus de 5 000 personnes | celui ou celle qui le mène | peuple des partants |

- **Une vie en quatre dates**, pas plus : naissance (25 à 50 ans avant l'événement), l'événement, parfois un second événement du même État dans les vingt ans (la même figure le reprend, c'est ce qui fait une carrière), mort (55 à 80 ans, ou à l'événement si c'est une défaite ou un fléau, une fois sur trois).
- **Le nom** vient de la base de noms de son peuple (même tirage que les villes hors carte, V3.2-189), le nom de maison de `lineages.ts` quand la figure appartient à une maison régnante. Les noms respectent l'écriture inclusive du projet : aucun rôle n'est réservé à un genre, et le genre (y compris neutre) se tire à part.
- **Le tamis** : une figure vaut l'importance de son plus grand événement, plus 1 par événement de plus. On garde au plus une figure pour dix entrées de frise ; l'entrée de frise la nomme.
- **Vivante au présent** : elle habite la capitale de son État (ou la ville de son événement) et devient un PNJ de cette ville, fiche allégée (ADR 0118), tirée une fois à la naissance de sa page ; son âge au présent est cohérent avec ses dates.
- **Sa page** naît à la découverte, réservée au MJ (V3.2-194) ; ce qu'un PNJ en dit au personnage passe par le savoir de la ville.

*Tests.* Ceux du ticket, plus : même journal, mêmes figures ; ajouter une couche à la simulation ne change pas les figures des événements inchangés ; aucune figure ne meurt avant son dernier événement ni ne naît après le premier.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une bataille décisive a un général nommé dans le journal, du peuple de son État (test) : `figures.test.ts`.
- [x] Une figure vivante au présent est rattachée à une ville existante (test) : `figures.test.ts`.
- [x] La page d'une figure est réservée au MJ et absente de la vue publique (test de visibilité) : `figuresWikiRls.integration.test.ts` (blocs, liens, page non publique ; comme une ville masquée, son nom reste lisible des membres du monde, sans rien d'autre).

**Dépend de.** V3.2-191, V3.2-194.

**Ce qui a été fait.**
- *Première partie (noyau, 7 décembre)* : `src/core/worldgen/history/figures.ts` (`toutesLesFigures`, `figuresOf`, `mondeDesFigures`, `figureEnResume`), graine `history:figures` par événement ; `Chronicle.figures` ; les entrées de frise nomment leurs figures (`phraseDeFigure`, tournures épicènes) ; tuples `zResumeFigure` dans le résumé (`figures`, relus par `figureDuResume`). Anteau : 130 figures, 26 vivantes à 300 ans, 11 à 1 000 ans, 7 à 2 000 ans ; ≈ 14 ko dans le résumé.
- Écarts aux lignes directrices : les figures se tirent de **tout le journal**, pas des seuls événements gardés (le tamis écarte presque tous les événements récents, et sans eux il ne restait que 2 figures vivantes à 2 000 ans) ; la frise ne nomme que celles dont l'événement est gardé. Le tamis réserve un cinquième des places aux figures vivantes, et aucun rôle ne prend plus de 40 % des places. Le séisme n'a pas de « force » dans le journal : un fléau (épidémie, famine, séisme) a son héros dès l'importance 6. Une carrière reprend un second événement une fois sur trois. Le nom se tire des noms de lieux de son peuple (deux à quatre lettres du début de l'un, de la fin d'un autre), le nom de famille de même, sauf maison. Une figure vivante dont l'État a disparu habite la ville de la carte la plus proche de la sienne ; sans ville de la carte, elle meurt la veille du présent.
- *Deuxième partie (pages et PNJ, 7 décembre)* : `pagesDesFigures.ts` (`figuresANaitre`, `infoboxDeFigure`, `histoireDeFigure`, `ARCHETYPE_DE_FIGURE`) ; `creerLesPagesDesVilles` fait naître, avec les villes et les ruines, les figures de ces villes et de celle où l'on arrive (`figureSiteIds`, six au plus) : page de personnage masquée, infobox et « Histoire » réservées au MJ, lien `serves` (général) ou `leads` vers son État, `located_in` vers sa ville si elle vit ; une figure vivante reçoit sa fiche allégée et son équipement (archétypes `figure_*` : vétéran, capitaine, noble, prêtre, éclaireur). `generated_world.figurePages` retient les pages nées.
- Écarts : la page porte une **infobox** (naissance, mort, rôle, genre, peuple, maison, État) plutôt qu'un bloc `character` : ce bloc est une fiche de personnage jouable (classes, caractéristiques), et un PNJ qui en porte un ne reçoit jamais de fiche allégée (`ensureNpcSheetsForPresents`). Les maisons et les batailles n'ont pas de page : pas de lien vers elles, la maison est dans l'infobox, les batailles dans l'« Histoire ».
