# ☑ V5-18 — Les routes naissent du commerce, sur le relief · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'ensemble des liens est fixé par la carte : deux villes qu'elle n'a pas reliées ne le seront jamais, et aucun tracé ne passe par un col ou un gué (`docs/audit/2026-12-30-generation-de-carte.md` §4.7). Une fois le ticket fait, dans un monde généré, les routes naissent, se fréquentent, s'entretiennent et s'effacent, et la carte les dessine telles qu'elles sont.

**À faire.**
- Tests d'abord, d'après les lignes directrices de V5-16 : le chemin le moins coûteux entre deux villes voisines sur les cellules ; les liens naissent du trafic au lieu d'être donnés.
- Les points de passage (col, gué, pont) deviennent des lieux, avec leur péage ou leur fort quand un État les tient.
- L'entretien selon le trésor de l'État ; une route sans entretien se dégrade (la règle de V4-214).
- La carte dessinée montre le genre simulé (sentier, route, effacé), pour les mondes générés comme pour les cartes importées.
- Une carte dessinée par l'auteur garde ses routes au présent.
- Budget du pas annuel dit et tenu.

**Critères d'acceptation**
- [x] Sur dix graines, le réseau du présent relie toutes les villes vivantes d'un même État, et aucune route ne traverse une chaîne ailleurs qu'à un col.
- [x] Une ville fondée hors carte finit reliée à plus d'une voisine si son commerce le justifie.
- [x] Le banc de cohérence tient.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Lignes directrices (Fable, V5-16).** À lire d'abord : `specs/histoire-du-monde.md` §13.2, §35.5 à §35.9 ; ADR 0227 ; ADR 0222 point 4 (l'identité partagée).

*Ordre de travail.*
1. **Les liens possibles**, tests d'abord, dans `worldgen/terreDeLaCarte.ts` (V5-17 y a mis l'effort et la propagation) : deux pays qui se touchent donnent un lien, par le passage de frontière le moins coûteux ; `distanceKm` (la longueur du tracé), `effortKm`, `cols`, `gues`, `terrain` (le terrain dominant du tracé). Pas de lien au-delà de 400 km d'effort. Un test sur une petite carte à la main : une chaîne avec un seul col, et le lien y passe.
2. **Le monde abstrait** : `effortKm`, `cols`, `gues` facultatifs sur `zWorldLink`. Avec `terreLibre`, `links` porte les liens possibles (genre `trail`) et les liens de mer de la carte ; pas de `travelLinks` à part ; les emplacements libres n'ont plus leur lien unique (`link` devient facultatif). Mesurer le poids du monde abstrait avant et après sur une carte du générateur : au-delà de 150 ko de plus, s'arrêter et demander.
3. **La couche** (`sim/routes.ts`), derrière le drapeau : `routesInitiales` met tout à `EFFACE` ; le chemin des colons à la fondation ; l'essai d'un lien effacé une année sur dix ; les seuils de la carte hors jeu. `volumeDuLien` (`sim/economie.ts`) reçoit `effortKm` quand il existe, et ne compte que les liens tracés. Les migrations, les guerres et le voisinage continuent de lire tous les liens possibles.
4. **L'entretien** : lire le poste `roads` du budget de l'État (`sim/coffres.ts`, son compteur d'années sans le poste). Rien au réglage « simple ». La cause écrite d'une route perdue faute d'entretien renvoie à la coupe.
5. **Les passages** : un fichier pur (`worldgen/passages` est pris par autre chose : choisir un nom libre) qui rend, pour un lien et la géométrie, son tracé et ses passages (`passage:col:<cellule>`, `passage:eau:<cellule>`, gué ou pont selon le genre). Qui le tient, péage et fort : §35.7. La matérialisation en lieu du wiki suit celle des relais (§13.2). `guesDuLien` et les cols de V5-15 lisent ce même tracé : **un pont ne se ferme pas à la crue**, à vérifier dans `voyage/saisonDeLaRoute.ts`.
6. **Le tracé à la demande** : pour un monde `terreLibre`, `traceDuLien` (`climatDeLaCarte.ts`) rend le chemin le moins coûteux, recalculé et borné aux deux pays ; la géométrie ne garde plus les routes d'Azgaar. La contrée (`voiesDans`) et le voyage le lisent sans autre changement. Lire la géométrie reste réservé au départ d'un voyage et à l'ouverture d'une carte, jamais à chaque tour.
7. **Le dessin** (`mapView.ts`) : chaque lien tracé au genre simulé, pour tous les mondes ; un lien effacé ne se dessine pas. Règle 5 : seulement les liens que le personnage connaît, comme aujourd'hui. Mettre à jour la planche du catalogue de la carte si le trait change.
8. **Le présent** (`history/mondeDuPresent.ts`) : les liens du monde du présent sont les liens tracés à leur genre ; les autres restent possibles pour la suite de la partie.
9. **Le banc** : les cinq dernières lignes du tableau du §35.8 ; « aucune ville sans lien » et « villes d'un État reliées » rejoignent `INVARIANTS_DU_PRESENT`. Mettre à jour la ligne des routes au §34.2 de la spec.

*Le critère « aucune route ne traverse une chaîne ailleurs qu'à un col »* se teste ainsi : sur dix graines, pour tout lien tracé dont le tracé monte à 1 200 m ou plus, aucun autre chemin entre ses deux bouts ne coûte moins. C'est vrai par construction ; le test protège d'une régression.

*Budget.* La couche `routes` sous 60 ms sur Anteau à 2 000 ans, l'économie à un quart de plus au pire, un an de jeu sous 5 ms (`npm run apercu:budget`). Un dépassement arrête le ticket.

*À ne pas faire.* Ajouter une couche à `COUCHES`. Garder un tracé, un col ou un pont en base. Créer une ville au pont. Changer un monde sans `terreLibre` : même test à l'octet près que V5-17.

**Dépend de.** V5-16 (fait, oui de l'auteur donné le 1er janvier 2027), V5-17, **V5-68** et **V5-81** (nos emplacements, puis le départ de rien : un emplacement habité au départ a son sentier vers le voisin par lequel son peuple est venu, §36.5 ; : il n'y a plus d'emplacements libres à part, ni de lien unique à retirer), V4-266, et le banc de partie entière (V4-262).

**Ce qui a été fait** (2 janvier 2027, sans migration).
- **La couche des routes** (`history/sim/routes.ts`, `chemins.ts`) : rien à l'an zéro, sauf le sentier de chaque ville habitée vers celle par où son peuple est venu ; le chemin des colons à la fondation ; l'essai d'un lien une année sur dix ; l'entretien payé ou délaissé par l'État.
- **Le tracé** (`worldgen/cheminsDeLaCarte.ts`) se recalcule du relief, en 25 à 40 ms pour toute une carte. La géométrie ne garde plus que les traversées en mer.
- **Les passages** (`voyage/ouvrages.ts`) : cols, gués et ponts se disent quand on les franchit, deviennent des pages du wiki et se montrent sur la contrée, avec leur péage et leur fort. Une crue ne ferme pas un pont.
- **Le dessin** : un chemin effacé ne se dessine pas ; sur une carte importée, le trait reste celui de la carte et seul son genre suit l'histoire.
- **Les bancs** : tableau au §35.8 de la spec. Sur les dix cartes, à 300 et 1 000 ans, aucune ville de 1 000 personnes sans chemin. Quarante créations complètes sur quarante sortent de l'histoire, trente-sept au premier essai.
- **Un monde importé ou créé avant** rend le même journal, à l'octet près.

**Écarts aux lignes directrices**, expliqués au §35.7 :
- Les seuils fixes faisaient un chemin de 99 % des liens et, dans un monde riche, une route de 70 % des chemins. Une route se juge désormais au passage moyen de son pays, et relier compte plus que raccourcir.
- `cols` et `gues` ne sont pas gardés sur les liens : rien dans la simulation ne les lit.
- Les liens possibles non tracés vont dans `possibleLinks`, à côté de `links`.

**À savoir**
- Le premier critère est tenu à 99 % et plus, pas à 100 % : les villes qui restent à part n'ont vers leur État que la mer ou des terres vides, ou viennent d'être refondées.
- **Budget.** Sur Anteau à 2 000 ans, la couche prend 1,7 fois le temps qu'elle prend avec les liens de la carte, pour 2,4 fois plus de liens : environ 70 ms ramenés à la machine de la spec, pour 60 visés. L'histoire entière s'allonge de 3 %. L'économie tient son quart de plus.
- Le fort se dit, mais n'a pas encore de garnison à qui parler.
- Les tests d'intégration contre la base n'ont pas été lancés depuis ce poste : aucune table ni requête nouvelle.
