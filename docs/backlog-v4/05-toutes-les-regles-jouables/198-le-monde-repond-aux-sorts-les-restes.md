# ☑ V4-198 — Le monde répond aux sorts, les restes : PNJ illusionnistes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-196 a laissé en limites.

**À faire.**
- **PNJ** : un PNJ lanceur pose une illusion (sorts de PNJ, `npcSpells.ts`, après la PR 402) ; elle trompe le personnage jusqu'à son Étude.

**Critères d'acceptation**
- [x] Un PNJ qui sait Image silencieuse la pose en solo, et le personnage la perce par l'Étude ou le toucher.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-196, PR 402.

**Ce qui a été fait** (PR 407, avec V4-196, sixième tour du « Compléter d'abord » de l'auteur). Choix du moteur, tactique fixe (ADR 0121) : un PNJ qui prend la fuite et sait une illusion (Image majeure, puis Image silencieuse, puis Illusion mineure, un son) la lance de son action pour couvrir sa retraite, au DD des sorts de sa fiche, usages comptés (`illusionsDePnj.ts`, `soloNpcTurns.ts`) ; l'illusion entre dans la scène et trompe le personnage jusqu'à son Étude ou son toucher (`mondeDuTour`). La mimique tirée par le moteur et les restes de la table ont été faits aussi dans la PR 407 (fiche de V4-196). Septième tour (« Compléter d'abord ») : **se cacher** — l'illusionniste qui ne peut frapper personne ce tour, loin de tout ennemi, s'entoure d'Image silencieuse ou d'Image majeure (« une pile de caisses ») et s'y cache (Discrétion du serveur contre la Perception passive du personnage) ; une image de PNJ est tenue par sa **concentration**, posée sur sa ligne de combat (`{ label }`) : rompue (un coup, 0 PV), l'image tombe (`mondeDuTour`, `listLatestCombatLinesForEntities`) ; déjà concentré, il ne prend qu'Illusion mineure. Huitième tour : **piéger le lieu**, hors combat — à l'arrivée du personnage, un PNJ hostile de sa pièce qui sait Image silencieuse ou Image majeure mure la sortie (« un mur de pierre qui ferme la sortie »), une fois par PNJ, lieu et pièce (`illusionDePiege`, `pieger` dans `mondeDuTour`) ; la **concentration hors combat** est suivie par la scène (`concentrationsPnj` : le sort, et le combat sur la ligne duquel elle est passée) : un combat qui s'ouvre la pose sur la ligne du PNJ (tour des PNJ), la ligne fait foi tant qu'il dure, et la scène la reprend après (`imageTenueParLePnj`). Neuvième tour : les **usages par jour** (« 1/Day ») d'un PNJ sont gardés par la scène pour la journée (`usagesPnj`, `usagesDuJour`, `usagesReportes`) : dépensés hors combat (le mur) ou dans un combat, ils reviennent sur sa ligne au combat suivant du même jour (le tour des PNJ les y reporte, le plus haut des deux, et les relit). Avant, chaque combat rendait au PNJ ses sorts de la journée. Limites : il ne pose hors combat que ce mur ; un jour de jeu nouveau rend ses usages.
