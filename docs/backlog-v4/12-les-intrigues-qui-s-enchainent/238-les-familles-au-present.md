# ☐ V4-238 — Les familles au présent : parents, enfants, héritiers, alliances · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire connaît les maisons régnantes (`lineages.ts`), mais au présent un notable n'a ni frère jaloux, ni héritière à marier, ni enfant caché, et un passant n'a personne pour le pleurer. Une fois le ticket fait, chaque personne a une famille que le moteur sait donner quand on en a besoin.

**À faire.**
- Dans `src/core`, tests d'abord, à graine fixe (monde, personne) : la famille d'une personne se calcule sans se stocker tant qu'elle ne sert pas (méthode des agrégats, ADR 0104) : conjoint, parents, fratrie, enfants, avec des âges cohérents avec l'espèce (V4-41) et un nombre tiré de la démographie de la ville.
- Un membre ne devient une page du wiki que lorsqu'il entre en jeu (une intrigue le distribue, le personnage le rencontre) ; la relation est alors écrite, et ne change plus.
- **Les notables** : maison, rang dans la maison, héritier désigné, alliances par mariage avec d'autres maisons de la ville ou d'ailleurs, raccordées aux lignées de l'histoire quand elles existent.
- **Les secrets de famille**, tirés rarement : enfant né hors mariage, parent caché, branche déshéritée. Secrets de MJ (règle 5).
- Cohérent avec ce qui est écrit à la main : une relation ou un bloc de généalogie du wiki l'emporte toujours (`src/core/genealogy`, `src/core/relations`).
- L'air de famille suit V4-33 quand il est fait.
- Le casting des intrigues (`pool.ts`) reçoit ces liens.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] La même personne a la même famille à chaque calcul (test).
- [ ] Aucun parent plus jeune que son enfant, aucune relation qui contredit le wiki (tests).
- [ ] Deux membres d'une même fratrie calculés séparément se reconnaissent l'un l'autre (test).
- [ ] Un notable a une maison, un héritier et au moins une alliance quand la ville a d'autres maisons (test).
- [ ] Le calcul d'une ville de 5 000 habitants ne matérialise aucune page tant que personne n'entre en jeu (test).

**Dépend de.** V4-234. S'enrichit avec V4-44 (règles de succession) et V4-49 (usages du mariage), sans en dépendre.

**Ce qui a été fait** (à remplir à la clôture).
