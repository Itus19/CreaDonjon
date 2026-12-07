# ☐ V3.2-189 — La population et les migrations : croissance, réfugiés, peuples mêlés, ruines · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Chaque ville a, de sa fondation au présent, la population que la carte lui donne aujourd'hui. Personne ne part, personne n'arrive, aucune ville ne meurt.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/population.ts` : croissance plafonnée par la nourriture et le commerce, morts des fléaux.
- `sim/migrations.ts` : départs poussés par la famine, la guerre, l'épidémie, l'oppression ; arrivées vers les villes reliées, proches, prospères et en paix ; les parts de peuples suivent.
- Fondations par des colons : les villes de la carte, et des villes hors carte sur des cellules habitables libres.
- Ruines : ville sous cent âmes désertée, avec nom, dates, cause, État.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une guerre ou une famine fait partir des gens vers les voisins (test).
- [ ] Une ville frontalière a plusieurs peuples après des siècles de migrations (test sur le monde d'essai).
- [ ] Un monde de 2 000 ans a plus de ruines qu'un monde de 300 ans, à graine égale (test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
