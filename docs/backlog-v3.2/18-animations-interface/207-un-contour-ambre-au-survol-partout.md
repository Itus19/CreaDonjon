# ☑ V3.2-207 — Un contour ambre au survol, sur tout ce qui se clique · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Après V3.2-175, l'auteur a constaté sur l'accueil (7 décembre) que les cartes de monde, « Nouveau monde » et les lignes du rail ne changeaient presque pas au survol : le relief ne visait que les boutons en pilule, et son ombre se voit mal sur fond sombre. Sur esquisses, il a choisi la variante B (contour ambre) et de la mettre partout, à la place du relief.

**À faire.**
- `app/globals.css` : remplacer le relief par un contour ambre (bord et anneau de 1 px) sur les boutons et liens en pilule et les cartes cliquables (`rounded-lg`, `rounded-xl`) ; une barre ambre à gauche des lignes du rail (`ligne-rail`, posée dans `CLASSE_LIGNE`).
- Les éléments de menu, de liste et les onglets (`menuitem`, `option`, `tab`) gardent leur changement de fond.
- Charte §4 et planche « Contrôles » à jour.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur l'accueil, survoler une carte de monde, « Nouveau monde », « Reprendre » ou une ligne du rail montre l'ambre, en sombre et en clair.
- [x] Un élément de menu ne prend pas de contour ambre.
- [x] Un bouton désactivé ne change pas.

**Dépend de.** V3.2-175.

**Ce qui a été fait.** 7 décembre (esquisses : https://claude.ai/artifact/KMotgRccUe52PvyJPdzCfx). `app/globals.css` : contour ambre (bord et anneau de 1 px) sur les pilules et les cartes `rounded-lg`/`rounded-xl` ; pour une pilule ou un bouton plein (accent, danger), l'anneau se détache par un liseré de la couleur du fond, sinon l'ambre se fondrait dans l'ambre ; barre ambre à gauche des lignes du rail (`ligne-rail` dans `CLASSE_LIGNE`). Vérifié dans l'app (connexion, éléments injectés) : carte, ligne du rail, pilule pleine ; un `menuitem` ne change pas. Le premier critère (l'accueil connecté) reste à voir par l'auteur.
