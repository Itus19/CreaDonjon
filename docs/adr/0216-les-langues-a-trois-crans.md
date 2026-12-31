# ADR 0216 — Les langues à trois crans, et une couche de l'histoire pour celles qui naissent du monde

**État** : accepté (l'auteur a validé la conception « telle quelle » le 31 décembre 2026). **Audit** : `docs/audit/2026-12-31-langues.md`.

**Contexte.** L'auteur veut deux façons de jouer les langues : celle de D&D 2024 (le commun, les langues d'espèce) et des langues nées de la simulation. V4-375 n'a qu'un cran `peoples`, où une langue est son peuple et ne change jamais ; le réglage de D&D n'existe pas.

**Options.** (A) Deux crans, en faisant du cran `simple` celui de D&D : casse le défaut « rien ne change ». (B) Trois crans, `simple`, `rules`, `peoples`, et une seule mécanique de jeu pour les deux derniers. (C) Deux réglages séparés (source des langues, vie des langues) : quatre combinaisons à tenir pour deux utiles.

**Décision.** B. Au cran `peoples`, une langue se sépare de son peuple : l'histoire garde, par ville, la part de chaque langue, dans une couche qui tourne un an sur vingt et seulement à ce cran. La force d'une langue se déduit ; une langue naît par deux portes (fille, parler de port) et meurt quand plus personne ne la parle.

**Conséquences.** Aux crans `simple` et `rules`, l'histoire reste identique à l'octet près. Une couche de plus entre dans `COUCHES` : le gel de V4-261 est levé (V4-262 et V4-263 cochés), mais elle change les histoires au cran `peoples` et attend donc le oui de l'auteur. Les langues d'une personne et la force d'une langue ne sont jamais gardées (règle 16). Détail : `specs/societes.md` §1.10 à §1.10 quater ; tickets V4-376 à V4-383.
