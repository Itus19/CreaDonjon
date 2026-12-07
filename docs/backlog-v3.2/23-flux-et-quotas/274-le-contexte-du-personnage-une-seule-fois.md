# ☐ V3.2-274 — Un geste ne recalcule la fiche qu'une fois · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 : dans un tour libre, le contexte du personnage (ruleset assemblé, fiche dérivée, `resolveCharacterActionContext`) est calculé deux fois, par `executeIntent` (47 requêtes) puis par `applyResolvedTurn` (29) : 76 des 131 requêtes, près de 5 s depuis le cloud. Un repos long le refait une troisième fois (49 requêtes), la pose d'un jet coûte 77 requêtes. Une fois le ticket fait, chaque requête de jeu le calcule une seule fois.

**À faire.**
- Calculer le contexte une fois et le passer (`executeIntent` → `applyResolvedTurn` → `takeLongRest`/`takeShortRest`, `proposeIntentRequest`), ou le mémoriser pour la durée d'une requête ; le relire seulement quand une étape a changé ce qu'il dérive (PV, états), règle 16 (rien de dérivé n'est stocké).
- `turnIntent.ts` l'appelle à cinq endroits : les recenser tous.

**Critères d'acceptation**
- [ ] Un tour libre ne calcule le contexte qu'une fois (test qui compte les appels).
- [ ] Un repos pris dans le récit ne le recalcule pas en plus (test).
- [ ] Mesure rejouée : requêtes d'un tour libre, d'un jet et d'un sommeil, avant/après, dans `historique/cablage-mesures.md`.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
