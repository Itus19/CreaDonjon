# 0203 — Le régime de travail : par secteur, déduit, et le moteur répartit sans juger

**Date :** 2026-12-30
**Statut :** proposée (V4-281). Prolonge les ADR 0200 et 0202.

## Contexte

Le moteur connaît les formes de servitude, les guildes, les édits, la condition d'une personne et ses gages. Rien ne dit qui possède la terre et l'outil, ni sur quel lien on travaille quand on est libre. La part de richesse des possédants n'a pas de mesure.

## Options

- **Un régime par famille de denrées** (dix-sept) : trop fin, une ville ne change pas de régime entre le grain et les légumes.
- **Un régime par ville** : trop gros, la mine du prince et l'atelier de la guilde coexistent.
- **Un régime par secteur** (retenue) : cinq secteurs fermés, chaque famille dans un seul.

## Décision

1. **Cinq secteurs** (`land`, `wilds`, `mines`, `workshops`, `trade`) et, pour chacun, quatre axes fermés **déduits et jamais stockés** : `owner`, `bond`, `wage_setter`, `entry` (`specs/societes.md` §5.2, §5.7).
2. **`bonded` renvoie aux formes de servitude existantes** et n'en nomme aucune.
3. **La part des possédants** se déduit du régime de chaque secteur ; rien ne dérive seul : un lien change par une cause écrite (`labour_shift`), un secteur par ville et par pas.
4. **Les portes du secours** (six, fermées) retardent la pression de la condition ; un revenu pour tous est la porte `dole` ouverte à toute la cité, et tient tant qu'une rente le paie.
5. **Le moteur répartit, il ne juge pas** : aucun régime n'est plus productif ; un effet que la recherche discute vaut zéro (guildes et richesse, salaire plafonné, revenu garanti, communs et épuisement).
6. **Deux lois** de plus au catalogue de l'ADR 0200 : `wage_cap`, `enclosure`.
7. **Le crédit entre les gens** réutilise les quatre créanciers et la dette de `condition.ts` ; l'intérêt est une table, jamais un nombre libre.
8. **Aucune couche nouvelle**, rien dans l'instantané ; un réglage de monde `travail` (`simple` par défaut).

## Conséquences

- En réglage `vivant`, l'effet `richesse` des deux guildes de `societe.ts` vaut 1 : c'est un changement de nombre existant, validé par l'auteur le 30 décembre.
- Les gages de V4-97 varient d'une ville à l'autre (±30 %).
- Le code : V4-332 à V4-335.
