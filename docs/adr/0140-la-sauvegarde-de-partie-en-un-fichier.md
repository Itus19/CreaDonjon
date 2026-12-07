# 0140 — La sauvegarde de partie en un fichier : la même app en local, la plus récente gagne

**Date :** 2026-12-07
**Statut :** acceptée le 7 décembre 2026 (choix de l'auteur : la sauvegarde d'abord, puis l'essai de la base locale ; la sauvegarde la plus récente gagne ; fil « Préparer la sauvegarde de partie solo »). Répond à la première question ouverte de `specs/cible-locale-et-ia.md` §6. Suit les ADR 0104 (le cap du solo), 0108 (fournisseurs d'IA par compte) et 0126 (un monde par partie).

## Contexte

L'app en ligne ne peut pas joindre une IA qui tourne sur la machine de l'auteur. Le script de lancement local règle ce point : le serveur de l'app tourne sur la machine et parle à LM Studio. Mais la base reste en ligne : il faut Internet pour jouer, chaque lecture traverse le réseau et chaque tour consomme du quota (`docs/QUOTAS.md`). L'auteur demande que l'app en ligne ne serve, pour le solo, qu'à garder de quoi reprendre une partie.

Le tour solo s'orchestre côté serveur (routes `app/api/solo`, services, dépôts de requêtes par le client Supabase, RLS) ; `src/core` est pur. L'export de monde existe, sans l'état de la partie.

## Options

(A) Rester ainsi : serveur local, base en ligne. (B) La même app avec un Supabase local, et un fichier de sauvegarde par partie échangé avec l'app en ligne. (C) Une base embarquée (PGlite, SQLite) : réécrire ou émuler toute la couche de requêtes et d'autorisation. (D) Un enrobage de bureau (Electron, Tauri) : du confort, pas une architecture. (E) Le navigateur appelle l'IA locale pour le serveur en ligne : contredit les règles absolues 12 et 13 et fait passer par le client ce que seul le MJ sait.

## Décision

1. **Pas de second client.** Jouer en local, c'est lancer la même app sur la machine. Aucun moteur n'est dupliqué côté navigateur. (C) et (E) sont écartées ; (D) attendra.
2. **Une partie tient dans un fichier** : un en-tête, le monde (le format d'export existant) et l'état de la partie. Ni règles, ni valeurs dérivées, ni secrets. Ce fichier est utile dès maintenant, base en ligne comprise : copie de sécurité, point de retour, déplacement d'une partie.
3. **Une sauvegarde garde ses identifiants.** C'est la même partie qui voyage d'une base à l'autre, pas une copie ; l'import de monde, lui, continue d'en créer de nouveaux. Seul le compte propriétaire est recalé.
4. **La plus récente gagne, sans fusion.** L'en-tête porte le numéro du dernier tour et la version dont la sauvegarde part. Même lignée : le plus grand numéro gagne. Deux lignées parties de la même version : divergence, l'app garde les deux et demande.
5. **(B) se décide après un essai** (V4-8) : le Supabase local demande Docker, en concurrence de mémoire avec LM Studio. L'essai est concluant, V4-13 se fait ; sinon on reste en (A) avec le fichier, et (C) se rediscute en connaissant son prix.

## Conséquences

- Le format de sauvegarde devient un contrat versionné : toute table d'état de partie nouvelle dit si elle entre dans le fichier.
- La table avec MJ humain n'est pas concernée : elle reste en ligne.
- Les règles personnelles saisies depuis des ouvrages peuvent ne jamais quitter la machine (`specs/cible-locale-et-ia.md` §4.5).
- **Précision du 7 décembre (V3.2-237, choix de l'auteur)** : le monde n'entre pas dans le fichier par le format d'export de monde, mais en lignes exactes, table par table, identifiants compris (`src/core/saves/tables.ts`). L'export de monde renumérote, rabat les visibilités restreintes et ne porte ni cartes ni vrais noms : il ne pouvait pas tenir le point 3. La reprise passe par une seule fonction SQL `security invoker`, `import_game_save`, pour écrire en une transaction sous la RLS de l'appelant.
- Tickets : V3.2-236 à 240, V4-8 et V4-13 (`docs/backlog-v3.2/22-sauvegarde-de-partie/`).
