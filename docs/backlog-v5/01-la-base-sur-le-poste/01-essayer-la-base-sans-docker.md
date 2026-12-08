# ☐ V5-1 — Essayer la base sur le poste sans Docker, pour chiffrer la suite · `M` · sans modèle IA · Modèle conseillé : Opus (essai, sans code livré)

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-258, puis V4-9

**Objectif.** La suite visée (ADR 0142, point 7) est une base embarquée dans l'installateur : hors ligne pour tout le monde, sans Docker. Deux voies existent, estimées à 8 à 12 tickets et à plus de 30 : il faut un essai pour savoir laquelle est réaliste avant d'écrire ces tickets.

**À faire.**
- Voie 1 : faire tourner sous Windows, sans Docker, un Postgres avec les extensions de la règle 24 (`pgcrypto`, `pg_trgm`, `unaccent`, `vector`) et les services dont l'app a besoin (accès aux données, comptes, fichiers), puis l'app contre eux. Noter ce qui marche, ce qui manque, la mémoire et la taille sur le disque.
- Voie 2 : dire, d'après le code, ce que coûterait une base intégrée (réécriture de `src/server/repos/`, RLS et fonctions `security definer` à reprendre), sans la commencer.
- Tout se fait dans un dossier d'essai hors du dépôt ; rien n'est livré. Aucune dépendance ajoutée au projet.
- *Ajout du 8 décembre (V4-15).* La mémoire de la base se compte **contre** le modèle d'IA : mesurer la voie 1 avec le modèle recommandé par V4-16 chargé, et dire si l'extension `vector` reste nécessaire d'après la décision de V4-27 sur le rappel du wiki.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un compte rendu dans ce ticket : ce qui a tourné, les mesures, et une estimation en tickets pour chaque voie.
- [ ] Une recommandation, à soumettre à l'auteur.

**Dépend de.** V4-5 (pour savoir dans quoi la base s'embarquerait).

**Ce qui a été fait** (à remplir à la clôture).
