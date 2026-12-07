# ☑ V3.2-214 — La carte « Scène » ne double plus le bandeau · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** En haut du fil, la carte « Scène : Paignter · jour 1, 08h00 · plein jour [changer] » répète le bandeau (lieu, date, heure, météo), et l'auteur ne comprend pas à quoi elle sert (7 décembre). C'est un outil du MJ (V3-B2) : poser la scène à la main, choisir les présents, tenir l'agenda (V3.2-32). En solo, le moteur pose la scène tout seul.

**À faire.** Esquisses d'abord (`/mnt/project-files/carte-scene/esquisses.html`, A, B, C). L'auteur a choisi **A** (7 décembre) : la carte quitte le fil ; un bouton au trait à droite du bandeau (`BoutonScene`) ouvre le même panneau (lieu, présents, agenda) en bulle sur le Jeu ; la lumière (« plein jour ») rejoint la météo du bandeau.

**Sous-tâches Haiku** : planche du catalogue si un élément change.

**Critères d'acceptation**
- [x] Le lieu, le jour et l'heure ne s'affichent qu'une fois à l'écran.
- [x] Le changement de scène à la main (lieu, présents, agenda) reste joignable en deux gestes au plus.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre, même PR que V3.2-213 : `components/solo/BoutonScene.tsx` (nouveau), `ScenePanel.tsx` (devient la bulle « Changer la scène · outil du MJ », toujours dépliée ; affichée en tête du fil seulement sans scène posée), `SoloContexte.tsx` et `SoloShell.tsx` (`sceneOuverte`, `basculerScene`), `SoloScreen.tsx`, `EnTeteEtat.tsx`, `MeteoScene.tsx` (`lumiere`). L'agenda du MJ ne se charge plus qu'à l'ouverture de la bulle. Vérifié par typecheck et lint ; pas de test de composant dans ce dossier.
