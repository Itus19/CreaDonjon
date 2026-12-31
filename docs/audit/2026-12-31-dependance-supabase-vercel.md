# Dépendre moins de Supabase et de Vercel

**Date :** 31 décembre 2026 · rédigé par Fable à la demande de l'auteur (fil « Réduire la dépendance à Supabase et Vercel »). Étude sans code livré.

**La question de l'auteur.** Une app qui tourne presque entièrement sur l'ordinateur ; les personnes qui jouent à une table (sur place ou à distance) gardent le navigateur, le portail et le wiki ; le solo se joue en local. Retirer le plus possible de dépendance à Supabase et à Vercel, en restant dans les plans gratuits. Qu'est-ce qui est déjà réglé, que reste-t-il à faire, et la génération d'images change-t-elle la réponse ?

## 1. En bref

- **L'idée de l'auteur est la bonne, et elle est déjà décidée** (ADR 0142, `docs/CAP.md` §4, `docs/BACKLOG_V5.md`) : la table en ligne, le solo sur le poste.
- **La moitié du chemin est faite.** L'app s'installe, se met à jour seule, et ne passe plus par Vercel pour le MJ ni pour le solo.
- **L'autre moitié attend.** Le solo lit et écrit encore tout dans la base en ligne. La base sur le poste est rangée en dernier dans le backlog V5 (réorganisation du 31 décembre), parce que le schéma bouge encore ; seul l'essai V5-1 peut partir plus tôt.
- **Recommandation : lancer l'essai V5-1 maintenant**, sous Windows, et décider de la place de la suite d'après son résultat. Un premier essai fait aujourd'hui (§5) est encourageant, et il nuance la raison de l'attente (§7).
- **Vercel n'est pas un sujet.** Le code ne lui doit presque rien, et il ne sert déjà plus qu'aux navigateurs de la table.

## 2. Ce qui est déjà réglé

| Sujet | État | Où |
|---|---|---|
| La cible : poste installé, portail en ligne pour la table | décidée le 7 décembre | ADR 0142, `specs/app-sur-le-poste.md` §1 |
| L'installateur Windows, les mises à jour automatiques, le téléchargement depuis le portail | fait (V4-5, 6, 7) | ADR 0188, 0189, 0197, 0217, 0220 |
| Le poste n'a aucun secret du serveur | fait (V4-4) | ADR 0187 |
| L'IA locale (LM Studio) depuis le poste | fait (V4-3) | `src/server/ai/` |
| La partie solo tient dans un fichier de sauvegarde | fait (V3.2-237 à 240) | ADR 0140 |
| Chaque partie solo a son propre monde, séparé de celui de la table | fait | ADR 0126 |
| Les fichiers passent par une interface, quatre extensions Postgres au plus | tenu depuis le début | règle 24, `src/server/services/storage.ts` |
| Vercel ne déploie que `master`, plus aucun sondage périodique | fait (V4-2, V3.2-243 à 245) | `docs/QUOTAS.md` |

Ce dernier groupe compte : parce que la partie solo a déjà son monde à elle et son fichier de sauvegarde, la sortir de la base en ligne ne demande pas de démêler des données partagées.

## 3. Ce que le code doit encore à chacun

### Vercel : presque rien

Relevé du jour : un fichier `vercel.json` de dix lignes, et deux tests de la variable `VERCEL` (`resolveProvider.ts`, `gameSave.ts`). Aucune bibliothèque `@vercel`, pas de `next/image`, pas de tâche planifiée. L'app est une app Next ordinaire, qui tourne déjà telle quelle sur le poste.

Vercel sert aujourd'hui : les pages des personnes qui jouent dans leur navigateur, les comptes et les liens de partage, et la signature du moteur demandée par un poste (ADR 0187). Le plan Hobby (1 million d'appels et 4 heures de calcul par mois, relu le 31 décembre) est très loin d'être atteint par une table.

**Changer d'hébergeur ne rapporterait rien** et reste possible n'importe quand. Rien à faire.

### Supabase : tout l'accès aux données

| Ce que le code utilise | Mesure du jour |
|---|---|
| Appels à la base par la bibliothèque de Supabase (`.from(`) | 2 487, dans 456 fichiers |
| Fonctions SQL appelées (`.rpc(`) | 57 |
| Migrations | 211 (79 tables, 257 politiques RLS, 138 fonctions, 287 `auth.uid()`) |
| Comptes (Supabase Auth) | 9 fichiers |
| Fichiers (Supabase Storage) | 2 fichiers, derrière l'interface |
| Temps réel | 8 composants, tous du côté de la table (chat, dés, combat, jeu à distance) ; le solo n'en a pas |

La dépendance n'est donc pas à l'entreprise Supabase : c'est du Postgres authentique, et tous les services de Supabase sont des logiciels libres. Elle est à une **forme** : un Postgres avec RLS, parlé à travers la bibliothèque `supabase-js`. Réécrire ces 2 487 appels pour une autre base (SQLite) reste écarté (plus de 30 tickets, toute l'autorisation à remonter dans le code).

### Qui consomme quoi

- **La table** : quelques dizaines de Mo par jour ordinaire (`docs/QUOTAS.md` T3). Très loin des 5 Go par mois.
- **Le solo** : 260 requêtes et 2 Mo lus par tour, écran compris (banc V4-262). Cent jours de jeu font 338 000 requêtes et 2,7 Go avant compression. Une partie de 100 à 300 heures, c'est le cap, pèse donc à elle seule plus que tout le reste réuni.
- **La taille** : 500 Mo pour tout le projet. Chaque partie solo copie son monde, puis ajoute son journal et l'histoire simulée. Le poids d'un monde solo en base n'a pas été mesuré ; c'est la limite qui casserait en premier avec plusieurs parties longues.
- **Les essais et les bancs** : déjà sortis de la base en ligne (Supabase local dans les sessions cloud).

Le solo est donc ce qui menace les plans gratuits, et c'est aussi ce qui n'a aucun besoin d'être en ligne.

## 4. Les architectures possibles

| | Architecture | Ce que ça retire | Coût | Avis |
|---|---|---|---|---|
| A | **Rester à l'étape B** : le poste parle à la base en ligne | Vercel pour le MJ et le solo (déjà fait) | rien | Tient pour la table. Ne tient pas le cap du solo (durée, hors ligne) |
| B | **La table en ligne, le solo sur le poste** : une base sur la machine pour les parties solo, la génération du monde et les images | Tout le solo sort de Supabase ; reste en ligne le monde de la table, les comptes, le portail | 8 à 12 tickets si la voie « vrai Postgres » tient (estimation de V5-1, à confirmer par l'essai) | **Recommandée.** C'est l'étape C du cap |
| C | **Tout sur le poste du MJ**, les navigateurs de la table s'y connectent par un tunnel | Supabase et Vercel en entier | un tunnel à tenir, la sécurité d'un serveur exposé depuis un salon | Écartée : le wiki disparaît dès que l'ordinateur du MJ est éteint, et le jeu à distance en différé ne marche plus |
| D | **Quitter Supabase pour un Postgres hébergé ailleurs** | la marque, pas la dépendance | un serveur payant ou un autre plan gratuit, aux mêmes limites | Sans intérêt aujourd'hui. Reste possible : rien dans le code ne l'empêche |

L'image que l'auteur donne, « un portail avec une communication entre Supabase et un MJ local », décrit B : en ligne, il ne reste que ce que les navigateurs de la table doivent voir.

### Ce que B change, concrètement

- **Une partie solo vit sur une machine.** Pour la reprendre ailleurs ou la mettre à l'abri : le fichier de sauvegarde, déjà fait, puis son dépôt en ligne au lancement et à la fermeture (V5-5).
- **Le solo dans le navigateur, sur le portail.** Il peut rester possible (même code) ou être réservé à l'app installée. À trancher par l'auteur, plus tard ; rien ne presse.
- **Les règles doivent descendre sur le poste.** Le SRD s'importe sur place. Les règles personnelles de l'auteur vivent en base, jamais dans Git : il faut un geste « copier mes règles depuis la table », à sens unique. Point absent des tickets V5 actuels.
- **Les comptes.** Hors ligne, il n'y a pas de Supabase Auth : le poste a besoin d'une identité locale (une seule personne). À concevoir dans V5-1.
- **La pause de Supabase.** Un projet gratuit s'endort après une semaine sans activité. Le poste interroge la base en ligne à chaque démarrage (les témoins de V4-5) : tant que l'auteur ouvre l'app en étant connecté, le projet reste éveillé. À vérifier quand le solo n'y écrira plus.
- **La mémoire.** Tout ce que le poste ajoute se compte contre le modèle d'IA (`specs/app-sur-le-poste.md` §6).

## 5. Premier essai, fait aujourd'hui

Dans la session cloud (Linux), dossier d'essai hors du dépôt, rien d'ajouté au projet.

**PGlite 0.6.4** (un Postgres compilé pour tourner à l'intérieur de Node, 27 Mo, licence Apache 2.0) :

- les quatre extensions de la règle 24 se chargent (`pgcrypto`, `pg_trgm`, `unaccent`, `vector`) ;
- la RLS et les fonctions `security definer` se comportent comme sur Postgres ;
- **210 des 211 migrations s'appliquent en une seconde**, avec un petit bouchon pour les comptes et les fichiers (le schéma `auth`, `auth.uid()`, les trois rôles, `storage.objects`). La dernière (`rag_du_wiki`) bute sur l'endroit où le bouchon range l'extension `vector`, pas sur le fond ;
- la base vide pèse 45 Mo sur le disque ;
- **le processus monte à 500 à 800 Mo de mémoire**, ce qui est lourd face au budget du modèle d'IA.

**Ce que l'essai ne dit pas** : comment les 2 487 appels `supabase-js` atteignent cette base. Ils passent aujourd'hui par un service de Supabase (PostgREST) qui attend un vrai Postgres et plusieurs connexions ; PGlite n'en offre qu'une.

**Les deux voies à départager par V5-1** :

1. **Un vrai Postgres pour Windows** rangé dans l'installateur (paquet `embedded-postgres`, 115 Mo dépliés), avec PostgREST (un exécutable Windows existe) et un petit service local pour les comptes. Aucune ligne de l'accès aux données ne change. Mémoire attendue bien plus basse que PGlite, à mesurer. Installateur plus gros (140 Mo aujourd'hui, cible 250).
2. **PGlite**, plus léger à installer, mais il faut alors traduire les appels `supabase-js` sans PostgREST. Risque plus élevé, et la mémoire mesurée aujourd'hui joue contre lui.

La voie 1 est la favorite. Elle ne se prouve que sous Windows : la machine Windows de GitHub qui essaie déjà l'installateur à chaque PR (`installateur.yml`) peut servir.

**Le soir même, V5-1 a départagé les deux voies** : la voie 1 tourne sous Windows, l'app inchangée, à 150 Mo de mémoire propre. Mesures, estimation et recommandation dans `docs/backlog-v5/01-la-base-sur-le-poste/01-essayer-la-base-sans-docker.md`.

## 6. Les images

La génération d'images ne peut pas tourner sur les plans gratuits : l'essai du 30 décembre demande 8 Go de mémoire et 10 à 15 secondes de processeur plein par image (`docs/audit/2026-12-30-generateur-d-images.md`), quand Vercel Hobby donne 4 heures de calcul par mois. **Elle se fait sur le poste, et nulle part ailleurs.** C'est une raison de plus pour B.

Le rangement, lui, tient : une image de lieu en 768 × 512 pèse autour de 100 Ko, et le stockage gratuit de 1 Go en contient environ 10 000. En solo sur le poste, elles restent sur le disque, par l'interface de stockage qui existe. Seules les images du monde de la table montent en ligne.

## 7. Ce que je recommande

1. **Lancer V5-1 maintenant** (Opus). Le backlog V5 le permet déjà. Essai des deux voies sous Windows, mémoire mesurée à côté d'un modèle chargé, estimation en tickets. L'ajout du 31 décembre au ticket reprend ce document.
2. **V5-2 et V5-3 avec lui** : une base neuve qui se monte sans retouche sert dans tous les cas, et sert déjà aux bancs.
3. **Revoir la place de la suite d'après V5-1.** Le backlog V5 range la base du poste en dernier, « quand son schéma a cessé de bouger ». L'essai d'aujourd'hui nuance cette raison : les migrations se rejouent en une seconde sur une base du poste, et l'app installée sait déjà se mettre à jour seule. Un poste peut donc appliquer les migrations nouvelles à sa propre base à chaque mise à jour, comme l'auteur le fait à la main en ligne. Si V5-1 le confirme sous Windows, la base du poste peut avancer à côté des règles sans classes au lieu de les attendre.
4. **Les tickets à écrire alors** : la base dans l'installateur et ses migrations à la mise à jour, l'identité locale, les fichiers sur le disque, la copie des règles depuis la table, la création d'une partie solo sur le poste, puis V5-5 (dépôt des sauvegardes en ligne).
5. **En attendant, un gain immédiat en ligne** : les règles, qui ne changent pas en cours de partie, font le tiers de ce que lit un tour solo. Les garder en mémoire le temps d'une partie est un petit ticket, utile aussi une fois la base sur le poste. Il n'est pas écrit : il attend l'accord de l'auteur.
6. **Ne rien faire pour Vercel.**

## 8. Décisions à prendre par l'auteur

- Lancer l'essai V5-1 maintenant (recommandé).
- D'après son résultat : avancer la base du poste à côté des règles sans classes, ou la garder en dernier ; la voie de la base ; le sort du solo dans le navigateur.

## Sources

- Limites relues le 31 décembre 2026 : [Supabase, plans](https://supabase.com/pricing) (500 Mo de base, 5 Go de sortie, pause après une semaine) ; [Vercel, plan Hobby](https://vercel.com/docs/plans/hobby) (1 million d'appels, 4 heures de calcul).
- [PGlite, extensions](https://pglite.dev/extensions/).
- Dans le dépôt : `docs/QUOTAS.md`, `docs/historique/2026-12-30-banc-de-partie.md`, `specs/app-sur-le-poste.md`, ADR 0126, 0140, 0142, 0187, 0188.
