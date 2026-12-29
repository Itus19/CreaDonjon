# ☑ V4-249 — L'accueil suit la fenêtre, et la zone qui défile ne coupe plus rien · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'accueil garde sa lisibilité à toute taille de fenêtre, sans trou, et ni l'ascenseur ni le contour du survol ne sont plus coupés ou collés.

**À faire.**
- Une classe commune pour toute zone qui défile (ADR 0192).
- L'accueil range ses colonnes selon la place qu'il a ; une case ou un groupe vide ne prend pas de place.
- Un test compte les zones qui défilent sans cette classe : le nombre ne peut que baisser.

**Critères d'acceptation**
- [x] À 1400 × 860 sans séance ni « Reprendre » : aucun trou, les listes et le détail montent jusqu'en haut.
- [x] De 700 à 1920 px de large et dès 480 px de haut : ni débordement de la page, ni détail relégué sous les listes.
- [x] Au survol, le contour d'une carte et d'un bouton est entier ; l'ascenseur est à 6 px des cartes.
- [x] Le téléphone garde ses onglets et sa feuille du bas.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- `.zone-defilante` dans `app/globals.css`, employée par l'accueil, Compte et Administration ; `lib/zonesDefilantes.test.ts`.
- `HomeScreen.tsx` : trois dispositions selon la largeur du contenu, rail déduit. Sous 640 px, les onglets et la feuille du bas du téléphone (`useZoneEtroite`) ; ensuite les listes à gauche et le détail à droite ; à partir de 1024 px, une colonne par groupe. Fenêtre de moins de 640 px de haut : les cases du haut se tassent.
- `colonnesMondes` (`lib/ui/accueil.ts`) : « En solo » prend la colonne de « Je joue » quand celle-ci serait vide.
- `AccueilHaut.tsx` : une case sans contenu n'existe plus (revient sur AG-17, qui la gardait vide).
- Vérifié dans Chromium avec des mondes fictifs, à dix tailles, avant et après.
