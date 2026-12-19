# ☑ V4-198 — Le monde répond aux sorts, les restes : PNJ illusionnistes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-196 a laissé en limites.

**À faire.**
- **PNJ** : un PNJ lanceur pose une illusion (sorts de PNJ, `npcSpells.ts`, après la PR 402) ; elle trompe le personnage jusqu'à son Étude.

**Critères d'acceptation**
- [x] Un PNJ qui sait Image silencieuse la pose en solo, et le personnage la perce par l'Étude ou le toucher.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-196, PR 402.

**Ce qui a été fait** (PR 407, avec V4-196, sixième tour du « Compléter d'abord » de l'auteur). Choix du moteur, tactique fixe (ADR 0121) : un PNJ qui prend la fuite et sait une illusion (Image majeure, puis Image silencieuse, puis Illusion mineure, un son) la lance de son action pour couvrir sa retraite, au DD des sorts de sa fiche, usages comptés (`illusionsDePnj.ts`, `soloNpcTurns.ts`) ; l'illusion entre dans la scène et trompe le personnage jusqu'à son Étude ou son toucher (`mondeDuTour`). La mimique tirée par le moteur et les restes de la table ont été faits aussi dans la PR 407 (fiche de V4-196). Limite : l'illusion d'un PNJ ne tombe pas avec sa concentration.
