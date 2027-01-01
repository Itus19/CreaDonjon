# Backlog V5 — 4. Les règles sans classes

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

1. **Le socle** : V5-20 (le journal de pratique, avec un changement de schéma à montrer à l'auteur), V5-21 (la fiche), V5-22 (les paliers). En parallèle, sans code : V5-49 (les esquisses des fiches).
2. **Jouer un combat** : V5-43 (les monstres), V5-24 (le banc qui règle les chiffres).
3. **Naître** : V5-25, puis V5-23 (la saisie du ruleset) et V5-52 (ancien V4-424, né du thème du début de partie). Les écrans V5-26 et V5-27 passent par des esquisses.
4. **Le temps** : V5-28, V5-29, V5-48.
5. **La magie** : V5-30, V5-31, V5-32, V5-39 ; puis V5-34 à V5-37 ; V5-38 quand V4-344 est clos ; les briques V5-40 et V5-41 ; l'écran V5-33.
6. **Le monde vivant** : V5-44 à V5-47.
7. **Pour finir** : V5-42 (la table) et V5-50 (une partie entière). V5-64 (la ville répond dans la rue) aide V5-50 : toute partie commence là.

Les objets sont le thème 17 du backlog V4 : V4-412 attend V5-31 et V5-32, V5-51 attend V5-21.

## Ce qui attend l'auteur

- Le nom définitif des règles (« Règles CreaDonjon » en attendant).
- Les quatre règles d'équilibre entre qui canalise et qui croit (spec §7.7), proposées le 31 décembre.
