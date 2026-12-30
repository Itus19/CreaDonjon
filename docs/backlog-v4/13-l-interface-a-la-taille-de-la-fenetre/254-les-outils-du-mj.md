# ☑ V4-254 — Les outils du MJ · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `EncounterBuilder.tsx`, `OutilDes.tsx`, `GmJournalPanel.tsx`, `DeletedEntitiesPanel.tsx`, `journal/`, `frise/`, `initiative/`, `RadioWidget.tsx`.
- Chaque outil s'ouvre en page ou en fenêtre : essayer les deux.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- Les outils de la liste du MJ ouverts à 1400, 1024 et 800 px, sur les données du Banc d'essai (peu remplies) ; générateurs, gestion de campagne, journal, rencontres et table aussi à 1920 et 390 px, et rail replié. Un seul se tassait, Personnalisation (le texte du contraste écrasé sur un mot de large), corrigé.
- Journal, fiches supprimées, rencontres, frise des ères et historique des dés : `.zone-defilante`.
