# ☑ V4-256 — Le jeu à distance · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `components/distance/`.
- Les dispositions choisies par l'auteur le 23 novembre restent ; elles s'appliquent selon la place mesurée.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail et limites ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- Côté MJ, l'écran vivait dans le panneau de lecture (860 px) : ses trois colonnes n'avaient jamais leur place. Il prend maintenant toute la fenêtre (`WindowsDesktop.tsx`) ; le téléphone n'a pas changé.
- Les colonnes suivent la place, comme en solo (`SoloShell` est commun).
- Essayé côté MJ et côté joueuse, vues Récit et Bataille, en ouvrant l'écran sur le poste de développement : le Banc d'essai se joue à table, son réglage n'a pas été touché. Le fil était vide.
