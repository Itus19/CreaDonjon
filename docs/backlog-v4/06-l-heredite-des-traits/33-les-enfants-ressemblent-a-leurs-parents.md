# ☑ V4-33 — Les enfants ressemblent à leurs parents, dans les familles connues · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [06-l-heredite-des-traits](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une dynastie dont chaque membre tire ses traits au hasard n'a pas d'air de famille. Une fois le ticket fait, toute personne dont les parents sont connus du moteur tire ses traits d'après eux : rois, reines et figures de l'histoire du monde (V3.2-200), et l'héritier ou l'héritière du personnage (ADR 0130).

**À faire.**
- Dans `src/core`, tests d'abord : pour chaque trait, l'enfant prend le plus souvent celui d'un parent, parfois une valeur voisine, rarement une valeur de la répartition de son lieu (un aïeul qui ressort). Des poids simples, les mêmes pour tous les traits ; pas de dominance ni de gènes cachés.
- Un parent inconnu compte comme la répartition du lieu.
- Les figures de l'histoire tirent leurs traits dans l'ordre des générations, à graine fixe.
- Le portrait (V4-31) peut dire la ressemblance quand le parent est connu du personnage : le moteur la donne comme un fait (« les yeux de sa mère »).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Deux parents aux yeux bruns ont le plus souvent des enfants aux yeux bruns (test sur mille tirages).
- [x] Une dynastie d'Anteau garde un trait reconnaissable sur trois générations (test sur la graine).
- [x] L'héritier ou l'héritière du personnage tire ses traits de lui et de l'autre parent, s'il est connu.

**Dépend de.** V4-31 ; V4-32 pour la répartition du lieu.

**Ce qui a été fait** (28 décembre 2026).
- **La règle** (`src/core/worldgen/traits.ts`, `specs/histoire-du-monde.md` §15.5) : pour chacun des cinq traits qui se transmettent, 80 % celui d'un parent, 12 % une valeur voisine, 8 % la répartition du lieu. Un parent inconnu compte comme le lieu. Un parent aux cheveux blancs transmet ceux de sa jeunesse.
- **D'où viennent les parents** : les liens `parent_of` du wiki, sur toute l'ascendance écrite (`src/server/services/traitsDeFamille.ts`). La page l'emporte : l'encadré, puis une couleur que la description nomme (« yeux verts »). Le paragraphe écrit par l'IA n'est jamais relu.
- **Où cela joue** : un PNJ rencontré ; un enfant né pendant une absence (teint, cheveux, yeux) ; l'héritier ou l'héritière, là où sa page ne dit rien ; les figures de l'histoire, dès la naissance de leur page (au MJ seul ; en solo, leurs traits se montrent quand on les rencontre).
- **Les maisons** : une lignée à graine fixe, génération par génération, où l'on se marie entre cousins et cousines. Avec un conjoint tiré au hasard, 14 maisons d'Anteau sur 19 gardaient un trait ; ainsi, 18 sur 19.
- **Anteau n'est pas dans le dépôt** : le test porte sur 200 maisons à graine fixe (plus de 95 % gardent un trait sur trois générations), la mesure sur la vraie carte s'est faite à la main. Aujourd'hui aucune des 130 figures d'Anteau n'est d'une maison, et ses souverains et souveraines n'ont pas de page : la ressemblance des dynasties se verra quand une figure de maison naîtra.
- **La ressemblance** se dit dans le portrait (« les yeux d'Anselma »), avec ou sans modèle, si la filiation est visible et le parent déjà rencontré (ou le personnage joué). Une filiation secrète ne se lit jamais sur un visage. L'ouverture après un héritage la reçoit aussi.
- Aucune migration SQL.
