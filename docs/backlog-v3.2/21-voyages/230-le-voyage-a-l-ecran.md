# ☑ V3.2-230 — Le voyage à l'écran : où l'on en est sur la route · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Voir pendant le voyage d'où l'on vient, où l'on va, combien il reste, et reprendre la route ou faire halte d'un geste.

**À faire.**
- Esquisses d'abord, choix de l'auteur avant tout code.
- Lecture seule de `scene.voyage` (aucune requête de plus) ; boutons qui envoient le texte du joueur (« je reprends la route », « je fais halte »).
- Le réglage « Imprévus sur la route » (Paisible, Normal, Périlleux ; `solo_road_danger`) dans « Nouvelle partie » et les réglages en cours de partie.
- Planche du catalogue.

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [x] L'esquisse choisie par l'auteur est celle qui est codée.
- [x] Hors voyage, rien ne s'affiche.

**Dépend de.** V3.2-225.

**Ce qui a été fait.**
- Esquisses A, B, C publiées ; l'auteur a choisi **C** (7 décembre), avec les quatre éléments de même taille.
- `components/solo/LigneDeVoyage.tsx` : puce « Vers … · km · ~jours · moyen » et trois réponses rapides (reprendre, dormir jusqu'à l'aube, marche forcée), grille de quatre cases égales (deux sur téléphone) ; rien hors voyage. Le résumé vient du serveur (`resumeDuVoyage`, `SceneView.voyage`), aucune requête de plus.
- `IntentBar` reçoit `texteAEnvoyer` : la phrase part par le même chemin qu'un texte tapé, comme une action libre.
- Réglage « Imprévus sur la route » (Paisible, Normal, Périlleux) dans Nouvelle partie et dans le volet Réglages.
- Planches `Solo` (barre-intention) et `Ecrans` (nouvelle-partie) mises à jour.
