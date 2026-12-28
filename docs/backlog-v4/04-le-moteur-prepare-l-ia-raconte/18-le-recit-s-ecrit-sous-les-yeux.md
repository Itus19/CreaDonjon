# ☑ V4-18 — Le récit en texte simple s'écrit sous les yeux · `M` · **avec modèle IA** · Modèle conseillé : Opus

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
- [x] Avec un faux fournisseur lent, le premier morceau s'affiche avant la fin de l'appel (test).
- [x] Un flux qui se tait 30 s s'arrête avec la raison à l'écran ; un flux lent mais continu va au bout (tests).
- [x] `ai_usage_log` reçoit une ligne par appel, y compris coupé (test).
- [x] « Réduire les animations » affiche le texte par paragraphes entiers.

**Dépend de.** V4-17.

**Ce qui a été fait** (27 décembre 2026).
- **L'affichage** : présentation retenue par Claude, l'auteur ayant demandé que les tickets s'enchaînent sans l'attendre. Le texte s'écrit sous le liseré de la narration, à la place qu'il aura dans le fil, et les trois points restent dessous tant qu'il n'est pas fini (`components/solo/RecitEnCours.tsx`). « Réduire les animations » : par paragraphes finis.
- **Le flux** : `AiProvider.completeEnFlux`, porté par l'adaptateur (`stream: true`). `runAiCompletion` le prend quand on lui donne de quoi recevoir les morceaux, et journalise une ligne par appel, coupé ou non.
- **Les délais** : en local, 30 s de silence une fois l'écriture commencée, et 180 s pour le premier mot. Le ticket ne disait que 30 s ; or un petit modèle lit d'abord le contexte sans rien rendre (1 500 jetons à 20 par seconde font 75 s). Les deux valeurs sont à caler avec V4-16. À distance, le délai total de 45 s reste.
- **La réponse** : des lignes « morceau » entre celle du tour et celle du récit (`lib/solo/tourEnDeuxTemps.ts`), aussi pour `.../raconter`, donc pour un jet lancé depuis la pastille. Au plus dix envois par seconde. Une réflexion ou un titre n'est jamais envoyé. Un onglet fermé n'arrête pas le récit : il s'enregistre.
- **La coupure** : ce qui est arrivé est gardé (`payload.coupe`), le fil le dit, et « Raconter ce tour » le redemande ; le nouveau récit prend sa place. Le même bouton paraît sous un dernier tour resté muet après un échec.
- **Un seul essai en local** pour l'ancien récit aussi (cran grand). Un figurant que ce récit demande n'est alors pas tiré.
- **Ne change pas** : l'ancien récit structuré arrive d'un bloc, sous 45 s, jusqu'à sa disparition (V4-24) ; la reprise après une fenêtre de réaction raconte encore en un temps, sans délai total.
- **Vérifié** : tests, et un navigateur devant un faux modèle lent, à travers le serveur de l'app (28 étapes d'affichage en mouvement normal, une seule en mouvement réduit). Pas encore avec un vrai modèle : la vérification sur la Surface est à la fin du backlog V4.
