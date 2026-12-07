# Backlog V3.2 — 22. La sauvegarde de partie

Demande de l'auteur (7 décembre, fil « Préparer la sauvegarde de partie solo ») : jouer le solo sur sa machine, avec une IA locale ou distante, et ne demander à l'app en ligne que de garder les fichiers qui permettent de reprendre une partie ; au lancement, la sauvegarde la plus récente gagne. L'étude des options est ici : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e. Décision : ADR 0140.

## Ce qui existe

- **Le lancement en local** (`scripts/windows/lancer-en-local.bat`, `docs/LANCER-EN-LOCAL.md`) : le serveur de l'app tourne sur la machine et joint LM Studio sans tunnel. La base reste en ligne.
- **L'export et l'import d'un monde** (`src/core/schemas/worldExport.ts`, `src/server/services/worldExport.ts`, format versionné) : entités, blocs, relations, révisions mécaniques, images, surcharges de règles. L'import crée de nouveaux identifiants.
- **Un monde par partie** (ADR 0126) avec sa graine (`table_settings.world_seed`) : la frontière d'une sauvegarde est nette.
- **Le journal d'événements en ajout seul** (`session_events`) : « c'est lui, la sauvegarde » (`docs/SCHEMA.md` §0.2).
- **La cible locale** (`specs/cible-locale-et-ia.md` §6, règle absolue 24) : la question « local seul, ou local avec synchronisation ? » était laissée ouverte.

## Ce qui manque

L'export de monde ne porte pas l'état de la partie : la campagne et ses réglages, les séances et leur fil, la scène, le combat en cours, l'état de jeu des entités, les découvertes, ce que les PNJ savent, les attitudes, les hauts faits, l'agenda, les révélations de carte. Une partie ne peut donc ni se copier, ni se déplacer d'une base à une autre.

## Les règles qui tiennent

- **La même app, pas un second client.** Le local est l'app lancée sur la machine ; aucun moteur n'est dupliqué côté navigateur.
- **On ne fusionne jamais deux sauvegardes.** La plus récente gagne ; si les deux côtés ont avancé depuis la même version, l'app garde les deux et demande.
- **Le fichier ne porte aucune valeur dérivée** (règle 16) et aucune règle : il nomme le ruleset de la partie, il ne le copie pas. Les règles personnelles restent où elles sont.
- **Aucun secret dans le fichier** : ni clé de fournisseur d'IA, ni jeton. Le fichier contient ce que seul le MJ sait : il appartient à la personne qui possède la partie, et son export passe par les mêmes autorisations que l'export de monde.
- **Cible locale** (règle 24) : le dépôt des sauvegardes en ligne passe par l'interface de stockage, jamais par un appel direct.

## Décisions de l'auteur (7 décembre)

- **L'ordre** : la sauvegarde en un fichier d'abord, puis un essai du Supabase local avec LM Studio allumé, avant de s'engager plus loin.
- **Le conflit de versions** : la sauvegarde la plus récente gagne.

## Tickets de ce thème

| Ticket | Titre |
|---|---|
| [V3.2-236](236-concevoir-la-sauvegarde-de-partie.md) | Concevoir la sauvegarde de partie : étude, ADR et tickets |
| [V3.2-237](237-le-format-du-fichier-de-sauvegarde.md) | Le format du fichier de sauvegarde |
| [V3.2-238](238-enregistrer-une-partie-dans-un-fichier.md) | Enregistrer une partie dans un fichier |
| [V3.2-239](239-reprendre-une-partie-depuis-un-fichier.md) | Reprendre une partie depuis un fichier |
| [V3.2-240](240-l-ecran-des-sauvegardes.md) | L'écran des sauvegardes |

## Suite dans la V4

Tout ce qui concerne l'app installée sur le poste (installateur, base sur le poste, échange des sauvegardes, wiki hors ligne) est passé au backlog V4 le 7 décembre, à la demande de l'auteur : `docs/BACKLOG_V4.md`. Les anciens V3.2-241, 242 et 247 à 258 y ont un nouveau numéro (table de correspondance dans l'index V4).
