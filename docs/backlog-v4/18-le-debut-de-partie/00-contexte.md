# Backlog V4 — 18. Le début de partie

Demande de l'auteur (31 décembre 2026) : la simulation, le SRD, ses règles de D&D 2024, ses futures règles, le solo et la table se croisent ; il faut « un chemin logique, avec des écrans, pour un paramétrage de début de partie qui soit cohérent et efficace ».

Audit : `docs/audit/2026-12-31-debut-de-partie.md`. Décision : ADR 0219 (acceptée le 31 décembre). Spec : `specs/debut-de-partie.md`.

## Les principes

- **Un jeu de règles dit ce qu'il apporte, le monde simule le reste.** Chaque domaine (progression, espèces, longévité, langues, objets, prix, magie, fois) a une source : « les règles » ou « le monde ».
- **Le profil pose les défauts, la personne peut en changer** ; l'écart est marqué « maison ». Un seul verrou : ce que le ruleset ne contient pas.
- **« Les règles » veut dire le ruleset de la partie**, jamais une table du code ni la base officielle d'office.
- **L'ordre des dépendances** : façon de jouer, règles, monde, histoire, partie, résumé.
- **Une seule écriture au lancement**, et l'écran dit ce qui est fixé pour toujours.

## Ordre

1. V4-415 (spec et esquisses).
2. En parallèle, sans attendre l'écran : V4-418, 419, 420, 421 (des défauts d'aujourd'hui).
3. V4-416 puis V4-417 (le profil, le registre).
4. Les écrans sont au backlog V6 (V6-22 puis V6-23, anciens V6-22 et 423) : décision de l'auteur du 31 décembre, pour les faire dans le langage de la refonte et après le moteur de carte.
5. V5-52 (ancien V4-424), avec les règles sans classes, au backlog V5.

Les réglages promis par d'autres thèmes (butin V4-404, présence de la magie, dieux, budget de dons) se branchent sur le registre de V4-417, chacun dans son propre ticket.
