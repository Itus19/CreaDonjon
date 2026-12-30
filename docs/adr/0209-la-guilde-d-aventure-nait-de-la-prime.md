# 0209 — La guilde d'aventure naît de la prime : une institution, un corps, un rang déduit

**Date :** 2026-12-30
**Statut :** proposée (V4-290). Prolonge les ADR 0201 et 0208.

## Contexte

L'auteur veut une guilde d'aventure (rangs de E à SS, tableaux de quêtes, compagnies, légendes), réglable à la création du monde. Les quêtes, le renom, les compagnons, les menaces et la réponse « prime » d'une ville existent ; aucune guilde, aucun rang, aucun tableau.

## Options

- **Poser la guilde à la création du monde**, d'après le réglage : simple, mais sans cause, sans histoire, et contraire à la règle du thème (tout naît de l'histoire).
- **Un générateur de quêtes de guilde** : des quêtes sans fin, mais hors du monde, et un second système à côté des quêtes existantes.
- **La faire naître de la prime** (retenue).

## Décision

1. **Une onzième institution de ville, `adventurers_hall`**, née d'une ville qui a payé deux primes en vingt ans ; **un genre de corps, `adventurers_guild`**, par la règle des corps (§3.5). Aucune couche nouvelle.
2. **Son statut par État se déduit** du régime : interdite, tenue, à charte, tolérée.
3. **Un réglage de monde, `guilde`, cinq crans** (`none` par défaut), qui borne ce que l'histoire peut faire naître et ne crée rien d'un coup.
4. **Le rang est déduit** des quêtes de guilde réussies, jamais gardé ; sept rangs en données, calés sur le facteur de puissance et les quatre paliers de D&D ; trois rangs à épreuve.
5. **Le tableau est une vue calculée** des faits du monde à portée ; douze genres fermés, chacun né d'un fait du moteur ; aucun générateur à part.
6. **D'autres compagnies prennent les quêtes** ; leur issue se calcule à l'échéance et s'écrit comme un fait.
7. **La compagnie** est un groupe gardé avec la partie ; trois compagnons au plus jouent leur tour.

## Conséquences

- Deux vérifications d'étape à créer (`band_broken`, `convoy_arrived`).
- L'effet de la maison sur la réponse `bounty` change l'histoire simulée : il attend le banc V4-262.
- Tous les chiffres sont des choix maison, à régler en partie réelle. Le temps par tour à quatre n'est pas mesuré.
- Le code : V4-352 à V4-355.
