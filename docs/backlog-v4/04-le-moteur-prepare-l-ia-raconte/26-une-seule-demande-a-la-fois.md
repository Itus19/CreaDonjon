# ☐ V4-26 — Une seule demande à la fois vers le modèle local, le récit d'abord · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un modèle local ne sert qu'une demande à la fois. Or l'habillage d'une intrigue (`dress_intrigue`), le portrait d'un PNJ (`generate_npc`), l'encodage du RAG (`embed`) et l'épilogue peuvent partir pendant qu'on attend le récit, et le retarder ou le faire échouer. Une fois le ticket fait, le récit passe toujours devant, et chaque autre appel a un repli sans modèle.

**À faire.**
- Dans `src/server/ai/` : une file par fournisseur local, le récit en tête ; les autres appels attendent, et s'abandonnent s'ils attendent trop. Un fournisseur distant n'a pas de file.
- Un repli sans modèle pour chacun, dans `src/core`, tests d'abord : l'intrigue prend son nom et ses libellés dans des tables ; l'apparence d'un PNJ s'assemble par gabarit depuis ses traits tirés ; l'épilogue a déjà son écran de fin chiffré (ADR 0124).
- En rôle « conteuse », l'habillage et le portrait prennent le repli d'office : le modèle ne sert qu'à raconter.
- `ai_usage_log` reste écrit à chaque appel, abandon compris (règle 13).

**Sous-tâches Haiku** : recenser les appels à `runAiCompletion` et `runAiEmbedding` déclenchés pendant un tour.

**Critères d'acceptation**
- [ ] Deux appels lancés ensemble vers un fournisseur local partent l'un après l'autre, le récit d'abord (test).
- [ ] Sans fournisseur, une intrigue naît quand même avec un nom, et un PNJ avec une apparence (tests).
- [ ] Le portail se comporte comme avant.

**Dépend de.** V4-17.

**Ce qui a été fait** (à remplir à la clôture).
