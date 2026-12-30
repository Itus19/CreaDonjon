# 0206 — Le savoir reste une trace : seize savoirs fermés, des porteurs, pas d'arbre

**Date :** 2026-12-30
**Statut :** proposée (V4-284). Prolonge les ADR 0199 et 0203.

## Contexte

Le moteur garde, par ville, des traces de crise ; onze sont des savoirs (famille `inventer`), avec un effet compté, une usure et un passage aux voisines. Rien ne dit qui tient un savoir, qui lit, ni par où passe un secret. La demande exclut tout arbre de technologies.

## Options

- **Un arbre de techniques** par peuple : fait monter le monde vers une époque ; écarté par l'auteur.
- **Un objet « savoir » gardé à part**, avec ses détenteurs : une structure de plus.
- **Allonger la liste des traces** (retenue) : cinq savoirs de plus, et le reste déduit.

## Décision

1. **Seize savoirs**, fermés : les onze existants et `shipwrights`, `fine_metal`, `writing`, `accounts`, `road_building`, ajoutés à la fin de `TRACES`. Un savoir n'entre que si une couche existante lit ce qu'il change.
2. **Chaque savoir exige** une denrée, une taille de ville ou un autre savoir ; sans cela il ne naît pas et se perd.
3. **Qui le tient** (`keeper`, six crans) et **qui lit** (`lettres`, quatre crans) se déduisent ; un savoir secret ne passe pas aux voisines.
4. **Un savoir naît d'un besoin** (une crise, l'existant) **ou d'une rencontre** (neuf porteurs fermés, chacun déclenché par un fait qui existe), avec un événement au journal.
5. **La perte a une cause** : l'usure, « il ne sert plus », le départ de ceux qui le tenaient, la mort de la ville. Une ruine en garde un.
6. **Le doublement de l'usure dans une ville dépeuplée** repose sur une thèse contestée : il vaut zéro en réglage `vivants`.
7. **Pas d'arbre** : le nombre moyen de savoirs par ville ne doit pas croître sur les derniers siècles ; c'est un critère du banc.
8. **La magie courante** : six usages fermés, lus par des couches existantes, tenus petits.
9. **Aucune couche nouvelle** ; réglage de monde `savoirs` (`simple` par défaut).

## Conséquences

- Huit traces au plus par ville : cinq savoirs de plus se disputent ces places. À mesurer au banc avant de relever la limite.
- Le personnage est un porteur comme un autre : il peut faire renaître un savoir, ou le sortir de chez qui le gardait.
- Le code : V4-343 à V4-345.
