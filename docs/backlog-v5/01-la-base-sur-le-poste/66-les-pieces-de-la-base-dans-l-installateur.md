# ☑ V5-66 — Les pièces de la base dans l'installateur · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Une base s'ouvre avec les pièces installées et les quatre extensions s'y créent.
- [x] L'installateur reste sous les 250 Mo de la spec §6.
- [x] Une empreinte fausse arrête la construction.

**Dépend de.** V5-1, V4-5.

**Ce qui a été fait** (1er janvier 2027, PR 923, ADR 0232).

- `poste/pieces.json` (versions, adresses, empreintes), `poste/scripts/pieces.mjs` (`npm run pieces`, sous Windows), gardé en cache par l'action « Installateur ». Une empreinte différente arrête tout avant la première extraction.
- **Postgres vient de la construction d'EnterpriseDB**, et non du paquet `embedded-postgres` de V5-1 : elle apporte `psql` et de quoi compiler `vector` contre la même version.
- **Les bibliothèques C de Microsoft sont jointes** : un Windows neuf ne les a pas, et la machine de GitHub l'aurait caché.
- **Mesuré sous Windows** : 130 Mo de pièces, installateur de 173 Mo (140 avant, cible 250), installation silencieuse en 72 s (67 avant). Les pièces se construisent en 40 s.
