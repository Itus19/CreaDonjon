# Backlog V4 — 19. Les règles sans classes

Demande de l'auteur (21 décembre 2026) : ses propres règles, sur les dés de D&D 2024, sans classe (tout s'apprend par la pratique, le temps est la monnaie) et sans liste de sorts fermée (on compose, on découvre, les PNJ aussi).

Spec : `specs/regles-sans-classes.md`. Décision : ADR 0221. Profil et réglages : `specs/debut-de-partie.md` (profil `sans_classes`, « Règles CreaDonjon »).

## Les principes

- **On garde des heures, jamais un niveau.** Tout le reste se recalcule.
- **Les mêmes pièces, lues autrement** : une technique est une aptitude rattachée à une compétence, un sort composé est une charge d'effets. Aucun moteur à part.
- **Un sort ne change que ce que le moteur suit.** Une poignée qui manque est une brique à créer.
- **Les listes sont des données du ruleset de l'auteur**, jamais du code ni un fichier suivi par Git.
- **Les règles à classes ne changent pas** : chaque ticket le prouve par un test.
- **Tous les styles de jeu** : solo, table avec MJ humain, jeu à distance.

## Ordre

1. **Le socle** : V4-432 (le journal de pratique, avec un changement de schéma à montrer à l'auteur), V4-433 (la fiche), V4-434 (les paliers). En parallèle, sans code : V4-461 (les esquisses des fiches).
2. **Jouer un combat** : V4-455 (les monstres), V4-436 (le banc qui règle les chiffres).
3. **Naître** : V4-437, puis V4-435 (la saisie du ruleset) et V4-424 (thème 18). Les écrans V4-438 et V4-439 passent par des esquisses.
4. **Le temps** : V4-440, V4-441, V4-460.
5. **La magie** : V4-442, V4-443, V4-444, V4-451 ; puis V4-446 à 449 ; V4-450 quand V4-344 est clos ; les briques V4-452 et V4-453 ; l'écran V4-445.
6. **Le monde vivant** : V4-456 à 459.
7. **Pour finir** : V4-454 (la table) et V4-462 (une partie entière).

Les objets sont le thème 17 : V4-412 attend V4-443 et V4-444, V4-413 attend V4-433.

## Ce qui attend l'auteur

- Le nom définitif des règles (« Règles CreaDonjon » en attendant).
- Les quatre règles d'équilibre entre qui canalise et qui croit (spec §7.7), proposées le 31 décembre.
