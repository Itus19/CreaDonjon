# ☑ V3.2-274 — Un geste ne recalcule la fiche qu'une fois · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 : dans un tour libre, le contexte du personnage (ruleset assemblé, fiche dérivée, `resolveCharacterActionContext`) est calculé deux fois, par `executeIntent` (47 requêtes) puis par `applyResolvedTurn` (29) : 76 des 131 requêtes, près de 5 s depuis le cloud. Un repos long le refait une troisième fois (49 requêtes), la pose d'un jet coûte 77 requêtes. Une fois le ticket fait, chaque requête de jeu le calcule une seule fois.

**À faire.**
- Calculer le contexte une fois et le passer (`executeIntent` → `applyResolvedTurn` → `takeLongRest`/`takeShortRest`, `proposeIntentRequest`), ou le mémoriser pour la durée d'une requête ; le relire seulement quand une étape a changé ce qu'il dérive (PV, états), règle 16 (rien de dérivé n'est stocké).
- `turnIntent.ts` l'appelle à cinq endroits : les recenser tous.

**Critères d'acceptation**
- [x] Un tour libre ne calcule le contexte qu'une fois (test qui compte les appels).
- [x] Un repos pris dans le récit ne le recalcule pas en plus (test).
- [x] Mesure rejouée : requêtes d'un tour libre, d'un jet et d'un sommeil, avant/après, dans `historique/cablage-mesures.md`.

**Dépend de.** Rien.

**Ce qui a été fait.**
- `playTurn` calcule la fiche une fois et la passe à `executeIntent` (barre d'intention et sort compris), puis à `applyResolvedTurn`, qui la passe aux repos du récit (`takeLongRest`, `takeShortRest`, paramètre `ctx` facultatif ; les boutons de la fiche n'en passent pas et lisent la fiche comme avant).
- La fiche ne se reprend pas après un échange, un sort ou une attaque d'arme (`ficheEncoreJuste`) : ils écrivent dans ce qu'elle dérive. Entre l'application et le repos, le tour n'écrit que l'état de jeu, la scène et le sac (repas, vols), que le repos ne lit pas dans la fiche.
- `proposeIntentRequest` la calcule une fois pour la barre et la demande ; `finishResolution` la rend avec le tour encaissé (`ResolveIntentOutcome.ctx`, jamais envoyé au client) et `resolveIntentRequestFromRoll` lui passe celle du dé de dégâts.
- Tests : `turnLoop.contexteUnique.test.ts` compte les appels (tour libre, sommeil, repos court, échange, encaissement).
- Recensement de `turnIntent.ts` : barre (`buildIntentBarData`), sort (`executeIntent`), pose (`proposeIntentRequest`), dé de dégâts au clic, résolution (`finishResolution`).
- Mesure rejouée le soir même (`historique/cablage-mesures.md` §8) : tour libre 131 → 103 requêtes, pose d'un jet 86 → 51, encaissement 124 → 98, sommeil 180 → 117.
