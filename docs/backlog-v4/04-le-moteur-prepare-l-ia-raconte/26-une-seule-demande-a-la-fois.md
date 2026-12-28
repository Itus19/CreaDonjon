# ☑ V4-26 — Une seule demande à la fois vers le modèle local, le récit d'abord · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un modèle local ne sert qu'une demande à la fois. Or l'habillage d'une intrigue (`dress_intrigue`), le portrait d'un PNJ (`generate_npc`), l'encodage du RAG (`embed`) et l'épilogue peuvent partir pendant qu'on attend le récit, et le retarder ou le faire échouer. Une fois le ticket fait, le récit passe toujours devant, et chaque autre appel a un repli sans modèle.

**À faire.**
- Dans `src/server/ai/` : une file par fournisseur local, le récit en tête ; les autres appels attendent, et s'abandonnent s'ils attendent trop. Un fournisseur distant n'a pas de file.
- Un repli sans modèle pour chacun, dans `src/core`, tests d'abord : l'intrigue prend son nom et ses libellés dans des tables ; l'apparence d'un PNJ s'assemble par gabarit depuis ses traits tirés ; l'épilogue a déjà son écran de fin chiffré (ADR 0124).
- En rôle « conteuse », l'habillage et le portrait prennent le repli d'office : le modèle ne sert qu'à raconter.
- `ai_usage_log` reste écrit à chaque appel, abandon compris (règle 13).

**Sous-tâches Haiku** : recenser les appels à `runAiCompletion` et `runAiEmbedding` déclenchés pendant un tour.

**Critères d'acceptation**
- [x] Deux appels lancés ensemble vers un fournisseur local partent l'un après l'autre, le récit d'abord (test).
- [x] Sans fournisseur, une intrigue naît quand même avec un nom, et un PNJ avec une apparence (tests).
- [x] Le portail se comporte comme avant.

**Dépend de.** V4-17.

**Ce qui a été fait** (27 décembre 2026).
- **La file** (`src/server/ai/fileLocale.ts`, `specs/cible-locale-et-ia.md` §4.4) : une par serveur local, reconnue à son adresse, donc partagée par le récit et l'embedding. Trois rangs : le tour attend, une personne attend, personne n'attend. Les deux derniers s'abandonnent après 90 s et 20 s. Une complétion de fond en cours s'arrête quand un récit arrive ; un lot d'indexation déjà parti va au bout.
- **L'intrigue** (`src/core/intrigues/dressingDeSecours.ts`) : trois noms par gabarit, tirés à la graine de l'intrigue. Ils ne désignent personne, car ils titrent une fiche. La phrase et les indices sont ceux du gabarit.
- **Le PNJ** (`src/core/ai/portraitDeSecours.ts`) : stature, carrure, teint, cheveux, yeux et un signe, tirés à graine fixe, plus ce qu'il porte à la vue de tous. Un trait que sa page dit déjà n'est pas tiré. Un PNJ par tour, après la réponse. V4-31 reprendra ce tirage, par peuple et par lieu, et rangera les traits en données.
- **L'épilogue** : rien à ajouter, l'écran de fin chiffré existe.
- **Quand le repli sert** : sans fournisseur, au cran « sans récit », et dès que l'IA ne fait que conter, à tous les crans (`resolveProviderAnnexe`). L'ancien récit garde l'habillage et le portrait par le modèle ; s'ils échouent, ils sont retentés plus tard, comme avant.
- **Règle 13** : un appel abandonné ou interrompu laisse sa ligne, à zéro jeton.
- **Vérifié** : par des tests, avec un faux modèle. Pas avec un vrai modèle local : c'est à la fin du backlog V4, avec les autres essais sur la Surface.
