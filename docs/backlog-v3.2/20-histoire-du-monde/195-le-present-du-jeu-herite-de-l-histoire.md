# ☐ V3.2-195 — Le présent du jeu hérite de l'histoire : richesse, fléaux, peuples, climat · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une ville sortie d'une famine ou d'une épidémie ne doit pas se jouer comme une ville prospère : la partie doit commencer dans le monde que l'histoire a laissé.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Richesse et stabilité du présent vers les événements de ville et de semaine (V3.2-34, V3.2-35) et les rumeurs.
- Famine, épidémie, guerre récentes : rumeurs, réfugiés, prix plus hauts.
- Parts de peuples d'une ville vers `materializeOccupants`.
- Anomalie climatique du présent vers la météo (`specs/meteo.md`).

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une ville en famine au présent a des prix de nourriture plus hauts (test).
- [ ] Les occupants tirés dans une ville mêlée suivent ses parts de peuples (test).
- [ ] Un monde sorti d'un siècle froid a des températures plus basses à saison égale (test).

**Dépend de.** V3.2-193.

**Ce qui a été fait** (à remplir à la clôture).
