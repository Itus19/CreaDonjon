# ☑ V4-255 — Les écrans de combat · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `combat/` : `EcranDeBataille.tsx`, `EcranDeCombatJoueuse.tsx`, `FenetreDeDemande.tsx`, `ZoneAOnglets.tsx`, les volets et le journal.
- Le plan garde la plus grande part ; ce sont les volets qui se replient d'abord.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Essayé entre 390 et 1920 px, rail déplié et replié (détail et limites ci-dessous) : rien ne déborde, aucun bouton hors d'atteinte.
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-250.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- Les colonnes de côté se resserrent d'abord : à 900 px de place, le plan garde 324 px au lieu de 244.
- Quand la fenêtre est basse, la zone du plan défile : « À poser » n'est plus hors d'atteinte.
- « C'est ton tour » ouverte dès la première page faisait échouer le rendu serveur (`ConfirmDialog.tsx`, `document` absent) ; corrigé.
- Essayé avec un combat de huit participants au Banc d'essai (effacé), côté MJ et côté joueuse, aux mêmes tailles. Non essayé : un combat avec des jetons posés et des demandes en cours.
