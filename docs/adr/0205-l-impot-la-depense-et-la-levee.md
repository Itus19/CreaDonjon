# 0205 — L'impôt, la dépense et la levée : déduits du régime, sans toucher aux comptes

**Date :** 2026-12-30
**Statut :** proposée (V4-283). Prolonge les ADR 0200 et 0203.

## Contexte

Le moteur tient un trésor en années de recette, une dette, une monnaie, et un coût d'armée fixe (0,6 en paix, 1,15 en guerre). La recette n'a pas d'assiette, le surplus s'entasse, et la force d'un État ne dépend pas de qui se bat. Des traces (greniers, quarantaine) ne coûtent rien et ne s'éteignent jamais faute d'argent.

## Options

- **Un budget gardé par État** (taux, postes, effectifs) : des curseurs que personne ne règle, et une structure de plus à faire converger.
- **Ne rien faire** : l'impôt reste un nombre sans payeur.
- **Tout déduire du régime gardé** (retenue) : cinq axes fermés par État, et un ordre de priorité des postes lu sur qui a voix.

## Décision

1. **Le régime fiscal** : `base`, `form`, `collector`, déduits. Chaque assiette pèse sur des groupes nommés (table des lois de l'ADR 0200) ; qui perçoit change le rendement et le tort, pas l'unité des comptes.
2. **Huit postes de dépense**, à 0,1 année de recette chacun, financés sur le surplus dans l'ordre que veulent les groupes qui ont voix. Un poste coupé est un acquis retiré.
3. **Une trace qu'un pouvoir rend** (greniers, quarantaine, médecine) s'éteint après dix ans sans son poste.
4. **Le régime des armes** : `levy` (huit façons) et `command` (cinq), déduits. Chaque levée a son coût, son facteur de force, à qui elle obéit, et ce qu'elle fait au régime. Les constantes actuelles restent celles de `paid`.
5. **Le coup de force** est une issue de la contestation dont l'armée est l'auteur ; il n'y a pas d'événement nouveau.
6. **L'impôt n'a pas d'effet par nature** sur la richesse (Laffer, multiplicateur : écartés). Il agit par le tort et par ce que la dépense rend.
7. **Le soin** : cinq portes déduites par ville, prix en jours de train de vie.
8. **Aucune couche nouvelle**, rien dans l'instantané ; réglage de monde `finances` (`simple` par défaut, les comptes d'aujourd'hui à l'octet).

## Conséquences

- En réglage `vivantes`, le trésor s'emplit moins vite : à mesurer au banc sur dix graines avant tout réglage.
- Le consentement à l'impôt reste porté par l'ADR 0200 ; cette décision en fixe les entrées (trésor vide, rente, riches sans voix).
- Le code : V4-340 à V4-342.

## Précision (V4-341, 30 décembre 2026)

Le point 8 disait « rien dans l'instantané ». Le code garde pourtant, par État, ce que le pouvoir a décidé (assiette, percepteur, levée, ordre des postes, années de coupe et de solde due), et les gens réfugiés depuis moins de dix ans. Deux raisons : « dix ans sans le poste » et « deux ans sans solde » sont une mémoire que rien d'autre ne porte ; et relire l'impôt et l'armée chaque année coûtait trop. Ce sont des décisions datées, revues tous les dix ans, pas une valeur dérivée mise en cache (règle 16). Le champ est optionnel : pas de migration, et une partie d'avant se relit telle quelle.
