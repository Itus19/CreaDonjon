# ☐ V4-250 — Le rail et les sommaires, dans une fenêtre basse · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : Le rail (`Rail.tsx`), `Sidebar.tsx`, `MjSidebar.tsx`, `RulesSidebar.tsx`, `SommaireRegles.tsx`.
- Mesuré le 29 décembre à 1024 × 600 et 800 × 560 : l'ascenseur du monde se colle au bord arrondi du rail et passe sur le bouton de repli ; celui des règles touche le compteur de la catégorie ; dans une fenêtre basse, le dernier outil du MJ passe sous le dé.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [ ] Essayé à 1920 × 1040, 1400 × 860, 1024 × 600, 800 × 560 et 390 × 844, rail déplié et replié : rien ne déborde, aucun bouton hors d'atteinte.
- [ ] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [ ] Le téléphone n'a pas changé.

**Dépend de.** V4-249.
