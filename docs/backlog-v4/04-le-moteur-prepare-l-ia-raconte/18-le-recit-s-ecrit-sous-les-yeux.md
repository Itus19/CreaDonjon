# ☐ V4-18 — Le récit en texte simple s'écrit sous les yeux · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le récit arrive d'un bloc, sous un délai total de 45 s (`DELAI_PAR_DEFAUT_MS`, `src/server/ai/adapters/openAiCompatible.ts`). Un petit modèle écrit 5 à 10 jetons par seconde : 200 mots dépassent ce délai alors que tout va bien. Une fois le ticket fait, les premiers mots s'affichent dès qu'ils existent, et un récit lent n'est plus une panne (ADR 0148, point 7 ; précise l'ADR 0146).

**À faire.**
- **Esquisses d'abord** pour l'affichage du texte qui arrive (à la place des trois points), choix de l'auteur.
- `AiProvider` (`src/server/ai/provider.ts`) gagne une complétion diffusée morceau par morceau ; l'adaptateur compatible OpenAI la porte (`stream: true`). `runAiCompletion` journalise toujours `ai_usage_log`, échec et abandon compris (règle 13).
- Délai **de silence** (rien reçu depuis 30 s, valeur à caler d'après V4-16) au lieu du délai total, pour un fournisseur local. Un fournisseur distant garde le sien.
- En local : un seul essai. Le second essai pour ressemblance (V3-B4) et celui des figurants (V3.2-266) ne partent pas ; « Raconter autrement » reste à la main.
- L'événement `narration` s'écrit une fois, à la fin, avec le texte entier. Une coupure garde ce qui est arrivé et le dit ; « Raconter ce tour » rejoue.
- La seconde réponse de la route du tour (ADR 0146) devient un flux : vérifier que le portail (Vercel) se comporte comme avant (grille §9 de `specs/app-sur-le-poste.md`).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Avec un faux fournisseur lent, le premier morceau s'affiche avant la fin de l'appel (test).
- [ ] Un flux qui se tait 30 s s'arrête avec la raison à l'écran ; un flux lent mais continu va au bout (tests).
- [ ] `ai_usage_log` reçoit une ligne par appel, y compris coupé (test).
- [ ] « Réduire les animations » affiche le texte par paragraphes entiers.

**Dépend de.** V4-17.

**Ce qui a été fait** (à remplir à la clôture).
