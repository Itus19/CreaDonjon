# ☐ V3.2-191 — La politique : guerres aux effets réels, révoltes, sécessions, effondrements · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Les guerres éclatent une année sur quatre-vingts par paire, sans cause et sans effet. Aucun État ne naît en cours d'histoire, aucun ne tombe.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/politique.ts` : stabilité (spec §5.6), relations entre États, alliances.
- Déclaration de guerre pondérée par le rapport de force, les rancunes, la disette, les relations, l'expansionnisme de la carte.
- Guerre jouée année par année : armées, pertes, pillage, sièges ; paix avec villes cédées, tribut, vassalité, rancune.
- Révoltes et sécessions qui fondent un État (nom tiré du peuple) ; effondrements et royaumes disparus.
- `lineages.ts` lit les vrais vaincus au lieu de les tirer (`warLosers`).

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une guerre perdue peut coûter des villes : les maîtres successifs d'une ville le montrent (test).
- [ ] Un État instable peut perdre une région par sécession, et un État peut disparaître (test sur graine fixe).
- [ ] La durée compte : à graine égale, 2 000 ans donnent plus de guerres, de royaumes disparus et de sécessions que 300 ans (test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
