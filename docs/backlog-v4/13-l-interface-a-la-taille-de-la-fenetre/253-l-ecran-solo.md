# ☑ V4-253 — L'écran du solo · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `SoloShell.tsx`, `ColonneMonde.tsx`, `SoloScreen.tsx`, `IntentBar.tsx`, `BandeFiche.tsx`, `FicheJouableSolo.tsx`, `Comptoir.tsx`, `EcranDeFin.tsx`, `SujetsDeConversation.tsx`, `ObjetsRares.tsx`, `app/nouvelle-partie/page.tsx`.
- Garder les choix de l'auteur sur les volets (V3.2-12 à 20) : le fil s'étale volets fermés, les bandes font 64 px.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail et limites ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- `SoloShell.tsx` : les trois colonnes suivent la place à côté du rail (880 px), plus la fenêtre (1024 px). En dessous, les trois onglets. Sous 1120 px, ouvrir un volet passe la fiche en bande ; la déplier referme le volet.
- `IntentBar.tsx` : le champ ne montre plus d'ascenseur pour rien et suit la largeur.
- `EcranDeFin.tsx` : la page ne tient sans défiler que si la fenêtre fait au moins 1280 × 800 ; sinon elle défile au lieu de couper les chiffres.
- Essayé sur la page solo du Banc d'essai, volet ouvert, de 390 × 844 à 1920 × 1040, rail déplié et replié. Non essayés : l'écran de fin et un tour joué dans une vraie partie solo.
