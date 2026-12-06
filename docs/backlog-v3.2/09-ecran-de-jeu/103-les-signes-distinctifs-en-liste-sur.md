# ☑ V3.2-103 — Les signes distinctifs, en liste sur la fiche · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur (28 novembre) : une liste des signes distinctifs sur la fiche (un tatouage, une cicatrice, une marque de naissance), avec pour chacun s'il est visible ou caché, et comment (« sous un bandage »).
- Aujourd'hui (V3.2-81), un signe dissimulé est un paragraphe de description marqué « Dissimulé · DD » : on ne le voit qu'en lisant toute la description.
- La liste se tire de ces paragraphes, sans donnée nouvelle : chaque paragraphe dissimulé (ou révélé) devient une ligne, avec son état, son DD pour qui a le droit de le voir, et ce qui le cache. Le geste « je cache mon tatouage sous un bandage » et « je l'enlève » mettent la ligne à jour.
- Côté joueur, la liste du personnage joué montre tout ; celle d'un PNJ ne montre que ce qui a été découvert (même filtrage que V3.2-81, côté serveur, règle 5).

**Critères d'acceptation**
- [x] Un tatouage caché sous un bandage apparaît dans la liste du personnage avec « caché, sous un bandage » ; un PNJ qui ne l'a pas découvert ne le voit pas (tests du noyau ; « ce qui cache » et la marque de signe révélé sont deux champs facultatifs du paragraphe, `under` et `distinctive`, sans migration).
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.
