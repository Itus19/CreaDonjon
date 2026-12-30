# 0201 — Les pactes et les corps : deux objets gardés pour tout ce qui dépasse un État

**Date :** 2026-12-30
**Statut :** proposée (V4-278). Prolonge l'ADR 0200.

## Contexte

Entre deux États, le moteur ne connaît qu'une relation chiffrée : au-dessus de 0,6 ils sont alliés, sans pacte nommé ni durée. Les institutions vivent par ville. L'approvisionnement entre villes se fait seul, sans que personne demande ni refuse.

## Options

- **Étendre la relation chiffrée** (plus de seuils) : rien n'a de nom, donc rien à raconter ni à rompre.
- **Un objet par genre** (alliance, ligue, Église, congrès…) : une dizaine de structures gardées.
- **Deux objets** (retenue) : le pacte et le corps ; une ligue est les deux à la fois.

## Décision

1. **Un pacte** est gardé : genre (quinze, fermés), membres, année, cause, clause, fin prévue. La tutelle, le tribut et le mariage d'alliance qui existent entrent au catalogue sans changer.
2. **Un corps** est gardé comme une bande : genre, siège, maisons, année, cause, force, graine. C'est un groupe au sens de l'ADR 0200.
3. **Une institution devient un corps** quand elle est forte dans trois villes de deux États depuis vingt ans.
4. **Un pacte naît d'une condition**, jamais d'un tirage seul, et finit par une cause écrite. Le seuil d'alliance de 0,6 disparaît pour les États liés par un pacte.
5. **L'accord d'approvisionnement** est un pacte qui porte une route : l'abondance le lit tant que chaque lien est ouvert, et sa rupture vide l'étal avec une raison dite.
6. **Rompre un pacte** laisse une marque de parjure, portée par tous les voisins pendant trente ans.
7. **Aucune couche nouvelle** ; quarante-huit pactes et vingt-quatre corps au plus par monde.

## Conséquences

- Environ 2 ko de plus par monde. Aucune migration : champs facultatifs.
- Un réglage du monde, `diplomatie` (simple par défaut, vivante).
- Tant que la convergence existe, les pactes du présent rejoignent la diplomatie de la carte dans les dix dernières années.
- Tous les effets sont des choix maison nommés : les références (Walt, Axelrod, Keohane, Ostrom) sont de mémoire.
