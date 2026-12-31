# ☑ V4-387 — Les naissances : la richesse du foyer, les politiques, limiter, avoir un enfant autrement · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Dans une ville ordinaire, à graine fixe, les foyers aisés ont plus d'enfants vivants que les pauvres ; dans une ville instruite et soignée, moins.
- [x] Un couple de même sexe d'une ville qui reconnaît ces unions a des enfants dans le foyer calculé, avec la voie dite.
- [x] Une prime aux naissances vaut × 1,10 dix ans puis × 1,03 ; le banc d'histoire reste dans ses fourchettes ou l'écart est expliqué.
- [x] Aucun de ces contenus n'apparaît quand les réglages de la partie le ferment ; adultes seulement.
- [x] Chaque coefficient est sourcé ou marqué « choix maison ».

**Dépend de.** V4-262 pour la part qui change les histoires ; le reste peut commencer.

**Ce qui a été fait** (31 décembre 2026). Aucune migration, deux PR. Rien ne change là où la parenté est restée simple (réglage `parente`) : même histoire, mêmes foyers, à l'octet près.
- **Le foyer calculé** : `src/core/family/naissances.ts` et `naissancesEnVille.ts`. Les enfants vivants suivent l'aisance (deux lignes selon la ville), les enfants morts jeunes se comptent, et les couples de même genre, les couples qui ne peuvent pas et les personnes seules ont des enfants par cinq voies. Un proche se dit « enfant par adoption », et une voie que la ville ne reconnaît pas ne se dit qu'en confidence.
- **Les pratiques** : `prevent_birth`, `end_pregnancy`, `entrust_child`, `abandon_child`, avec leur jugement, leur loi et leur envers (`coutumes.ts`, `enversFr.ts`, `milieuxFr.ts`).
- **Le personnage** : `src/core/rules/enfantsDuPersonnage.ts` et `src/server/services/enfantsDuPersonnage.ts`. Il demande un enfant par chaque voie, on le sollicite pour porter ou donner, un accord dit ce que chacun doit, et « Ta maison » montre ce qui est attendu. Trois intrigues de maison en portent les suites : `enfant_garde`, `donneur_revient`, `rang_conteste`.
- **L'histoire** : `src/core/worldgen/politiquesDesNaissances.ts`. La prime vaut × 1,10 dix ans puis × 1,03 ; la limite, jusqu'à × 0,75 selon l'emprise ; la garde des enfants (poste `childcare`) × 1,08 tant qu'on la paie. La limite se paie en enfants cachés, en enfants laissés (2 % de gens sans attaches) et, là où la maison passe par les fils, en 6 % de naissances de moins à la génération suivante.
- **Le banc**, 2 000 ans, parenté, finances et politique vivantes, trois graines d'Anteau et vingt du monde d'essai, avant et après : population moyenne d'une ville 3 662 puis 3 646 ; famines par ville et par siècle 0,80 puis 0,77 ; ruines, États et villes du présent identiques. Aucune vérification ne sort de sa fourchette par ce changement (trois en sortaient déjà avant : les liens peu fréquentés, le nombre de bandes, les bandes chez les vaincus). La prime plus faible explique la petite baisse, la garde des enfants (22 % des budgets) en rend l'essentiel.
- **Réglages** : « un enfant par un rite » (aucun, rare, courant) et la façon de naître d'une espèce (`births`).

**Choix maison** : tous les nombres sont dans les modules cités et au §4.6 bis, avec leur source quand il y en a une.
