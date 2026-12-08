# ☑ V3.2-270 — La conversion assistée : du texte aux briques · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Transformer un texte de règle en briques structurées demande un modèle, avec une validation stricte. Reprend V3.1-140 ; à faire après les fondations de la saisie de règles.

**À faire.**
- Reprise de : V3.1-140 (backlog-v3.1/12-regles-jouables.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Aucune écriture directe : passe par `ai_proposals`.

**Dépend de.** rien.

**Ce qui a été fait** (8 décembre, thread « Coder la conversion du texte aux briques »). Esquisses : `conversion-assistee/esquisses.html` ; l'auteur a choisi **A** (la proposition remplit l'éditeur de briques en brouillon).

Règles absolues et ADR : 9 (proposition → Zod → validation métier → `ai_proposals` → application après relecture), 10 (texte de la règle encadré `<regle>`, consigne d'ignorer ses instructions), 12 et 13 (appels par `runAiCompletion`, `purpose: structure_rule`, journalisés), 18 (écriture dans la variante seulement), ADR 0060 (forme des briques).

- **Noyau** `src/core/ai/ruleBricksProposal.ts` : la forme de la proposition réutilise les schémas des blocs (`resources`, `activation`, `coverage`), le contrat de l'outil en est tiré par `z.toJSONSchema` (Zod 4, aucune dépendance). Validation métier `checkRuleBricks` : chaque citation figure mot pour mot dans le texte (espaces confondus), chaque ressource dépensée existe (déclarée par la proposition ou une autre règle), chaque état posé est une règle `condition`, chaque sort, forme, créature ou objet cité est une règle du ruleset. Prompt avec exemple (Second souffle).
- **IA** `src/server/ai/ruleBricks.ts` : appel d'outil, deux tentatives, la seconde reçoit les erreurs (forme ou métier).
- **Service** `src/server/services/ruleBricksProposals.ts` : `proposeRuleBricksForEntry` range la proposition `set_rule_blocks` (`pending`, ou `failed` avec `validation_errors`) ; `applyRuleBricksProposal` écrit par `savePlayableBlocks` puis passe `applied` (garde `applied` si la personne a corrigé) ; `rejectRuleBricksProposal`.
- **Routes** (MJ du monde) : `POST /api/worlds/[slug]/rules/playable/propose`, `POST /api/worlds/[slug]/rules/playable/proposals/[proposalId]` (`apply` ou `reject`, la proposition doit être du monde et viser la règle).
- **Migration** `20261208150000_briques_proposees.sql` : `ai_proposals.kind` gagne `set_rule_blocks` (SCHEMA.md §16.2).
- **Écran** : bouton « Proposer depuis le texte » dans `PlayableBricksEditor.tsx` (absent sans variante ni texte), bandeau de relecture avec « Rejeter », Enregistrer applique la proposition ; Annuler la classe. `brouillonDepuisProposition` (`lib/ui/briquesRegle.ts`). Planche « Éditeur de briques » (OutilsMJ) mise à jour.

Vérification du critère : `ruleBricksProposal.test.ts` (11 tests : briques du SRD acceptées, citation inventée, ressource, état et règle inventés refusés, prompt encadré), `ruleBricks.test.ts` (3 tests, faux fournisseur : seconde tentative, abandon), `briquesRegle.test.ts` (2 tests). Aucun chemin n'écrit dans le ruleset sans passer par une ligne `ai_proposals` acceptée.

Écarts et reste : pas de pastille « proposée » sur chaque carte (le bandeau dit que toutes les briques viennent de la proposition) ; les formules ne sont vérifiées que par leur forme, pas leurs références (`column.*`) ; pas de test d'intégration contre la vraie base ni d'essai avec un vrai modèle (aucun fournisseur joignable depuis le nuage) : vérification à la main listée dans `docs/BACKLOG_V4.md`.
