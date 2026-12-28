# ☑ V4-41 — Les espèces ne vivent pas le même temps · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Dans la simulation, tous les peuples naissent, vieillissent et oublient au même rythme. Une fois le ticket fait, la longévité de chaque espèce change sa démographie, sa mémoire et son rapport au changement : un elfe de 600 ans a vu la guerre que les humains tiennent pour une légende.

**À faire.**
- La longévité et l'âge adulte de chaque espèce viennent du ruleset (règle 18), jamais d'une table à part.
- **Démographie** : une espèce qui vit longtemps a peu d'enfants ; elle se relève lentement d'une épidémie ou d'une guerre, et pèse moins vite dans une ville mêlée.
- **Mémoire** : un peuple à longue vie garde ses rancunes, ses traités et ses mœurs plus longtemps (dérive plus lente dans V4-35) ; ses légendes se déforment moins (`legendes.ts`).
- **Figures** : les règnes et les lignées (`lineages.ts`) suivent la longévité ; une reine elfe traverse dix générations de voisins humains.
- De près : un présent assez âgé peut avoir **vu** un fait de la frise ; le moteur le sait et peut le lui faire dire (V4-22).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Deux peuples de longévités différentes, partis du même état, divergent en population et en mœurs de façon mesurable (test).
- [x] Un règne ne dépasse jamais la longévité de son espèce (test).
- [x] En partie, un PNJ témoin d'un fait ancien est reconnu comme tel par le moteur (test).

**Dépend de.** V4-35.

**Ce qui a été fait** (27 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §21 (écrite par Opus dans ce fil).
- **Les âges** : lus sur les fiches d'espèce (`services/longevites.ts`) ; la table en dur de `annees.ts` a disparu ; `adult_age` s'ajoute au bloc `species_traits`, facultatif.
- **La simulation** : naissances, parts d'une ville mêlée, mœurs, rancunes, relations, règnes, figures et légendes suivent la longévité. Sans espèce, le monde est celui d'avant.
- **À la création du monde** : l'écran « Nouvelle partie » demande l'espèce de chaque peuple de la carte (esquisse A), ou les tire au sort.
- **En partie** : la ville garde les faits dont on se souvient, et le moteur dit au récit qui, parmi les présents, les a vus.
- **Après le présent** : successions et vieillesse suivent aussi la longévité.
- **Sans migration.** Une carte déjà importée garde ses peuples sans espèce.
