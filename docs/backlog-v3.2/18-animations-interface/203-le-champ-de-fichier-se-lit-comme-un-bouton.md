# ☑ V3.2-203 — Le champ « Choisir un fichier » se lit comme un bouton · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Sur l'écran de nouvelle partie, « Choisir un fichier » (import d'une carte Azgaar) est le contrôle du navigateur sans style : on ne voit ni un bouton ni un champ (relevé de l'auteur, 7 décembre). Variante choisie sur esquisses : A, le bouton en pilule.

**À faire.**
- Une règle commune dans `app/globals.css` : le bouton du champ de fichier prend la forme du bouton secondaire de la charte, avec le contour ambre au survol (V3.2-202) ; le nom du fichier s'affiche à côté.
- Elle vaut pour tout champ de fichier visible ; ceux de l'app qui sont cachés derrière un vrai bouton ne changent pas.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le champ de fichier de la nouvelle partie montre un bouton en pilule, en sombre et en clair.
- [x] Au survol, son bouton prend le contour ambre ; désactivé, le curseur est interdit.

**Dépend de.** V3.2-202.

**Ce qui a été fait.** 7 décembre, fil « Améliorer les animations de l'interface » (esquisses : https://claude.ai/artifact/KMotgRccUe52PvyJPdzCfx). `input[type="file"]` en couche `base` et `::file-selector-button` dans `app/globals.css`. Vérifié dans l'app, champ injecté sur la page de connexion (navigateur sans tête).
