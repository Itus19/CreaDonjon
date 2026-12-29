# ☑ V4-252 — La coquille de la personne qui joue et la fiche du personnage · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `PlayerShell.tsx`, `notebook/`, `ChatPanel.tsx`, `ChatThreadsPanel.tsx`, l'assistant de création (`characterCreator/`).
- Mesuré le 29 décembre : la zone de la fiche laisse 0 px entre son contenu et l'ascenseur ; à 800 × 560, les onglets de la fiche débordent de 77 px ; les fils du chat et le sommaire touchent le bord gauche de leur zone.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- `TwoPaneReaderLayout.tsx` (Règles et Édition) : même passage en feuille sous 640 px de place. À 800 × 560, les onglets de la fiche ne débordent plus (104 px avant) et « Attaquer » n'est plus coupé (41 px avant).
- Chat, bloc-notes et sélecteurs de sorts : marges autour des zones qui défilent. Essayé : fiche jouable, Édition, notes, chat, chronologie, prochaine séance.
