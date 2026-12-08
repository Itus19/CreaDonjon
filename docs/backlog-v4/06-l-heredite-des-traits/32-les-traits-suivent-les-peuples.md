# ☐ V4-32 — Les traits physiques suivent les peuples dans l'histoire du monde · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [ ] Sur Anteau, deux régions éloignées ont des répartitions nettement différentes, et une ville fondée par une migration ressemble à son peuple d'origine (test sur la graine).
- [ ] La même graine donne les mêmes répartitions.
- [ ] Le temps de la simulation à 2 000 ans, avant et après, dans le compte rendu.

**Dépend de.** V4-31.

**Ce qui a été fait** (à remplir à la clôture).
