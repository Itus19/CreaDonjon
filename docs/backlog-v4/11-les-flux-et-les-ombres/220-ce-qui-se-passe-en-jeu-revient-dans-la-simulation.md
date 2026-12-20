# ☐ V4-220 — Ce qui se passe en jeu revient dans la simulation du monde · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le pas annuel en cours de partie (V3.2-196) et le rattrapage d'une ville (V3.2-201) repartent de l'instantané de l'histoire. Ce qui s'est passé en jeu n'y entre pas : le personnage tue un seigneur, brûle un grenier, ruine un marchand ou détruit une bande, et l'année suivante le monde l'ignore. De même, les agrégats du régime d'une ville (vie du monde) et la richesse et la stabilité de l'histoire sont deux mesures qui ne se parlent que dans un sens (V3.2-195). Une fois le ticket fait, le monde se souvient de ce que la partie a changé, et l'histoire qui suit en découle.

**À faire.**
- **Une liste fermée de « faits qui pèsent »**, écrits par le moteur au moment où ils arrivent (jamais par l'IA, règle 9) : mort ou fuite d'un souverain ou d'un notable (succession, V4-44), destruction de réserves ou d'une récolte, richesse qui entre ou sort d'une ville (un gros commerce, un vol, une rançon), une bande détruite ou grossie (V4-216), des captifs libérés (V4-219), l'issue d'une intrigue (déjà des deltas du régime), un fléau porté par le personnage (V4-94), un haut fait (V3.2-166).
- **Le passage** : ces faits s'accumulent dans la partie, puis s'appliquent à l'état de la simulation au prochain pas annuel ou au prochain rattrapage de la ville, à graine fixe ; ils entrent au journal avec leur cause (« le personnage »).
- **Une seule source par mesure** : pour chaque mesure partagée (richesse, stabilité, crime, emprise), dire laquelle fait foi et comment l'autre s'en déduit ; les deltas de la vie du monde remontent à l'histoire au pas suivant.
- Le format de l'instantané change peut-être (champ `__v`) ; **s'il faut une migration, s'arrêter et demander**.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le personnage tue le souverain d'un État : au pas annuel suivant, une succession a lieu, avec sa cause au journal (test).
- [ ] Une ville dont le personnage a brûlé les greniers a une disette l'hiver suivant si la récolte est faible (test).
- [ ] Rejouer le même pas avec les mêmes faits donne le même monde (test).
- [ ] Une partie sans fait qui pèse donne le même monde qu'avant ce ticket (test).

**Dépend de.** V3.2-196 et V3.2-201 (faits). Avec V4-44, V4-216, V4-219.

**Ce qui a été fait** (à remplir à la clôture).
