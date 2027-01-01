# 0232 — Une base installée avec l'app, sans Docker

**Date :** 2027-01-01
**Statut :** acceptée (choix de l'auteur, « Oui, à côté du reste », après l'essai V5-1). Réalise le point 7 de l'ADR 0142. Tickets V5-66, V5-67 et V5-69 à V5-76.

## Contexte

Jouer en solo sans connexion demande une base sur la machine. Docker ne laisse pas assez de mémoire à l'IA locale sur 16 Go (V4-8). V5-1 a montré qu'un vrai Postgres suffit, sans changer une ligne de l'app.

## Options

- **Docker** : trop lourd, et une installation à part.
- **PGlite** (Postgres dans Node) : 370 Mo au lieu de 110, une seule connexion, plus fragile.
- **SQLite** : 2 487 appels à réécrire et la RLS à refaire dans l'app.
- **Postgres et PostgREST dans l'installateur**, devant eux un aiguilleur de quelques lignes.

## Décision

La dernière. Trois programmes de plus dans le paquet : Postgres 17 réduit à ce que l'app emploie (licence PostgreSQL), `vector` compilé contre lui (même licence), PostgREST (MIT). Aucune dépendance npm : le SQL passe par `psql`, livré avec Postgres, les comptes viendront d'un service à nous (V5-76).

- Chaque pièce a sa version et son empreinte dans `poste/pieces.json`. Une empreinte fausse arrête la construction.
- `poste/src/base` crée, démarre, relève et arrête la base ; il n'importe pas Electron et s'essaie seul (`npm run essayer:base`).
- **Tout n'écoute que `127.0.0.1`.** L'aiguilleur refuse un nom d'hôte ou une origine qui n'est pas la machine : une page web ouverte à côté ne lit pas la base.
- **Le secret de la base** est tiré sur la machine et confié à Windows, comme la clé des clés d'IA (ADR 0188). Il n'ouvre rien en ligne. Perdu, les parties ne le sont pas : la base s'ouvre un instant à son seul propriétaire, sur la machine, et en reçoit un nouveau.
- **Le tri et les lettres** : ICU trie comme en ligne, et la classe des lettres connaît les accents, sans quoi la recherche approchée les perdrait.
- La base reste **éteinte** jusqu'à V5-72.

## Conséquences

- Ce secret protège d'un autre compte de l'ordinateur et d'une page web. Il ne protège pas d'un programme lancé par la personne elle-même, qui peut déjà lire ses fichiers.
- Windows ne tue pas les programmes d'une app tuée : le lancement suivant les ramasse, avant toute mise à jour, puisque Windows ne remplace pas un programme en marche.
- Une nouvelle version de Postgres 17 est un changement de `pieces.json`. Passer à Postgres 18 demandera une conversion des fichiers : un ticket à part.
