# ☑ V3.2-153 — Des planches du catalogue qu'on lit par section · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Une mise à jour de planche coûte 43 000 à 147 000 jetons même à Haiku, parce que la planche est un seul fichier HTML de 100 à 345 Ko (`OutilsMJ.dc.html`).

- Étudier d'abord comment l'aperçu du catalogue assemble les planches (`docs/catalogue/README.md`, `canvas.json`) ; proposer à l'auteur le découpage (un fichier par section, ou un sommaire avec ancres et une consigne d'édition par section) avant de déplacer quoi que ce soit.
- Le skill `deleguer` dit comment briefer une planche : le fichier de la section, jamais la planche entière.

**Critères d'acceptation**
- [x] Aucune planche ne dépasse 60 Ko, ou chaque section se trouve par une recherche et se modifie sans lire le fichier entier.
- [x] L'aperçu du catalogue s'affiche comme avant.

**Dépend de.** Choix de l'auteur sur le découpage.

**Ce qui a été fait.** 6 décembre, PR #138. L'auteur a choisi le sommaire (carte du fil, option A, plutôt que couper les planches ou un fichier par section). `scripts/catalogue/sommaire.mjs` écrit `docs/catalogue/SOMMAIRE.md` (125 sections de 10 planches : identifiant, titre, composant, taille ; la plus grosse fait une trentaine de Ko) et affiche une seule section avec ses numéros de ligne (`npm run catalogue:section -- Solo jauges`). Les planches elles-mêmes ne changent pas : le sommaire vit à côté, plutôt qu'en commentaire dans la planche, pour ne rien risquer au rendu du canevas et n'avoir rien à republier. Consignes à jour : `CHARTE-UI.md` §9, `docs/catalogue/README.md`, règle `interface`, fiches `aide-haiku` et `dev-sonnet`, skill `deleguer`.
