# ☐ V4-84 — L'abondance d'une denrée dans une ville : produire, consommer, recevoir par les routes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le commerce de l'histoire porte de la richesse, pas des denrées. Une fois le ticket fait, le noyau sait dire, pour une ville et une famille de denrées, « pénurie, rare, ordinaire, abondant ou surabondant », d'après son milieu et ses routes.

**À faire.**
- `src/core/economie/abondance.ts`, pur, tests d'abord, d'après `specs/economie-des-denrees.md` §4 : production (tables de V4-83, ressources de V4-40 quand elles existent, réserves de la nature de V4-75 pour les familles sauvages), besoin (population, richesse), apports des routes (réutiliser le volume et l'ouverture des liens de `sim/economie.ts`), présent de l'histoire (famine, guerre, siège, embargo).
- Une denrée nommée (spec §3.1) a son propre niveau, calculé de la même façon ; le lieu de production d'une denrée liée à une ville se tire à graine fixe dans le monde de la partie.
- Règle 16 : rien n'est stocké ; le calcul part du monde de la partie et de son présent.
- L'import d'Azgaar garde, quand la carte en porte, le rendement de chaque bien par biome (aujourd'hui seule leur somme entre dans le monde) ; sans biens, les tables suffisent. Un changement du format du monde gardé en base se dit dans le ticket ; **s'il faut une migration, s'arrêter et demander**.
- Mesurer le coût du calcul sur Anteau (681 sites) : il doit rester négligeable devant un tour.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le sel est abondant dans une ville côtière et rare dans une ville de montagne à dix jours de route (test sur un monde écrit à la main).
- [ ] Une guerre qui coupe la seule route d'une ville y fait tomber les denrées qu'elle ne produit pas (test).
- [ ] Un monde sans biens d'Azgaar donne un résultat complet (test).
- [ ] Même monde, même date : même abondance (test).

**Dépend de.** V4-83. V4-75 et V4-40 l'affinent sans le bloquer.

**Ce qui a été fait** (à remplir à la clôture).
