# ☐ V4-198 — Le monde répond aux sorts, les restes : PNJ illusionnistes, mimique tirée, Téléportation à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-196 a laissé en limites.

**À faire.**
- **PNJ** : un PNJ lanceur pose une illusion (sorts de PNJ, `npcSpells.ts`, après la PR 402) ; elle trompe le personnage jusqu'à son Étude.
- **Mimique tirée** : en solo, une mimique que le moteur place seul dans une pièce (un donjon, un trésor), sans bloc du MJ ; se dégager de l'Engluage avec le désavantage du SRD.
- **La table** : une Téléportation à la table déplace le groupe (pas seulement le fait) ; une lame du Tarot rendue si l'écriture du bloc échoue.
- **Solo** : « Sortir » par la phrase du tour dépense l'action Utilisation en combat.

**Critères d'acceptation**
- [ ] Un PNJ qui sait Image silencieuse la pose en solo, et le personnage la perce par l'Étude ou le toucher.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-196, PR 402.
