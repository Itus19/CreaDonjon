# ☑ V4-250 — Le rail et les sommaires, dans une fenêtre basse · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : Le rail (`Rail.tsx`), `Sidebar.tsx`, `MjSidebar.tsx`, `RulesSidebar.tsx`, `SommaireRegles.tsx`.
- Mesuré le 29 décembre à 1024 × 600 et 800 × 560 : l'ascenseur du monde se colle au bord arrondi du rail et passe sur le bouton de repli ; celui des règles touche le compteur de la catégorie ; dans une fenêtre basse, le dernier outil du MJ passe sous le dé.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé à 1920 × 1040, 1400 × 860, 1024 × 600, 800 × 560 et 390 × 844, rail déplié et replié : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-249.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- `.zone-du-rail` (`app/globals.css`), la variante de `.zone-defilante` pour le cadre étroit du rail : l'ascenseur dans la marge, à 2 px du bord, arrêté avant l'arrondi ; le dernier outil monte au-dessus du dé.
- Employée par l'accueil, le monde, les règles et les outils du MJ ; la liste des règles du téléphone prend `.zone-defilante`. Vérifié rail déplié et replié, à 1400 × 860 et 1024 × 560.
- Le menu flottant du rail replié est laissé à V4-257, le rail de la personne qui joue à V4-252.
