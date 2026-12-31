# ☐ V4-387 — Les naissances : la richesse du foyer, les politiques, limiter, avoir un enfant autrement · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Demande de l'auteur** (31 décembre 2026) : vérifier comment est traitée la natalité des peuples ; l'influence des politiques de natalité, la richesse des familles d'après les études, et les mères porteuses et donneurs pour les couples de même sexe.

**Objectif.** Le nombre d'enfants d'un foyer suit sa richesse et l'état de sa ville ; les politiques de naissance ont des effets sourcés ; on peut limiter les naissances ; et tout foyer peut avoir un enfant par cinq voies, le personnage compris.

**Déjà là, à reprendre et non à refaire** (vérifié le 31 décembre). `sim/population.ts` (croissance), `worldgen/longevite.ts` (rythme par espèce, V4-41), `facteurDesNaissances` (`worldgen/intime.ts`, V4-49), `naissancesDe` (`worldgen/parente.ts`, V4-330), les traces `birth_law` et `birth_reward` (`worldgen/reponses.ts`, `worldgen/lois.ts`), `enfantsParCouple` (`family/family.ts`), l'adoption (`adopted_by`), l'enfant de deux espèces (V4-34).

**Lignes directrices.** `specs/societes.md` §4.6 bis, les sept points.

**Travail.**
- Noyau pur, tests d'abord. Le foyer calculé : le facteur de richesse (deux lignes selon la ville), les enfants nés et les enfants vivants, les cinq voies tirées à graine fixe selon les usages. **Sans parenté ni usages connus, le calcul d'aujourd'hui ne change pas d'un octet** (les parties en cours).
- Les quatre pratiques qui limitent les naissances dans la liste des pratiques, avec leur loi et leur envers.
- Les enfants gardés comme poste de dépense ; les coefficients de `birth_reward` et le prix de `birth_law`. **Cette part change les histoires : elle attend le banc (V4-262) et se livre à part.**
- Les gestes du personnage (demander, être sollicité, contrat) comme faits fermés ; les suites passent par les intrigues.
- Le réglage du monde « un enfant par un rite » (aucun, rare, courant), défaut : aucun.
- La ligne de donnée par espèce.

**Critères d'acceptation.**
- [ ] Dans une ville ordinaire, à graine fixe, les foyers aisés ont plus d'enfants vivants que les pauvres ; dans une ville instruite et soignée, moins.
- [ ] Un couple de même sexe d'une ville qui reconnaît ces unions a des enfants dans le foyer calculé, avec la voie dite.
- [ ] Une prime aux naissances vaut × 1,10 dix ans puis × 1,03 ; le banc d'histoire reste dans ses fourchettes ou l'écart est expliqué.
- [ ] Aucun de ces contenus n'apparaît quand les réglages de la partie le ferment ; adultes seulement.
- [ ] Chaque coefficient est sourcé ou marqué « choix maison ».

**Dépend de.** V4-262 pour la part qui change les histoires ; le reste peut commencer.
