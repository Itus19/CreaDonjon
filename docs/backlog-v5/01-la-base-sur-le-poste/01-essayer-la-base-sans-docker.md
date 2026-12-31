# ☑ V5-1 — Essayer la base sur le poste sans Docker, pour chiffrer la suite · `M` · sans modèle IA · Modèle conseillé : Opus (essai, sans code livré)

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-258, puis V4-9

**Objectif.** La suite visée (ADR 0142, point 7) est une base embarquée dans l'installateur : hors ligne pour tout le monde, sans Docker. Deux voies existent, estimées à 8 à 12 tickets et à plus de 30 : il faut un essai pour savoir laquelle est réaliste avant d'écrire ces tickets.

**À faire.**
- Voie 1 : faire tourner sous Windows, sans Docker, un Postgres avec les extensions de la règle 24 (`pgcrypto`, `pg_trgm`, `unaccent`, `vector`) et les services dont l'app a besoin (accès aux données, comptes, fichiers), puis l'app contre eux. Noter ce qui marche, ce qui manque, la mémoire et la taille sur le disque.
- Voie 2 : dire, d'après le code, ce que coûterait une base intégrée (réécriture de `src/server/repos/`, RLS et fonctions `security definer` à reprendre), sans la commencer.
- Tout se fait dans un dossier d'essai hors du dépôt ; rien n'est livré. Aucune dépendance ajoutée au projet.
- *Ajout du 8 décembre (V4-15).* La mémoire de la base se compte **contre** le modèle d'IA : mesurer la voie 1 avec le modèle recommandé par V4-16 chargé, et dire si l'extension `vector` reste nécessaire d'après la décision de V4-27 sur le rappel du wiki.
- *Ajout du 31 décembre* (`docs/audit/2026-12-31-dependance-supabase-vercel.md` §4 et §5). Un premier essai sous Linux a déjà répondu pour PGlite 0.6.4 : les quatre extensions, la RLS et `security definer` marchent, 210 migrations sur 211 s'appliquent avec un bouchon pour `auth` et `storage`, mais le processus monte à 500 à 800 Mo. Reste à faire, **sous Windows** (la machine de `installateur.yml` peut servir) : la voie « vrai Postgres » (paquet `embedded-postgres`, PostgREST pour Windows, un petit service local pour les comptes) avec l'app et `supabase-js` inchangés ; la mémoire des deux voies ; comment les appels `supabase-js` atteindraient PGlite sans PostgREST. Dire aussi comment le poste reçoit une identité hors ligne, et comment les règles personnelles descendent de la base de la table (jamais par Git).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un compte rendu dans ce ticket : ce qui a tourné, les mesures, et une estimation en tickets pour chaque voie.
- [x] Une recommandation, à soumettre à l'auteur.

**Dépend de.** V4-5 (pour savoir dans quoi la base s'embarquerait).

**Ce qui a été fait** (31 décembre 2026). Essai sans code livré ; les scripts sont hors du dépôt, dans `/mnt/project-files/dependance-supabase-vercel/essai-v5-1/`.

**En une phrase.** Une base complète tourne sous Windows sans Docker, l'app s'en sert sans qu'une ligne change, et elle prend moins de 200 Mo de mémoire en jeu.

### Voie 1 : un vrai Postgres

Quatre pièces, toutes libres : Postgres 17.12 (paquet `embedded-postgres`, licence PostgreSQL), PostgREST 14.18 (l'accès aux données, MIT), GoTrue 2.201 (les comptes de Supabase, MIT) et un aiguilleur de vingt lignes en Node qui leur donne une seule adresse. `supabase-js` croit parler à Supabase.

| Mesuré sur `windows-latest` (GitHub) | |
|---|---|
| Migrations de l'app, base neuve | 211 sur 211, en 15 s |
| Premier démarrage, tout compris | 24 s, puis 7 s pour importer le SRD |
| Démarrages suivants | moins d'une seconde |
| Trois jours de partie (banc de V4-262, petite carte, 300 ans d'histoire) | 44 tours, 10 230 requêtes, 46 s, aucune erreur |
| Mémoire propre au repos | 68 Mo (Postgres 18, PostgREST 20, GoTrue 10, aiguilleur 20) |
| Mémoire propre après la partie | 150 Mo (Postgres 70, PostgREST 39, GoTrue 13, aiguilleur 28) |
| Mémoire totale, pages partagées comptées à chaque processus | 415 Mo au plus |
| Disque | 212 Mo de programmes dépliés, 102 Mo de données |
| Poids ajouté à l'installateur | 42 Mo une fois compressé (140 Mo aujourd'hui, cible 250) |
| Tout tuer en pleine partie | la base se répare seule en 2 s, aucun événement perdu |

Sous Linux, en plus : l'app construite puis lancée contre cette base, connexion par l'écran habituel, écran du solo affiché avec la partie jouée par le banc.

**Ce qui a demandé un geste.** `pgvector` n'est pas dans le paquet : il se compile sur la machine Windows de GitHub, en une minute. GoTrue ne se compile pas pour Windows tel quel : une ligne à retirer (une option réseau propre à Linux). Postgres refuse d'être lancé par un compte d'administration ; `pg_ctl` règle ce cas.

### Voie 2 : PGlite

Essayée sous Linux seulement. Les 211 migrations passent, et PostgREST accepte de lui parler par `pglite-socket`. La même partie s'y joue, à trois conditions : une seule connexion (à quatre, les requêtes se mélangent et la partie s'arrête), l'écoute des changements de schéma coupée, et **pas de GoTrue**, dont les tables se confondent avec les nôtres puisque toutes les connexions partagent la même session. Il a fallu un petit service de comptes écrit exprès. Mesuré : 370 à 380 Mo pour le seul processus de base, contre 113 Mo pour Postgres sur la même machine ; 39 s de jeu contre 29 s.

Elle garde donc PostgREST et l'aiguilleur, ajoute de la fragilité et coûte plus de mémoire. Elle n'économise que la compilation de `pgvector`.

*La voie 2 écrite à l'origine (une base intégrée comme SQLite) reste chiffrée d'après le code : 2 487 appels à reprendre et toute la RLS à remonter dans l'app, plus de 30 tickets.*

### Les réponses demandées

- **`vector` reste-t-elle nécessaire ?** Oui pour l'instant : les migrations la créent, et V4-27 n'a pas tranché. Elle ne pèse presque rien.
- **Une identité hors ligne.** Une seule personne joue sur le poste : un service de comptes à nous, d'une trentaine de lignes, signe sa session avec un secret tiré à l'installation. C'est ce qui a fait tourner la voie 2. Il remplace GoTrue, sa ligne à retirer et ses 41 Mo. Ce secret n'ouvre que la base de la machine : l'ADR 0187 (aucun secret du serveur en ligne sur un poste) tient.
- **Les règles personnelles.** Le poste les lit en ligne avec la session de la personne, à travers la RLS, et les écrit dans sa base. Sens unique, à la demande, jamais par Git.
- **Ce qui n'a pas été mesuré.** La mémoire à côté d'un modèle d'IA chargé, sur la Surface : la machine de GitHub n'en a pas. À lire comme 150 à 200 Mo de moins pour le modèle.

### L'estimation

| | Ticket à écrire | Taille | Claude |
|---|---|---|---|
| 1 | Les pièces dans l'installateur : Postgres allégé, `pgvector` et PostgREST, empreintes vérifiées | M | Opus |
| 2 | Démarrer, surveiller et arrêter la base depuis l'app installée ; l'aiguilleur ; les secrets de la machine | M | Opus |
| 3 | L'identité du poste, et la signature du moteur faite sur place | M | Opus |
| 4 | Les fichiers sur le disque, derrière `storage.ts` | M | Opus |
| 5 | Les migrations à chaque mise à jour, avec une copie de la base avant | M | Opus |
| 6 | Le premier démarrage : SRD et données de V5-3, avec un écran d'attente | S | Sonnet |
| 7 | Deux bases dans une app : la table en ligne, le solo sur la machine. **Le plus délicat** : l'adresse de la base est aujourd'hui figée à la construction | L | Opus, conception Fable |
| 8 | Copier ses règles personnelles depuis la table | M | Opus |
| 9 | Descendre ses parties solo en ligne, par le fichier de sauvegarde | S | Sonnet |

Voie 1 : **neuf tickets, plus V5-5** (le dépôt en ligne des sauvegardes) ; dans la fourchette de 8 à 12 annoncée. Voie 2 : les mêmes neuf, avec un risque de plus. V5-4 (le lanceur avec Docker) n'a plus d'utilité si la voie 1 est prise.

### La recommandation, soumise à l'auteur

**Prendre la voie 1**, et la faire avancer à côté des règles sans classes au lieu de l'attendre : une migration nouvelle s'applique sur la base du poste comme en ligne, donc le schéma peut continuer à bouger. Premier pas : les tickets 1 et 2, qui ne changent rien à la partie en cours de personne.
