# 0150 — Les prix suivent la rareté des denrées, par familles ; les États peuvent les régler

**Date :** 2026-12-09
**Statut :** acceptée sur son grain par l'auteur le 9 décembre 2026 (familles, plus quelques denrées nommées ; V4-82) ; prolonge V3.2-190 (économie de l'histoire) et se coordonne avec V4-40, V4-47 et V4-48.

## Contexte

L'auteur demande si la simulation porte une économie où une denrée est rare ici et commune là, et où un État règle des prix (9 décembre 2026). Aujourd'hui la richesse, le commerce et le trésor sont simulés par ville et par État (`sim/economie.ts`), et les prix du jeu ne bougent que par rubrique, avec la famine et la guerre (`history/present.ts`).

## Options

- **A — Un marché par objet**, avec stocks et équilibre. Refusé : lourd, et peu visible à hauteur de personnage.
- **B — Des familles de denrées, une abondance calculée en cinq niveaux, un facteur de prix borné.** Retenu.
- **C — Garder les seuls multiplicateurs de crise.** Refusé : aucune géographie des prix.

## Décision

1. Une **liste fermée de familles de denrées** ; chaque objet des règles appartient à une famille. **Quelques denrées nommées** (sel, épice rare, vin réputé…) ont leur propre ligne quand l'auteur le décide.
2. **L'abondance d'une famille dans une ville se recalcule** (production du milieu, besoin, apports des routes, présent de l'histoire) ; rien n'est stocké (règle 16). Les familles sauvages lisent les réserves de la nature (ADR 0149).
3. **Le prix d'un objet = son prix de base des règles × le facteur de sa famille dans ce lieu**, borné de 0,5 à 3 ; les prix de base ne changent jamais (règles 8 et 18).
4. **Un État peut régler une famille** par une politique d'une liste fermée (prix fixé, monopole, taxe, interdit, réquisition), choisie d'après son régime, son trésor et la crise, avec sa cause au journal.
4 bis. **Les objets magiques ont un marché de connaisseurs**, comme l'art : pas de prix affiché, une estimation tirée des règles, connue de quelques personnes par monde ; le prix suit la légende et la rivalité, pas l'abondance. Une ville qui touche une terre à forte empreinte magique peut produire une denrée nommée altérée (ADR 0149).
5. Les biens d'Azgaar affinent la production quand la carte en porte ; aucune carte n'est supposée.

## Conséquences

- Le commerce du personnage (acheter ici, vendre là-bas) devient possible.
- Une table maison à faire relire : la famille de chaque objet et la production par biome.
- Le marché noir et les peines dépendent de V4-47 ; le niveau général des prix, de V4-48.
- Détail : `specs/economie-des-denrees.md`.
