# Cent jours joués par le banc de partie entière (V4-262)

Relevé du 30 décembre 2026. `npm run apercu:partie -- --carte anteau.json --jours 100` : la carte d'Anteau, 2 000 ans d'histoire, un guerrier, graine 262, au cran « sans récit », contre une base locale. 1 412 tours, aucune mort.

Le personnage habite Aepielum (se lever, le marché, trois conversations, acheter ou revendre, travailler, dormir), se bat tous les sept jours et prend la route tous les neuf. Rejouer le banc donne le même relevé des faits ; les millisecondes changent avec la machine.

## Ce que coûte un tour

Médianes. Les octets sont ceux du JSON en clair, avant compression. Les allers-retours sont les requêtes qui en attendent une autre.

| Tour | Nombre | Requêtes | Allers-retours | Ko lus | Ko écrits | Moteur (ms) | Pire (requêtes) |
|---|---|---|---|---|---|---|---|
| Ordinaire | 873 | 126 | 62 | 890 | 55 | 43 | 768 |
| Déplacement | 359 | 163 | 93 | 1 191 | 88 | 89 | 523 |
| Combat | 18 | 413 | 232 | 2 341 | 140 | 129 | 622 |
| Sans tour (une conversation ouverte, un refus) | 149 | 17 | 8 | 195 | 0 | 5 | 28 |
| Arrivée en ville | 11 | 289 | 175 | 4 973 | 217 | 383 | 1 031 |
| Changement de saison | 1 | 118 | 63 | 5 638 | 1 406 | 671 | 118 |
| Passage d'année | 1 | 1 232 | 762 | 11 559 | 2 907 | 937 | 1 232 |

**Relire l'écran** après chaque tour ajoute environ 106 requêtes et 690 Ko.

**En somme** : 354 000 requêtes et 2,9 Go lus pour cent jours. Le moteur ne pèse presque rien ; ce sont les lectures. Les plus lourdes, tours et écrans compris :

| Table | Requêtes | Mo lus |
|---|---|---|
| `ruleset_entry_blocks` | 40 364 | 748 |
| `blocks` | 36 223 | 713 |
| `scene_states` | 34 998 | 682 |
| `ruleset_entries` | 47 599 | 283 |
| `session_events` | 7 509 | 227 |
| `relations` | 8 608 | 125 |

Les règles, qui ne changent pas pendant une partie, font à elles seules le tiers de ce qui est lu. La scène est relue environ vingt-cinq fois par tour, écran compris.

## Ce qui grossit

| Fin du jour | Révisions | Événements de séance | Bloc du monde (Ko) |
|---|---|---|---|
| 1 | 200 | 28 | 1 353 |
| 10 | 418 | 326 | 1 353 |
| 50 | 921 | 1 605 | 1 355 |
| 100 | 1 449 | 3 009 | 1 377 |

Le monde ne grossit plus (V4-260). La scène pèse 12 Ko (médiane) sur dix jours, 20 Ko sur cent.

## Ce qui s'est montré

Brouillon de la table de V4-263 : le rangement se fait par motifs (`scripts/partie/rangement.ts`) et se corrige ligne à ligne.

| Ce qui le produit | Phrases montrées | Différentes | Dès le jour |
|---|---|---|---|
| Les mots eux-mêmes (décor, gestes, ciel) | 3 575 | 1 182 | 1 |
| La ville au présent (présents, conversations, événements) | 2 352 | 867 | 1 |
| Le personnage (actions, repos, jets) | 1 980 | 687 | 1 |
| Couche `economie` | 88 | 41 | 1 |
| Couche `guerres` | 40 | 22 | 3 |
| Couche `routes` | 14 | 7 | 9 |
| Couche `politique` | 7 | 1 | 26 |
| Couche `religions` | 4 | 1 | 16 |
| Couche `population` | 3 | 3 | 1 |
| Couche `societe` | 1 | 1 | 20 |
| Couche `catastrophes` | 1 | 1 | 24 |
| Couche `nature` | 1 | 1 | 45 |

**Quinze couches sur vingt-quatre n'ont rien montré en cent jours** : climat, terres, récoltes, bandes, monnaie, édits, vice, règnes, mœurs, puissances, réponses, violences, servitude, courants, convergence. Les neuf autres font 159 phrases sur 8 066, soit 2 %. Le climat agit pourtant sur la météo, et d'autres couches pèsent sur un tirage sans se nommer : le banc compte ce qui se lit, pas ce qui influence.

**À lire avec prudence** : une seule graine, un seul archétype de personnage, une petite ville, et un joueur qui ne fouille pas.

## Ce que la partie a fait remarquer

- **Une ville née de la carte n'a aucun lieu où entrer** tant qu'un récit d'IA ou le MJ n'en a pas créé : au cran « sans récit », la rue est vide. Le banc écrit lui-même six lieux dans chaque ville où il arrive, pour pouvoir jouer. Aucun ticket ne le couvre.
- **On ne pouvait pas prendre la route depuis la rue d'une ville** (« n'est pas sur la carte ») : corrigé dans ce ticket (`preparerLaRoute`).
- **Des gens qui ne connaissent que de nom leur propre ville** : « Je connais le nom, guère plus. »
- **Des événements qui se répètent mot pour mot** : le client qui file sans payer, 34 fois en deux tournures ; le voyageur crotté, 27 fois.
- « Repos court : 0 PV soignes » : un accent manque, et l'accord.
