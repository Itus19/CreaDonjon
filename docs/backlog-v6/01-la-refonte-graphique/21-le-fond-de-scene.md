# ☐ V6-21 — Le fond de scène : l'image du lieu derrière le récit · `M` · sans modèle IA · Modèle conseillé : Fable (lignes directrices), puis Sonnet

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Demande de l'auteur** (31 décembre 2026). À terme, le fond de l'écran de jeu est une image tirée de la description du lieu où se trouve le personnage, et elle change quand l'action change de lieu. Le texte doit rester lisible dans toutes les situations.

**Objectif.** Écrire la règle d'affichage du fond de scène pour la direction retenue (« le récit au centre »), puis la coder une fois. L'image vient du générateur d'images (`docs/audit/2026-12-30-generateur-d-images.md`, V4-367 à V4-372) ou du wiki ; ce ticket ne fabrique aucune image.

**Ce que la maquette a montré** (maquette jouable du solo, Réglages › Fond de scène, avec cinq images d'essai du générateur).
- **L'image brute rend le récit illisible** dès qu'elle est claire (marché au soleil, allée d'automne). Une ombre portée sous le texte ne suffit pas.
- **Trois couches suffisent** : un flou léger (6 px), un voile sombre dont la force suit la clarté de l'image, et une bande plus sombre sous la colonne du récit, aux bords fondus. Les volets et la fiche gardent leur propre fond presque opaque.
- **Le flou sert aussi la netteté** : les images du générateur font 768 × 512 et sont étirées jusqu'à 2,5 fois sur un grand écran. Floutées, cela ne se voit pas.
- **L'arrivée dans un lieu** : l'image paraît nette deux secondes, puis se voile. Un bouton « Voir le lieu » efface l'interface le temps d'un clic.

**À faire.**
- La règle, dans `docs/CHARTE-UI.md` : les trois couches, leurs valeurs, le fondu de 1,4 s entre deux lieux, l'arrivée, « Voir le lieu ».
- **Le voile se calcule, il ne se devine pas.** La clarté moyenne de l'image est mesurée une fois, à l'enregistrement, et rangée avec elle. Le voile vise un contraste d'au moins 7:1 pour le récit sur la partie la plus claire de la colonne de lecture. Un test le vérifie sur une image blanche, une image noire et une image très contrastée.
- **En attendant l'image** (elle se fabrique après le récit, en 6 à 15 secondes) : le fond du lieu parent (quartier, ville), sinon un dégradé tiré du biome, de l'heure et de la météo. L'image arrive en fondu, jamais d'un coup.
- **Les modes clairs** : le voile devient clair, et le récit sombre. À essayer, ce cas n'a pas été maquetté.
- **Le contraste élevé et « réduire les animations »** : pas d'image dans le premier cas, pas de fondu ni d'arrivée dans le second.
- **Un réglage** : image, image très voilée, aucune image.
- Ce que l'interface demande au générateur, à reporter dans V4-367 : un format paysage 3:2, pas de sujet important au centre ni en bas à droite (le récit et la fiche les couvrent), la clarté moyenne rangée avec l'image, une seule image par lieu, teintée par le code selon l'heure et la météo plutôt que refaite.

**Critères d'acceptation**
- [ ] Le récit atteint 7:1 sur les trois images d'essai extrêmes.
- [ ] Changer de lieu change le fond en fondu ; sans image, le repli s'affiche.
- [ ] Essayé dans les quatre modes de couleur, en contraste élevé, et à 390, 820 et 1 600 px.

**Dépend de.** V6-3 (fondations), V6-8 (le solo codé). Les images elles-mêmes : V4-369 et V4-372.
