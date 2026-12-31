# ☑ V4-265 — Concevoir un monde généré dont le présent sort de l'histoire · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche de convergence plie les deux derniers siècles pour retomber sur la carte (`docs/audit/2026-12-30-moteur-de-simulation.md` §5.3). Elle reste juste pour une carte importée que l'auteur a dessinée (choix H1 du 7 décembre). Pour une carte générée dans l'app (V4-244 à 246), elle n'a plus de raison : la carte ne devrait donner que la géographie, et l'histoire décider des frontières, des capitales, des populations et des fois du présent. **Ce ticket change les histoires : il attend le oui de l'auteur sur la conception avant tout code.**

**À faire.**
- ADR et section de `specs/histoire-du-monde.md` : ce que la carte garde (terres, eaux, biomes, climat, emplacements de villes, fleuves, volcans), ce que l'histoire écrit au présent (maître de chaque ville, capitales, populations, peuples, religions, routes).
- Ce que deviennent les États, peuples et religions de la carte générée : un état de départ à l'an zéro de la simulation, ou rien du tout.
- Ce que l'écran de la carte doit redessiner (frontières d'après l'histoire, ADR 0133).
- Les fourchettes du banc sans convergence (un monde ne doit ni se vider ni se figer), et le garde-fou du pire monde.
- Le sort des parties déjà commencées : rien ne change pour elles.
- Deux ou trois options chiffrées, une recommandée, posées à l'auteur en une carte.

**Critères d'acceptation**
- [x] ADR proposé, spec écrite, « Lignes directrices » dans V4-266.
- [ ] Le choix de l'auteur est noté dans le ticket.

**Dépend de.** V4-264 (un banc qui retient).

**Ce qui a été fait** (30 décembre, Fable ; validé par l'auteur le 31 décembre : option A, le présent libre, départ inchangé).
- `specs/histoire-du-monde.md` §34 : ce que la carte garde (la géographie, les emplacements de villes) et ce que l'histoire écrit au présent (maîtres, États, capitales, populations, peuples, fois).
- Trois options (présent libre à départ inchangé, présent libre parti de rien, convergence allégée) ; la première recommandée.
- Ce que l'écran redessine, par la fonction qui dessine déjà une année passée ; sept invariants du banc sans convergence et le garde-fou du pire monde ; rien ne change pour une partie commencée ni pour une carte importée.
- ADR 0214 (proposée). Lignes directrices dans V4-266.
- **Limites dites.** Aucune option n'est mesurée : les tailles sont celles des tickets, et le nombre d'événements de règlement d'Anteau reste à compter. Les bornes du banc sont des propositions. Le choix de l'auteur est posé sur une carte.
