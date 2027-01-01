# 0233 — Partir de rien : dans un monde généré, les peuples, les États et les fois naissent de la terre

**Date :** 2027-01-01
**Statut :** acceptée (choix de l'auteur du 1er janvier 2027, fil de V5-16). Lève l'option B de l'ADR 0214, laissée pour plus tard ; suite de l'ADR 0227.

## Contexte

L'ADR 0214 a libéré le présent d'un monde généré, mais son histoire part encore des peuples, des États et des religions que le générateur d'Azgaar avait placés. L'ADR 0227 (option B) a rendu à notre moteur les emplacements des villes, leur taille et les routes. L'auteur veut une émergence entière : rien de la société ne doit venir de la carte.

## Options

- **Garder le départ de la carte** : réglé au banc, mais trois choses de société restent empruntées.
- **Partir d'une ville par peuple**, sans rien avant : un monde vide pour une histoire de 300 ans.
- **Des berceaux, puis un peuplement d'avant la chronique.** Retenue.

## Décision

1. **La carte générée ne donne plus que la terre et les bases de noms** (`specs/histoire-du-monde.md` §36.1).
2. **Les peuples naissent à des berceaux** choisis sans hasard parmi nos emplacements (bonne terre, loin les uns des autres) ; la terre de chacun sort d'une propagation par l'effort (§36.2).
3. **Un peuplement d'avant la chronique**, en forme fermée et sans événement : les emplacements à moins de 400 km d'effort d'un berceau sont habités au départ, d'autant plus pleins qu'ils en sont proches (§36.4). Ce n'est pas une couche et cela ne se simule pas.
4. **Aucun État, aucune guerre datée, aucune foi organisée au départ** : une foi populaire par peuple ; les États naissent par la règle des États du passé, les autres fois par les courants.
5. **Ce qui choisit** : le berceau porté par chaque peuple du monde abstrait (`cradleSiteId`). Sans lui, le départ d'aujourd'hui, à l'octet près. Une carte importée garde sa société.
6. Le garde-fou de l'ADR 0214 tient : au troisième échec, le monde est livré avec la société de la carte générée.

## Conséquences

- Les histoires des mondes générés changent dès leur première année. Aucun monde existant ne change.
- Deux invariants du banc qui comparaient à la carte sont remplacés (§36.6).
- La copie embarquée d'Azgaar ne sert plus qu'à dessiner la terre : c'est ce qu'il faudrait remplacer si l'on écrivait un jour notre propre relief, et rien d'autre.
- Un ticket de plus, V5-81, après V5-68.
