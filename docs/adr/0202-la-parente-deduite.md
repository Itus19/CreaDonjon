# 0202 — La parenté : douze axes déduits des valeurs, qui précisent les usages

**Date :** 2026-12-30
**Statut :** proposée (V4-280). Prolonge les ADR 0199 et 0200.

## Contexte

V4-49 donne huit usages par ville, dont `couple` (un lien, plusieurs, libres). Le foyer calculé (V4-238) suppose partout un couple seul et un héritier aîné. Rien ne dit par qui passe le nom, qui hérite, où l'on vit, ni ce qui s'échange à l'union.

## Options

- **Des axes de mœurs de plus**, gardés par ville : interdit par les règles communes du thème (aucun axe nouveau), et cela grossit l'instantané.
- **Une parenté gardée par peuple**, qui bouge par événements : une structure de plus à faire converger.
- **Une parenté déduite** (retenue) : une lecture de plus des valeurs, de la forme de société, des terres et des classes, comme `usagesDeLIntime`.

## Décision

1. **La parenté d'une ville** est douze axes fermés (huit de parenté, quatre des âges de la vie), **déduits et jamais stockés** (`specs/societes.md` §4.2, §4.6).
2. **`unions` précise l'usage `couple`** et ne le remplace pas ; les autres usages de V4-49 sont lus, pas repris.
3. **Chaque axe a une table de conditions ordonnée**, sans tirage. La couche `moeurs` recalcule à chaque pas de dix ans et écrit la bascule au journal avec sa cause ; un seul axe change par ville et par pas.
4. **La loi peut contredire l'usage** : quatre lois de famille entrent au catalogue des lois de l'ADR 0200. L'écart est un fait de jeu ; une loi tenue trente ans l'emporte.
5. **Le trône et la maison parlent la même langue** : `primogeniture` est `eldest` ; qui peut régner suit la filiation à la fondation de l'État seulement.
6. **Le foyer calculé** reçoit la parenté en champ optionnel : absente, rien ne change.
7. **Un effet que la recherche discute vaut zéro** : la filiation, la résidence et l'autorité ne changent ni richesse ni stabilité.
8. **Aucune couche nouvelle**, rien dans l'instantané ; un réglage de monde `parente` (`simple` par défaut, le monde d'aujourd'hui).

## Conséquences

- Les parties en cours ne changent pas (réglage `simple`, champ absent).
- `heritierDe` devient une règle par ville : les querelles d'héritier de V4-239 deviennent, selon la ville, des querelles de partage.
- Les tables de conditions sont des choix maison, à régler au banc (V4-262).
- Le code : V4-328 à V4-331.
