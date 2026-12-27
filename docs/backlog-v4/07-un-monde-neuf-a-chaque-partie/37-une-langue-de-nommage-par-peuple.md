# ☐ V4-37 — Une langue de nommage par peuple · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les noms viennent de fragments génériques (`src/core/generators/nameFragments.ts`) : une ville du nord et une ville du sud sonnent pareil. Une fois le ticket fait, chaque peuple a ses sons, et ses villes, ses personnes et ses dieux se reconnaissent à l'oreille.

**À faire.**
- Dans `src/core`, tests d'abord : pour chaque peuple, une « langue de nommage » tirée à graine fixe (un jeu de sons, des formes de syllabes, quelques terminaisons pour les lieux, les personnes, les maisons), qui produit des noms prononçables en français.
- Sources possibles, à comparer : les bases de noms par culture déjà présentes dans l'export d'Azgaar (licence MIT), des listes de noms réels de Wikidata (CC0, déjà prévu au projet), ou une génération pure. Dire le choix et sa licence (`NOTICE.md` si besoin).
- Deux peuples parents (issus d'un même foyer) ont des langues voisines ; une ville conquise garde son nom, ou en prend un dans la langue du vainqueur, selon la simulation.
- Brancher la langue du lieu sur `nomDuMonde` (`src/core/nature/nomDuMonde.ts`, V4-76) pour les plantes et les bêtes, et montrer alors dans les réglages de la partie le choix « vrais noms / noms du monde » (`solo_nature_names`, déjà lu et écrit, sans écran).
- Les noms déjà donnés dans un monde existant ne changent pas.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Cent noms de deux peuples : une personne les trie à l'oreille sans se tromper souvent (vérification de l'auteur).
- [ ] Aucun nom imprononçable ni doublon dans une même région (tests).
- [ ] La même graine donne les mêmes noms.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
