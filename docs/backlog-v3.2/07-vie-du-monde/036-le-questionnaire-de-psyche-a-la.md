# ☑ V3.2-36 — Le questionnaire de psyché à la Ultima IV · `M` · sans modèle IA — **fait le 5 décembre (PR #119), banque validée par l'auteur**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus** pour la banque de dilemmes, **Sonnet** pour l'écran.

- Proposé au choix après la création d'un personnage joué ou d'un PNJ, et par un bouton « Passer le questionnaire » sur une fiche existante, avec aperçu avant d'écraser (décision 17).
- Une dizaine de dilemmes tirés d'une banque d'une trentaine (décision 18), chacun lié à deux pôles du tempérament ou des convictions (décision 15).
- Puis les aspirations (listes plus champ libre, décision 16), les centres d'intérêt, et une partie intimité facultative, affichée seulement si les romances sont actives.
- Le résultat se corrige à la main ; l'IA n'y répond jamais à la place de quelqu'un.

**Critères d'acceptation**
- [x] Un passage complet remplit les pôles, les convictions, trois aspirations et quelques intérêts. (`questionnaire.test.ts`)
- [x] La banque de dilemmes est relue par l'auteur avant fusion (5 décembre).
- [x] Planche du catalogue pour l'écran du questionnaire (Solo, « Questionnaire de psyché »).

**Sous-tâches Haiku** : libellés, planche du catalogue.

**Réalisé.** La banque de trente dilemmes et le calcul vivent dans `src/core/psyche/questionnaire.ts` : chaque réponse déplace deux pôles (tempérament ou convictions) d'un cran de 20, amorti comme un souvenir ; dix dilemmes tirés par le serveur à chaque passage, en couvrant le plus de pôles possible ; deux pôles prioritaires choisis d'après le résultat. Puis trois aspirations (propositions ou texte libre, une par horizon), trois passions et deux dégoûts au plus parmi les centres d'intérêt (la sexualité seulement avec les scènes intimes permises et un âge connu d'au moins 18 ans), l'intimité facultative (V3.2-40, V3.2-65), et un aperçu avant d'écraser. Écran `QuestionnairePsyche`, page `/m/[monde]/questionnaire/[fiche]` ; en solo, la création du personnage y mène avant l'ouverture (`?suite=ouverture`), et le bouton « Passer le questionnaire » du bloc Personnalité y mène pour une fiche existante. L'application (`applyQuestionnaire`) passe les pôles par le journal (un souvenir « Questionnaire de psyché », delta calculé pour atteindre la valeur malgré l'amortissement, `deltaToward`) et le reste par l'écriture du bloc ; un bloc absent est créé. L'IA n'y intervient jamais.

**Écarts.** L'archétype de routine n'est pas proposé à la fin pour un PNJ (V3.2-37 le déduit déjà du métier, et il se change sous le radar). La correction à la main se fait ensuite sur la fiche, pas dans l'aperçu.
