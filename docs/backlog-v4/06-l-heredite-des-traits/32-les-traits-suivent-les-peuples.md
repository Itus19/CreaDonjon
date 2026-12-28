# ☑ V4-32 — Les traits physiques suivent les peuples dans l'histoire du monde · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [06-l-heredite-des-traits](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Après V4-31, une personne tire ses traits dans une répartition par peuple et par lieu, mais cette répartition est fixe. L'auteur veut qu'elle porte la trace de 2 000 ans d'histoire : une ville née d'une migration ressemble à ceux qui l'ont peuplée. Une fois le ticket fait, la répartition de chaque lieu au présent sort de la simulation.

**À faire.**
- **Fable d'abord** : une section dans `specs/histoire-du-monde.md` (les traits retenus, la répartition de départ de chaque peuple et espèce, comment un mélange se calcule, ce qui reste hors champ).
- Chaque peuple de départ reçoit une répartition par trait (listes fermées de V4-31), tirée à graine fixe d'après son espèce, son climat d'origine et un peu de hasard, pour que deux peuples ne se ressemblent pas.
- La simulation la fait voyager avec ce qu'elle déplace déjà (migrations, assimilation des peuples, villes fondées ou repeuplées, `src/core/worldgen/history/`) : un lieu mêle les répartitions de ceux qui y vivent, au prorata. Pas de sélection, pas de mutation.
- Quelques nombres par lieu, dans le résumé du monde ; tenir les temps de la simulation (spec §12).
- Une personne qui naît tire ses traits dans la répartition de son lieu d'origine, pas de celui où on la rencontre.
- Les mondes déjà générés gardent la répartition fixe de V4-31.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur Anteau, deux régions éloignées ont des répartitions nettement différentes, et une ville fondée par une migration ressemble à son peuple d'origine (test sur la graine).
- [x] La même graine donne les mêmes répartitions.
- [x] Le temps de la simulation à 2 000 ans, avant et après, dans le compte rendu.

**Dépend de.** V4-31.

**Ce qui a été fait** (28 décembre 2026).
- **La spécification** : `specs/histoire-du-monde.md` §30, écrite avec le code.
- **Ce que la simulation suit** : non pas les traits, mais de quels peuples descendent les gens de chaque ville (`sim/lignees.ts`). Ces lignées voyagent avec les colons, les migrants et les réfugiés. À la différence des peuples, elles ne s'assimilent pas : une ville qui ne se dit plus que d'un peuple garde le visage des autres.
- **La répartition d'un peuple** tient à la graine du monde, à son nom, au climat de son pays et à son espèce quand son nom la dit. Celle d'une ville est la somme de ses lignées.
- **Le résumé du monde** garde les lignées dès 3 %, et la graine : la copie d'un monde garde les mêmes visages. Aucune migration SQL.
- **Au tirage**, une personne prend les traits de la ville où elle a sa place, pas de celle où on la rencontre.
- **Les mondes déjà créés** gardent les répartitions de V4-31.
- **Mesuré sur Anteau à 2 000 ans** : écart de 0,013 entre villes reliées, de 0,22 entre deux villes au hasard. L'histoire passe de 1,95 s à 1,99 s, sans changer un seul événement. Résumé : + 18 Ko.
- **Les tests** portent sur un monde de quarante villes écrit pour eux : la carte d'Anteau n'est pas dans le dépôt. Sur Anteau, c'est l'aperçu qui mesure.
- **L'espèce des peuples** (branchée le 28 décembre, une fois V4-41 fusionné) : un peuple nain, elfe ou orc de la carte donne son physique à ses descendants, même dans une ville où plus personne ne se dit de lui. Une page déjà née la lit chez ses peuples d'aujourd'hui. Une personne humaine n'y prend pas la stature d'une naine, une figure de l'histoire est de l'espèce de son peuple et blanchit à son rythme, et la valeur « voisine » de l'hérédité (V4-33) reste dans ce que les siens portent.
- **Corrigé au passage** : une ville qui rattrapait ses saisons (V4-220) perdait l'espèce de ses peuples et les souvenirs de ses plus âgés (V4-41) jusqu'à l'année suivante.
