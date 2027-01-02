# L'hérédité des traits physiques, de la fiche au portrait (2 janvier 2027)

Demande de l'auteur (1er janvier 2027, fil « Vérifier l'hérédité des traits physiques ») : l'app simule-t-elle bien des physiques différents, et reconnaît-on un air de famille entre personnes parentes ? Et comment le rendre visible dans les images du monde (thème `docs/backlog-v5/05-les-images-du-monde/`) ?

## 1. Ce qui existe

Thème 06 du V4 (V4-31 à V4-34), code dans `src/core/worldgen/traits.ts`, `especes.ts` et `src/server/services/traitsDeFamille.ts`. Le moteur tire les traits à graine fixe, l'IA n'en écrit que le portrait, et un portrait qui change la couleur des cheveux ou des yeux est refusé. Cinq traits se transmettent : stature, carrure, teint, cheveux, yeux. Un enfant prend chacun chez un parent (80 %), une valeur voisine (12 %) ou dans la répartition de sa ville (8 %).

Ce n'est pas de la génétique (ni dominance, ni gène caché) : c'est le choix de l'auteur du 8 décembre, et rien dans cette mesure ne demande d'en changer.

## 2. Ce que donne la mesure

1 500 familles de trois générations, 40 mondes, dans une ville à deux peuples (70 et 30 %). « Reconnaître » : désigner la bonne personne parmi dix (elle et neuf personnes de la même ville) en comptant les traits communs ; au hasard, 10 %.

| Lien | Traits communs sur cinq | Reconnaître |
|---|---|---|
| Deux inconnus de la même ville | 1,3 | 10 % |
| Parent et enfant | 2,7 | 47 % |
| Fratrie, parents connus | 2,3 | 38 % |
| Grand-parent | 1,8 | 23 % |
| **Fratrie reliée par `sibling_of` seul** | **1,3** | **10 %** |

- **La variété existe** : 550 à 740 combinaisons des cinq traits pour mille personnes d'une même ville, 130 à 150 pour teint, cheveux et yeux.
- **L'air de famille se perd** : dans près d'un cas sur deux, l'enfant ne se distingue pas d'une personne au hasard de la ville.

## 3. Les quatre trous

1. **Aucun trait de visage.** Ni forme du visage, ni nez, ni mâchoire, ni pommettes, ni bouche, ni texture des cheveux. Les taches de rousseur, la fossette, les sourcils épais existent, mais parmi les signes propres à la personne : ils ne se transmettent pas, à côté des cicatrices.
2. **L'hérédité ne marche que du parent vers l'enfant.** Le code ne lit que `parent_of`, et ne regarde que l'ascendance. Une sœur reliée par `sibling_of`, ou un parent rencontré **après** son enfant, tire ses traits dans la ville, sans ressemblance. C'est le cas ordinaire en jeu : on rencontre quelqu'un, puis ses proches (`testimony.ts`, `intrigues.ts`, parenté calculée de `core/family`).
3. **La ressemblance se tait pour ces proches.** Leurs liens s'écrivent réservés au MJ ; `airsDeFamille` ne lit que les liens visibles. C'est juste pour une filiation secrète, trop prudent quand le nom de la page dit déjà « le fils de Bran ».
4. **Le genre n'est pas un trait.** La parenté calculée en tire un, mais la page d'un PNJ ne le garde pas. Une consigne d'image a besoin du genre et de l'âge avant tout le reste (étude des images, §7 et §9).

## 4. Ce que donneraient des traits de visage

Prototype jeté après mesure : sept traits de plus (forme du visage, nez, mâchoire, sourcils, bouche, texture des cheveux, marque de famille), mêmes poids d'hérédité.

| Lien | Aujourd'hui | Avec le visage | Et un aïeul qui ressort (12 % chez un grand-parent, au lieu d'une valeur voisine) |
|---|---|---|---|
| Parent et enfant | 47 % | 73 % | 76 % |
| Fratrie | 38 % | 59 % | 62 % |
| Grand-parent | 23 % | 32 % | 37 % |

## 5. Dans les images

Deux familles peintes avec le modèle retenu par l'étude (SDXL Turbo, 4 passes, portrait 512×512, 6 à 8 secondes). Planches `famille-rousse.jpg` et `famille-brune.jpg`, consignes dans `essai-des-familles.py` (fichiers du projet, `heredite-des-traits/`).

| Façon | Ce qu'on voit |
|---|---|
| Cinq traits d'aujourd'hui | Même couleur de cheveux et de teint, mais des visages sans lien |
| Traits de visage en plus | Les boucles et les taches de rousseur passent de la mère à la fille ; le nez et la mâchoire se voient peu |
| Visage et graine du parent | Gain faible : même cadrage, visage qui change |
| **Repeindre à partir du portrait du parent** | **L'air de famille saute aux yeux** : même ossature, même regard, avec l'âge et les cheveux de l'enfant |

- Repeindre ne coûte pas plus de temps (6 à 8 secondes) ni d'autre modèle : c'est le même, lancé avec une image de départ.
- À 60 % de changement, le parent l'emporte trop : un fils perd le teint et les cheveux hérités de sa mère. **75 %** tient mieux les deux.
- L'image garde aussi la pose, la lumière et une partie de la tenue du parent.
- **Limites** : quatre enfants seulement, tous humains, peints d'après le parent du même genre, en portrait. À essayer : buste, pied, autres espèces, parent de l'autre genre. « Green eyes » verdit aussi le fond et la peau ; la peau très foncée sort trop claire.

## 6. La suite

- **V5-82** : des traits de visage qui se transmettent, un aïeul qui ressort, le genre gardé sur la page.
- **V5-83** : la ressemblance dans tous les sens (fratrie, parent rencontré après l'enfant), et dite quand le lien est connu.
- **V5-84** : le portrait d'un proche se peint à partir de celui de sa famille.
