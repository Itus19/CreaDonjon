# ☑ V4-257 — Les listes, menus et dialogues, et la fin du comptage · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-l-interface-a-la-taille-de-la-fenetre](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ces écrans restent lisibles et complets à toute taille de fenêtre, sans changer de style.

**À faire.**
- Zones concernées : `Dropdown.tsx`, `FeuilleDuBas.tsx`, `RefLinkPopover.tsx`, `BubbleSelect.tsx`, `AddRuleMenu.tsx`, les autocomplétions, `GenealogyBlockEditor.tsx`, `MusicBlockEditor.tsx`.
- Un menu ne sort jamais de la fenêtre. Le plafond de `lib/zonesDefilantes.test.ts` descend aux seules zones justifiées.
- Remplacer chaque `overflow-y-auto` nu par `.zone-defilante` (ADR 0192) et baisser le plafond de `lib/zonesDefilantes.test.ts` d'autant.
- Remplacer les paliers d'écran (`md:`, `lg:`, `xl:`) par des paliers de place (`@container`) là où la largeur utile dépend du rail ou d'un volet.

**Critères d'acceptation**
- [x] Un menu reste dans la fenêtre (tests du calcul de place, et quatorze menus ouverts à 800 × 420).
- [x] Au survol et au clavier, aucun contour coupé ; l'ascenseur ne touche ni ne recouvre rien.
- [x] Le téléphone n'a pas changé.

**Dépend de.** V4-251 à 256.

**Ce qui a été fait** (29 décembre 2026, sans migration).
- `lib/ui/placeDuMenu.ts` : un menu en portail (`Dropdown`, `ActionsMenu`, `AddRuleMenu`) ne sort plus de la fenêtre, défile quand la place manque, et se ferme quand la fenêtre change de largeur.
- Le plafond des zones nues descend à 23. Un menu flottant n'est plus compté : ses lignes vont d'un bord à l'autre. Restent des pages entières, des listes encadrées et des panneaux qui ont leur propre marge.
- Vérifié par les tests du calcul de place, et en ouvrant quatorze menus de la fiche dans une fenêtre de 800 × 420 : aucun ne sort.
