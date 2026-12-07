# ☑ V3.2-206 — Des personnages tirés au sort, un par classe, à côté de « Nouveau personnage » · `M` · sans modèle IA · Modèle conseillé : Opus (le tirage), Sonnet (l'écran)

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Avant l'assistant de création, l'écran « Choisis ton personnage » ne propose que « Nouveau personnage ». L'auteur veut aussi des personnages prêts à jouer, tirés au sort, un pour chaque classe (retour du 7 décembre 2026). Une fois le ticket fait, on peut lancer une partie solo en un clic avec un personnage de niveau 1 complet et cohérent.

**À faire.**
- Esquisses d'abord : https://claude.ai/artifact/APKKH8P9L3CHAR4hZbRCSd, variantes A (dans le carrousel), B (Nouveau + une table de douze), C (une liste et une fiche). Coder la variante choisie.
- Noyau pur (`src/core/`, tests d'abord) : tirer un personnage de niveau 1 pour une classe donnée, à partir de la graine de la partie, du numéro de classe et d'un compteur de « retirer ». Espèce, historique, tableau standard réparti selon les caractéristiques clés de la classe, bonus d'historique (+2/+1 de 2024), équipement de départ, nom tiré des cultures du monde, courte description par gabarits. Les chiffres viennent des règles (règle 8 : aucun modèle d'IA dans le tirage).
- Le tirage lit les entrées du ruleset de la partie (`worlds.default_ruleset_id`, V3.2-202) : une carte par classe présente, seulement des espèces et historiques présents.
- Rien n'est écrit en base avant le choix. Choisir crée l'entité et sa fiche par le même chemin que l'assistant ; « Retoucher dans l'assistant » l'ouvre prérempli (selon la variante).
- Toute entrée d'action serveur validée par Zod (règle 4).

**Sous-tâches Haiku** : planche du catalogue de l'écran de choix, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Même graine, même classe, même compteur : même personnage ; un autre compteur en donne un autre (`src/core/rules/personnageTire.test.ts`).
- [x] Les caractéristiques suivent le tableau standard et les bonus d'historique ; PV et CA ne sont pas stockés (règle 16) : seuls `abilities.base` et `choices["background.ability_bonus"]` s'écrivent, comme l'assistant (même test).
- [x] Une classe absente du ruleset n'a pas de carte ; un catalogue sans espèce ni historique donne quand même un personnage (même test).
- [ ] Choisir un personnage tiré mène à la partie avec une fiche complète : à vérifier à l'écran dans Anteau (non testé contre la base, pour ne pas y créer de fiche).

**Dépend de.** V3.2-202 (le ruleset par défaut du monde).

**Ce qui a été fait.** 7 décembre 2026, branche `claude/project-thread-1qv7q2`. L'auteur a choisi l'esquisse A (dans le carrousel).
- `src/core/rules/personnageTire.ts` : tirage à graine (`deriveSeed(graine, "personnage-tire", classe, compteur)`) de l'espèce, d'un historique qui sert la caractéristique principale, du genre, du prénom et du nom (générateurs de `worldgen/history/lineages`), du tableau standard dans l'ordre `suggested_abilities`, du bonus +2/+1, d'une description par gabarits ; bloc `character`, équipement de départ (première option de chaque choix, un membre de catégorie tiré), `equiperDepart` (armure, arme, bouclier portés).
- `src/core/rules/remplirChoix.ts` : choix restants (compétences de classe en évitant celles déjà maîtrisées, langues, maîtrises d'armes), choix des fiches en plusieurs passes (don d'origine, Initié à la magie et ses sorts ; une réponse imposée n'est pas touchée), sorts de classe dans le budget.
- `src/core/rules/budgetSorts.ts` : le budget de sorts sorti de `SpellSelectionStep.tsx`, partagé avec l'assistant.
- `src/server/services/personnagesTires.ts` : catalogue lu en deux requêtes groupées par affichage, rien d'écrit ; à « Jouer », le tirage refait côté serveur, puis `createCharacterFromWizard` (réclamation, description). `readSpellMeta` sorti de `resolveCharacterChoices`.
- `app/m/[worldSlug]/joueur/personnagesTiresActions.ts` : « Retirer au sort » et « Jouer », entrées validées par Zod, partie solo sans personnage seulement ; « Jouer » mène au questionnaire puis à l'ouverture.
- Écran : `ChooseCharacterScreen.tsx` (cartes tirées après « Nouveau », deux voisines de chaque côté, « Retirer au sort »), `ContenuCartePersonnageTire.tsx`, `lib/ui/carrousel.ts` (`rolePosition` prend une portée). Catalogue : section `depart-solo`.
- Coût (docs/QUOTAS.md) : l'écran ajoute deux lectures groupées ; « Retirer » les refait ; « Jouer » lit en plus le ruleset résolu, l'équipement et les fiches de sorts, une fois.
