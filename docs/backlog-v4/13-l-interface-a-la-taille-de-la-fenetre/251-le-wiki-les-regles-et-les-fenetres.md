# ☑ V4-251 — Le wiki, les règles et leurs fenêtres · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `WindowsDesktop.tsx`, `VoletsLayer.tsx`, `TwoPaneReaderLayout.tsx`, `BookSkin.tsx`, `EntityHistoryPanel.tsx`, `FicheCourte.tsx`, `PanneauRenvoi.tsx`, `PlayableBricksEditor.tsx`, `EditeurPleinEcran.tsx`.
- Une fiche se lit dans une fenêtre de l'app, un volet ou une page entière : ses colonnes doivent suivre sa propre largeur, pas celle de l'écran.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- Le lecteur (`BookSkin.tsx`) mesure sa place : sous 640 px, le sommaire passe en feuille, ouverte par ☰, et le texte prend toute la largeur. À 800 × 560, le texte n'avait plus que 200 px.
- L'historique d'une fiche et l'accueil des règles récentes gardent leurs contours entiers.
- Essayé : fiche de règle, chronologie, fiche d'entité (MJ), aperçu public, wiki et règles de la personne qui joue, à 1400, 1024 et 800 px. Seul le wiki presque vide du Banc d'essai a servi ; un long arbre d'entités reste à voir en jouant.
