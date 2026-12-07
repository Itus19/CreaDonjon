# ☑ V3.2-176 — Un pulse quand on clique sur un bouton · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Rien ne montre qu'un clic a été pris en compte avant que la réponse arrive : aucun état « appuyé » (charte §9). Une fois le ticket fait, un bouton cliqué répond tout de suite par un pulse bref. Demande de l'auteur, 7 décembre.

**À faire.**
- Esquisses : anneau qui s'élargit, léger enfoncement, onde depuis le point de clic ; l'auteur choisit.
- Un seul écouteur délégué (`pointerdown` sur le document, dans un petit composant client posé une fois dans le layout racine) qui marque le bouton touché le temps de l'animation : aucun des 370 boutons n'est retouché.
- Ne pas animer `transform` (des boutons positionnés par `translate` sauteraient) ; durée de 150 à 250 ms.
- Un test unitaire de la fonction qui choisit l'élément à animer (bouton actif oui, désactivé non).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Cliquer un bouton actif déclenche le pulse ; un bouton désactivé, non.
- [x] Deux clics rapides rejouent le pulse.
- [x] Un bouton centré par `translate` ne bouge pas pendant le pulse.
- [x] Avec « réduire les animations », aucun pulse visible.

**Dépend de.** Rien.

**Ce qui a été fait** (7 décembre, fil « Améliorer les animations de l'interface », variantes choisies sur esquisses : https://claude.ai/artifact/TX77Nrc94S5mnYbKapb9G7).
- `components/shared/PulseAuClic.tsx`, posé une fois dans `app/layout.tsx` : un écouteur `pointerdown` délégué pose `data-pulse` sur le bouton touché ; `lib/ui/pulse.ts` choisit l'élément (tests : bouton actif oui, désactivé non, hors bouton rien). Animation `pulse-clic` (anneau d'accent, 220 ms) dans `app/globals.css`, sans `transform`.
- Retirer, forcer un calcul de style, reposer : deux clics rapides rejouent l'animation ; on attend son propre `animationend` (celui d'une icône enfant remonte aussi).
- Vérifié dans l'app : l'attribut se pose puis disparaît, et pas sur un bouton désactivé.
