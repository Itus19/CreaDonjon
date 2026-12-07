# ☐ V4-9 — Essayer la base sur le poste sans Docker, pour chiffrer la suite · `M` · sans modèle IA · Modèle conseillé : Opus (essai, sans code livré)

Thème : [02-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-258

**Objectif.** La suite visée (ADR 0142, point 7) est une base embarquée dans l'installateur : hors ligne pour tout le monde, sans Docker. Deux voies existent, estimées à 8 à 12 tickets et à plus de 30 : il faut un essai pour savoir laquelle est réaliste avant d'écrire ces tickets.

**À faire.**
- Voie 1 : faire tourner sous Windows, sans Docker, un Postgres avec les extensions de la règle 24 (`pgcrypto`, `pg_trgm`, `unaccent`, `vector`) et les services dont l'app a besoin (accès aux données, comptes, fichiers), puis l'app contre eux. Noter ce qui marche, ce qui manque, la mémoire et la taille sur le disque.
- Voie 2 : dire, d'après le code, ce que coûterait une base intégrée (réécriture de `src/server/repos/`, RLS et fonctions `security definer` à reprendre), sans la commencer.
- Tout se fait dans un dossier d'essai hors du dépôt ; rien n'est livré. Aucune dépendance ajoutée au projet.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un compte rendu dans ce ticket : ce qui a tourné, les mesures, et une estimation en tickets pour chaque voie.
- [ ] Une recommandation, à soumettre à l'auteur.

**Dépend de.** V4-5 (pour savoir dans quoi la base s'embarquerait).

**Ce qui a été fait** (à remplir à la clôture).
