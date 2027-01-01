# ☑ V5-67 — L'app installée démarre, surveille et arrête sa base · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les pièces de V5-66 ne font rien seules. Une fois le ticket fait, l'app installée sait créer une base sur la machine, la démarrer, la relancer si elle tombe et l'arrêter en fermant. Elle reste **éteinte** jusqu'à V5-72 : personne ne lit encore cette base.

**À faire.**
- Un module de `poste/` sans dépendance nouvelle : créer la base, démarrer Postgres et PostgREST, l'aiguilleur qui leur donne une seule adresse, l'arrêt.
- Tout n'écoute que la machine ; l'aiguilleur refuse une page web étrangère.
- Un secret tiré sur la machine, gardé par Windows comme la clé de V4-5 ; sa perte ne fait pas perdre les parties.
- Après une coupure de courant ou un arrêt forcé : rien ne reste en mémoire, rien ne bloque une mise à jour, la base se répare.
- Les rôles et les schémas que les migrations attendent (`auth`, `storage`, `extensions`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sous Windows : base créée, lue par l'aiguilleur, fermée, rouverte avec ses données.
- [x] Postgres tué en pleine marche : la base revient seule.
- [x] Fermeture : aucun processus après 5 s.
- [x] Sans l'interrupteur, l'app démarre comme avant.

**Dépend de.** V5-66.

**Ce qui a été fait** (1er janvier 2027, PR 923, ADR 0232).

- `poste/src/base` (sans Electron) : `postgres.ts`, `donnees.ts` (PostgREST), `aiguilleur.ts`, `base.ts` qui les ouvre et les ferme ensemble ; `poste/src/noyau/baseLocale.ts` pour ce qui se teste seul. L'interrupteur est la variable `POSTE_BASE=1`, posée par le seul essai de l'installateur.
- **Essai** : `npm run essayer:base`, lancé par l'action à chaque PR qui touche au poste, dans un dossier au nom accentué. Il crée, lit, tue Postgres, tue PostgREST, tue l'app, rouvre, perd le secret.
- **Mesuré sous Windows** : création 3 s, ouverture 0,6 s, retour après une panne 1 s, fermeture 0,4 s, 66 Mo de mémoire propre avec une base presque vide. Les 211 migrations passent sur ce socle (essayé sous Linux, 4 s).
- **Un défaut plus ancien, trouvé en chemin** : la dernière fenêtre fermée redemandait à quitter, et l'app partait sans attendre l'arrêt du serveur. Sans suite jusqu'ici, puisque Windows arrêtait le serveur avec elle ; avec la base, Postgres restait en marche. L'app attend maintenant que tout soit arrêté.
- **Le tri et les accents** : une base créée avec les réglages simples aurait perdu les lettres accentuées dans la recherche approchée. L'essai le vérifie.

**Limite.** Une demande en cours au moment où Postgres tombe échoue une fois ; les suivantes attendent son retour.
