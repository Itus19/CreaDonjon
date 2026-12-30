# Cent jours joués par le banc de partie entière (V4-262)

Relevé du 30 décembre 2026. `npm run apercu:partie -- --carte anteau.json --jours 100` : la carte d'Anteau, 2 000 ans d'histoire, un guerrier, graine 262, au cran « sans récit », contre une base locale. 1 306 tours, aucune mort.

Le personnage habite Aepielum (se lever, le marché, trois conversations, acheter ou revendre, travailler, dormir), se bat tous les sept jours et prend la route tous les neuf. Joué deux fois, le banc montre exactement les mêmes faits (empreinte `b359113837b94a72`) ; les millisecondes changent avec la machine.

## Ce que coûte un tour

Médianes. Les octets sont ceux du JSON en clair, avant compression. Les allers-retours sont les requêtes qui en attendent une autre.

| Tour | Nombre | Requêtes | Allers-retours | Ko lus | Ko écrits | Moteur (ms) | Pire (requêtes) |
|---|---|---|---|---|---|---|---|
| Ordinaire | 762 | 128 | 59 | 912 | 56 | 46 | 788 |
| Déplacement | 316 | 163 | 92 | 1 215 | 91 | 97 | 459 |
| Combat | 85 | 201 | 107 | 1 340 | 68 | 57 | 637 |
| Sans tour (une conversation ouverte, un refus) | 131 | 19 | 9 | 201 | 0 | 6 | 31 |
| Arrivée en ville | 10 | 456 | 291 | 6 768 | 660 | 476 | 967 |
| Changement de saison | 1 | 120 | 64 | 5 696 | 1 423 | 455 | 120 |
| Passage d'année | 1 | 1 194 | 746 | 10 942 | 2 863 | 1 116 | 1 194 |

**Relire l'écran** après chaque tour ajoute environ 106 requêtes et 690 Ko.

**En somme** : 338 000 requêtes et 2,7 Go lus pour cent jours. Le moteur ne pèse presque rien ; ce sont les lectures. Les plus lourdes, tours et écrans compris :

| Table | Requêtes | Mo lus |
|---|---|---|
| `ruleset_entry_blocks` | 38 030 | 704 |
| `scene_states` | 32 659 | 663 |
| `blocks` | 34 439 | 632 |
| `ruleset_entries` | 44 763 | 266 |
| `session_events` | 6 956 | 205 |
| `relations` | 8 093 | 111 |

Les règles, qui ne changent pas pendant une partie, font à elles seules le tiers de ce qui est lu. **Pour le moteur**, le geste le plus lourd d'une journée est d'aller au marché : 480 ms en médiane, surtout pour chercher une rumeur de prix parmi toutes les villes.

La scène est relue environ vingt-cinq fois par tour, écran compris.

## Ce qui grossit

| Fin du jour | Révisions | Événements de séance | Bloc du monde (Ko) |
|---|---|---|---|
| 1 | 192 | 26 | 1 365 |
| 10 | 400 | 321 | 1 366 |
| 50 | 970 | 1 603 | 1 367 |
| 100 | 1 603 | 2 880 | 1 389 |

Le monde ne grossit plus (V4-260). Mesuré avant qu'il soit rangé en trois blocs (V4-285) ; le banc les additionne depuis. La scène pèse 12 Ko (médiane) sur dix jours, 21 Ko sur cent.

## Ce qui s'est montré

Brouillon de la table de V4-263 : le rangement se fait par motifs (`scripts/partie/rangement.ts`) et se corrige ligne à ligne.

| Ce qui le produit | Phrases montrées | Différentes | Dès le jour |
|---|---|---|---|
| Les mots eux-mêmes (décor, gestes, ciel) | 3 517 | 1 446 | 1 |
| La ville au présent (présents, conversations, événements) | 2 172 | 821 | 1 |
| Le personnage (actions, repos, jets) | 1 921 | 754 | 1 |
| Couche `economie` | 69 | 37 | 1 |
| Couche `routes` | 17 | 10 | 9 |
| Couche `edits` | 10 | 1 | 9 |
| Couche `nature` | 9 | 7 | 45 |
| Couche `guerres` | 8 | 6 | 13 |
| Couche `regnes` | 8 | 2 | 13 |
| Couche `politique` | 6 | 1 | 13 |
| Couche `religions` | 5 | 1 | 16 |
| Couche `population` | 3 | 3 | 1 |
| Couche `societe` | 1 | 1 | 20 |
| Couche `catastrophes` | 1 | 1 | 24 |
| Couche `bandes` | 1 | 1 | 74 |

**Douze couches sur vingt-quatre n'ont rien montré en cent jours** : climat, terres, récoltes, monnaie, vice, mœurs, puissances, réponses, violences, servitude, courants, convergence. Les douze autres font 138 phrases sur 7 748, soit moins de 2 %. Le climat agit pourtant sur la météo, et d'autres couches pèsent sur un tirage sans se nommer : le banc compte ce qui se lit, pas ce qui influence.

**À lire avec prudence** : une seule graine, un seul archétype de personnage, une petite ville, et un joueur qui ne fouille pas.

## Ce que la partie a fait remarquer

- **Une ville née de la carte n'a aucun lieu où entrer** tant qu'un récit d'IA ou le MJ n'en a pas créé : au cran « sans récit », la rue est vide. Le banc écrit lui-même six lieux dans chaque ville où il arrive, pour pouvoir jouer. Corrigé par V4-363 : ces lieux naissent à l'arrivée, et le banc joue désormais dedans (ses chiffres changent donc un peu).
- **On ne pouvait pas prendre la route depuis la rue d'une ville** (« n'est pas sur la carte ») : corrigé dans ce ticket (`preparerLaRoute`).
- **Des gens qui ne connaissent que de nom leur propre ville** : « Je connais le nom, guère plus » revient 79 fois, parfois à propos d'Aepielum même.
- **Des événements qui se répètent mot pour mot** : le client qui file sans payer et le voyageur crotté, 20 fois chacun.
- « Repos court : 0 PV soignes » : un accent manque, et l'accord.
