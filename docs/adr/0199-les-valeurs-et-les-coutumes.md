# 0199 — Les valeurs et les coutumes : trois étages, une seule liste d'axes

**Date :** 2026-12-30
**Statut :** proposée (V4-269). Prolonge les mœurs (V4-35) et l'intime (V4-49) ; crée `specs/societes.md`.

## Contexte

L'auteur veut des sociétés qui se singularisent d'elles-mêmes, au plus près de Dwarf Fortress, en gardant ce que nous avons en plus : l'intime, la nudité, la sexualité (30 décembre 2026). Aujourd'hui une ville a dix axes qui dérivent, huit usages de l'intime en mots, et une loi de neuf délits ; la pudeur est un mot à trois crans que rien ne montre. Les sept conceptions du thème 14 décrivent toutes ce qu'est un peuple, et risquent de poser chacune son vocabulaire.

## Options

- **Un système de coutumes à part**, tiré par peuple : rapide, mais des coutumes sans cause, et un quatrième vocabulaire à côté des mœurs, des usages et de la loi.
- **Les coutumes gardées et dérivant elles-mêmes** (une cinquantaine de crans par ville) : le poids du résumé, déjà trois fois sa cible, doublerait.
- **Trois étages, dont un seul est gardé** (retenue) : des valeurs qui dérivent ; des coutumes déduites des valeurs ; des formes culturelles tirées une fois ou déduites.

## Décision

1. **Une seule liste de valeurs par ville**, `VALEURS`, vingt-huit axes : les six mœurs et les quatre axes de l'intime à leur rang, puis dix-huit nouveaux. On ajoute à la fin, on ne retire jamais. Les trois tableaux gardés restent où ils sont ; `valeursDe(ville)` est la seule lecture.
2. **Seules les valeurs dérivent et sont gardées.** Jugements, coutumes, tenue, fêtes, arts, rites, portraits et fiche de singularité se recalculent (règle 16).
3. **Un jugement à sept crans** par pratique (dû, admis, affaire privée, mal vu, mis au ban, puni, impensable), calculé comme `loiDeLaVille`. « Puni » passe toujours par la loi de V4-47 : une seule source de peine. Une pratique que la loi ou les usages de l'intime jugent déjà se lit chez eux, sans second calcul.
4. **Une liste fermée de pratiques** (cinquante, plus les huit usages), et cinq délits de coutume ajoutés à la fin de `DELITS`.
5. **Les formes culturelles** (motifs, tenue, fêtes datées, arts, rites, rite d'hospitalité) sont tirées par peuple à graine fixe ou déduites de la ville.
6. **Les portraits** (« naturiste », « ascète »…) sont des noms déduits de seuils, jamais gardés, jamais porteurs d'un effet propre.
7. **C'est une extension de la couche `moeurs`**, pas une couche nouvelle (gel de V4-261) : mêmes mouvements, sa propre graine, un pas de dix ans.
8. **Les garde-fous de V4-49 valent pour tout** : adultes seulement, un plancher d'âge qui ne dérive pas, et les réglages de contenu coupent la mise en scène, jamais les faits.
9. **`specs/societes.md` devient la spec des blocs B à E du thème**, avec un glossaire commun que les conceptions suivantes complètent et ne contredisent pas.

## Conséquences

- Aucune migration : un tableau facultatif de plus dans l'instantané, le résumé et le bloc « Ville ». Un monde plus ancien se comporte comme avant tant qu'il n'a pas ses valeurs.
- Poids estimé : 12 ko de plus dans le résumé (valeurs par État, écarts par ville), autant dans l'instantané avant compression ; 330 ms de plus sur toute l'histoire. À mesurer par V4-270.
- Deux réglages du monde, dont le défaut redonne le monde d'aujourd'hui : `coutumes` (discrètes, vivantes) et `langues` (simples, par peuple).
- Le personnage a une *tenue*, déduite de son équipement et d'un choix ; le moteur ne juge que les manquements qu'il sait sans IA.
- Les trois listes (valeurs, pratiques, portraits) attendent la validation de l'auteur ; V4-270 ne commence pas avant, ni avant le banc de V4-262.
