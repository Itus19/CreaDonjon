# 0238 — Deux origines, une app : l'hôte de la requête décide de la base

**Date :** 2027-01-02
**Statut :** acceptée (V5-72). Suit les ADR 0142, 0232 et 0234. Lignes directrices : `specs/deux-bases-une-app.md`.

## Contexte

L'app installée doit lire la table en ligne et les parties solo de la machine. Aujourd'hui l'adresse de la base est figée à la construction, une pour tout : 370 fichiers passent par `createClient` de `lib/supabase/server.ts`, 8 composants par le client du navigateur (le temps réel de la table). Les deux bases portent **les mêmes identifiants** : le compte (ADR 0234), les deux rulesets officiels (ADR 0236), bientôt les mondes descendus (V5-74). Une erreur de côté ne se verrait donc pas : elle lirait ou écrirait, sans bruit, la ligne jumelle.

## Options

- **Un réglage par session ou par cookie** (« je suis en solo ») : un seul jeu de cookies et de cache pour deux bases ; un onglet resté ouvert écrit du mauvais côté.
- **Un préfixe de chemin** (`/solo/…`) : tous les liens, toutes les redirections et les 370 fichiers sont à revoir, et les cookies restent communs.
- **Deux serveurs de l'app** : 0,26 Go de plus, deux démarrages, pour la même séparation.
- **Un serveur, deux origines** : la base se déduit de l'hôte de la requête.

## Décision

La dernière. Sur un poste, un seul serveur de l'app répond à deux origines, sur le même port :

- `http://127.0.0.1:P` reste **la table** (la base en ligne). C'est l'origine d'aujourd'hui : la session, les préférences d'écran et le cache des personnes déjà installées sont gardés ;
- `http://solo.localhost:P` est **la machine** (la base du poste). Chromium résout ce nom sans DNS.

1. **Le côté se décide une fois, d'après l'en-tête `Host`, par une fonction pure** (`lib/poste/cote.ts`). Un hôte qui n'est pas l'un des deux, au caractère près, est refusé avant qu'aucun client ne soit construit : ni côté par défaut, ni repli. C'est aussi la réponse au détournement de DNS (« rebinding »), que le serveur de l'app ne contrôlait pas jusqu'ici. Une exception, trouvée à l'essai : après une action, Next redemande lui-même la page suivante à `127.0.0.1` ; l'hôte demandé n'est alors que dans `x-forwarded-host`, lu s'il est lui aussi l'un des deux (`coteDesEntetes`).
2. **Un seul module construit les clients** (`lib/supabase/cote.ts`). Les points d'entrée existants gardent leur nom et leur signature et passent par lui ; rien ne change dans les 370 fichiers. Lui seul lit l'adresse et les clés des deux bases ; un test de structure le vérifie.
3. **Le navigateur sépare le reste** : cookies, `localStorage`, cache et liens relatifs suivent l'origine. Le cookie de session porte en plus un nom propre à chaque côté.
4. **Ce qui vit hors d'une requête porte son côté.** Un client garde le côté de sa naissance ; une mémoire de module range ses clés par côté ; chaque client refuse d'envoyer une requête ailleurs qu'à sa base.
5. **Aucune page ne mêle les deux bases.** Chaque origine ne montre que la sienne, dit laquelle, et offre une porte vers l'autre.
6. **La session de la machine naît de la session en ligne**, par un billet à usage unique passé d'une origine à l'autre ; elle vit ensuite seule, sans Internet.
7. **Le temps réel reste à la table** : la base du poste n'en a pas, et le solo n'attend personne.
8. **L'interrupteur est l'adresse de la base du poste dans l'environnement du serveur.** Absente, l'origine `solo.localhost` n'existe pas et l'app marche comme avant.
9. **En ligne, rien ne change** : sur le portail, le côté est toujours « table », sans lecture de l'hôte.

## Conséquences

- La conception d'origine proposait `table.localhost` et `solo.localhost`. Garder `127.0.0.1` pour la table évite de déconnecter chaque poste à la mise à jour et tient à la lettre le critère « la table marche comme avant ».
- Le port de la base du poste doit être choisi avant le serveur de l'app et gardé d'un lancement à l'autre : le serveur naît avec son adresse, et le navigateur garde cinq minutes les redirections vers les images.
- L'aiguilleur doit accepter l'origine `solo.localhost` (il ne connaît que `127.0.0.1` et `localhost`), et la fenêtre deux origines au lieu d'une.
- Les redirections du proxy se construisent depuis l'origine validée, jamais depuis l'adresse que Next reconstitue.
- Quinze mémoires de module et un cache entre requêtes sont à ranger par côté (tableau dans les lignes directrices).
- Les préférences d'écran et l'apparence ne sont pas partagées entre les deux côtés.
- Une partie solo restée en ligne se joue côté table, comme aujourd'hui, jusqu'à ce que V5-74 la descende.
