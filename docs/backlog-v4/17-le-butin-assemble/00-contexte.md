# Backlog V4 — 17. Le butin assemblé

Demande de l'auteur (31 décembre 2026, fil « Concevoir mes règles sans classes ») : « une création procédurale, émergente, d'objets, d'armes, d'artefacts, avec des niveaux de rareté un peu à la Diablo, ou à la Path of Exile, quelque chose qui soit hyper riche », pour le solo et pour ses règles personnelles.

**Hors du chemin critique.** L'auteur a validé la conception et répondu aux décisions le 31 décembre (`specs/butin-procedural.md` §16) ; l'harmonisation est un réglage de début de partie, porté par V5-51. Document de conception : https://claude.ai/artifact/6N4jj1U6YMy3ShnLzNX8md. Décision : ADR 0218 (acceptée).

## Les principes

- **Un objet est assemblé** : une base, une matière, une facture, des propriétés, une provenance. La ligne du sac garde la recette ; tout le reste se recalcule (règle 16).
- **La rareté se calcule** : la somme des poids des propriétés, sur l'échelle des raretés que l'app emploie déjà.
- **La variété, pas l'inflation** : les bonus chiffrés restent petits, la richesse vient des propriétés, de leurs conditions et de l'histoire de l'objet.
- **Jamais calé sur le personnage** : le niveau d'un objet est celui de qui l'a fait. Personne ne lâche ce qu'il ne portait pas.
- **Une seule grammaire** pour trouver, fabriquer, commander, enchanter et éveiller.
- **Le moteur décide, à graine fixe** ; l'IA ne nomme ni ne chiffre rien (règles 8 et 9, ADR 0148).

## Les briques et leur chaîne

```
histoire du monde ─▶ provenance ─▶ tirage ─▶ recette sur la ligne du sac ─▶ fiche, marché, atelier
 (denrées, savoirs,   (V4-403)    (V4-404)   (V4-401, V4-402)               (V4-406 à 409)
  magie, fois)                                      │
                                                    └─▶ faits, nom, éveil (V4-405, V4-410, V4-411)
```

## Ordre

1. **L'objet assemblé** : V4-401, puis V4-402 (avec le banc de calibrage contre le SRD), V4-403, V4-404, V4-405 ; l'écran V4-406 dès que 401 et 402 sont là.
2. **Les gestes** : V4-407, V4-408, V4-409, et les gemmes (V4-430).
3. **L'émergence** : V4-410, puis V4-411.
4. **Avec les règles sans classes** (backlog V5, thème 4) : V4-412 ; V5-51 (ancien V4-413) y a déménagé.

Les étapes 1 à 3 marchent aussi avec les règles de D&D 2024, par le réglage de partie de V4-404.

## Contenu de règles

Les tables (matières, traits, propriétés, défauts) sont écrites par nous, sans texte d'un manuel, et livrées dans `data/butin/`, comme `data/nature/`. Ce que l'auteur y ajoute de sa main vit en base, dans son ruleset personnel, jamais dans Git.
