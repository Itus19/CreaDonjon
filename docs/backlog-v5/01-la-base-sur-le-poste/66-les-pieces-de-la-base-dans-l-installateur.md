# ☐ V5-66 — Les pièces de la base dans l'installateur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'essai V5-1 a montré qu'une base complète tourne sous Windows sans Docker. Une fois le ticket fait, l'installateur emporte ses pièces : Postgres 17 allégé, l'extension `vector` et PostgREST. Rien ne s'en sert encore, aucune partie ne change.

**À faire.**
- Une liste des pièces avec leur version, leur adresse et leur empreinte SHA-256 ; un téléchargement dont l'empreinte diffère arrête la construction.
- Postgres réduit à ce que l'app emploie : le serveur, `initdb`, `pg_ctl`, `psql`, leurs bibliothèques, les données de langue utiles, les extensions de la règle 24 et elles seules.
- `vector` compilé sur la machine Windows de GitHub, puis gardé en cache tant que la liste ne change pas.
- Les licences de chaque pièce dans le paquet et dans `NOTICE.md`.
- L'essai d'installation ouvre une base avec les pièces **installées**, sans Git, ni Node, ni Postgres à leur portée.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une base s'ouvre avec les pièces installées et les quatre extensions s'y créent.
- [ ] L'installateur reste sous les 250 Mo de la spec §6.
- [ ] Une empreinte fausse arrête la construction.

**Dépend de.** V5-1, V4-5.

**Ce qui a été fait** (à remplir à la clôture).
