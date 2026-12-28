# ☑ V4-243 — L'import lit les cartes d'Azgaar 1.164 · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Trouvé en faisant l'étude V4-38 : l'import refusait toute carte de la version d'Azgaar en ligne (1.164.0), avec le message « carte illisible ». Les noms de lieux et les biens y ont changé de forme.

**Critères d'acceptation**
- [x] Une carte exportée d'Azgaar 1.164 se lit, et l'histoire tourne dessus (test, et quatre cartes réelles).
- [x] Une carte de 1.159 donne exactement le même monde qu'avant.

**Dépend de.** Rien.

**Ce qui a été fait** (28 décembre 2026).
- **Les bases de noms** : un peuple nomme la sienne par un identifiant (« english »), plus par un rang ; les noms de lieux sont une liste. Les deux formes se lisent.
- **Les biens** : ils se produisent par climat de Köppen, plus par biome. Le rendement d'un biome est la moyenne de ses cellules.
- **Les distances** : une carte faite dans un navigateur en anglais est en milles ; l'import prenait ses milles pour des kilomètres. Elles se convertissent (et avec elles les durées de voyage).
- **Vérifié** : le monde tiré d'Anteau est identique, octet pour octet. Quatre cartes neuves (653 à 1 235 villes) se lisent et portent 1 000 ans d'histoire.
