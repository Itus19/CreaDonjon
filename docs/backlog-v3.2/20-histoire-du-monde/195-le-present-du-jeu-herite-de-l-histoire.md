# ☑ V3.2-195 — Le présent du jeu hérite de l'histoire : richesse, fléaux, peuples, climat · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une ville sortie d'une famine ou d'une épidémie ne doit pas se jouer comme une ville prospère : la partie doit commencer dans le monde que l'histoire a laissé.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Richesse et stabilité du présent vers les événements de ville et de semaine (V3.2-34, V3.2-35) et les rumeurs.
- Famine, épidémie, guerre récentes : rumeurs, réfugiés, prix plus hauts.
- Parts de peuples d'une ville vers `materializeOccupants`.
- Anomalie climatique du présent vers la météo (`specs/meteo.md`).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §7.5. C'est un ticket de **branchement** : aucune règle nouvelle de simulation, seulement des lectures du résumé et de l'instantané au présent.

- **Une porte d'entrée** : `presentDe(ville, résumé)` (noyau, pur) rend ce que le jeu lit : richesse, stabilité de l'État, fléaux récents ou en cours (genre, depuis quand, force), parts de peuples, réfugiés arrivés depuis dix ans, écart climatique. Les consommateurs (événements de ville et de semaine, rumeurs, prix, occupants, météo) n'ouvrent jamais le résumé eux-mêmes.
- **Les prix** : une famine en cours multiplie le prix de la nourriture par `1 + force` (de 1,15 à 2) ; une famine finie depuis moins de deux ans, par la moitié de cela ; une guerre qui coupe la route, par 1,2 sur ce qui vient d'ailleurs. Les chiffres vivent dans le noyau, pas dans un prompt (règle 8).
- **Les rumeurs** : un fléau récent devient une rumeur avec sa source structurée (l'identifiant de l'événement) ; ce que la personne qui joue peut en apprendre reste borné par ce que la ville sait (ADR 0104 §3) : une guerre lointaine arrive déformée ou pas du tout.
- **Les occupants** : `materializeOccupants` tire le peuple de chaque occupant selon les parts de la ville ; tirage à graine fixe, donc les occupants déjà tirés ne changent pas.
- **La météo** : l'écart global et l'écart de la région s'ajoutent à la température de saison de `specs/meteo.md` ; une sécheresse en cours baisse la chance de pluie.
- **Les rancunes** : déjà relues par V3.2-193.
- **Un monde sans histoire** (pas de résumé) garde exactement le comportement d'aujourd'hui : chaque branchement a son repli, et un test le montre.

*Tests.* Ceux du ticket, plus : sans résumé, les prix, les occupants et la météo sont ceux d'avant ; une ville à 70 % d'un peuple et 30 % d'un autre tire des occupants dans ces proportions sur mille tirages, à 5 points près.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Une ville en famine au présent a des prix de nourriture plus hauts (test).
- [x] Les occupants tirés dans une ville mêlée suivent ses parts de peuples (test).
- [x] Un monde sorti d'un siècle froid a des températures plus basses à saison égale (test).

**Dépend de.** V3.2-193.

**Ce qui a été fait** (7 décembre, en deux PR).

*PR 1 sur 2 (7 décembre)* : le résumé garde le présent (`present` : par ville touchée, sa famine, son épidémie et ses réfugiés depuis dix ans, chacun avec l'événement source ; par État vivant, sa stabilité et sa guerre en cours ; par région, l'écart de température et la sécheresse). `presentDe(ville, résumé, région)` (`src/core/worldgen/history/present.ts`) est la seule porte d'entrée et rend `null` sans histoire. Branchés : les prix (`multiplicateursDePrix`, au tirage de la carte d'un lieu d'une ville de la carte), les peuples (recopiés dans le bloc Ville à l'import, `materializeOccupants` les tire déjà) et la météo (`anomaly_c` et `drought` dans le climat de la ville, lus par `climateOf`). Écarts : la carte ne dit pas d'où vient un plat, donc la guerre renchérit les boissons et « le reste » ; une sécheresse garde 60 % de l'humidité ; une ville qui déclare déjà ses peuples les garde. Reste pour la PR 2 : événements de ville et de semaine, rumeurs et réfugiés.

*PR 2 sur 2 (7 décembre)* : le bloc Ville d'une page de ville de la carte garde le présent (`history_present` : stabilité de l'État, famine, épidémie, réfugiés, guerre, chaque fléau avec l'événement source), posé par `villeAuPresent` à l'import et à la découverte, pas dans le monde gardé (le bloc `generated_world` ne grossit pas). Le régime de départ en hérite (`initialRegime` : chaque dixième de stabilité d'État au-dessus ou au-dessous de 0,6 vaut 10 points ; une famine fait tomber la prospérité et monter le crime ; une épidémie, une guerre, des réfugiés tendent la ville). Les événements de la semaine aussi (`facteurDuPresent` : disette × (1 + 4 × force) pendant une famine, épidémie × 5 pendant une épidémie, et un événement « Réfugiés » qui n'arrive que là où l'histoire en a laissé). Les rumeurs (`rumeursDeLHistoire`) : une par événement de l'histoire, racontée par la ville la plus proche, avec sa source ; une famine ou une épidémie voyage à trois sauts au plus ; une guerre arrive en clair à trois sauts, déformée jusqu'à six, plus du tout au-delà. Sans présent d'histoire, régime, événements et rumeurs sont ceux d'avant (tests). Écarts : le présent pèse sur l'équilibre du régime (il durera jusqu'au prochain pas de V3.2-196) plutôt qu'en choc qui fond ; les rumeurs ne nomment pas les camps d'une guerre (le bloc Ville n'en garde que l'événement).
