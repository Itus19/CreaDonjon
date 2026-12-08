# ☐ V4-33 — Les enfants ressemblent à leurs parents, dans les familles connues · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [06-l-heredite-des-traits](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une dynastie dont chaque membre tire ses traits au hasard n'a pas d'air de famille. Une fois le ticket fait, toute personne dont les parents sont connus du moteur tire ses traits d'après eux : rois, reines et figures de l'histoire du monde (V3.2-200), et l'héritier ou l'héritière du personnage (ADR 0130).

**À faire.**
- Dans `src/core`, tests d'abord : pour chaque trait, l'enfant prend le plus souvent celui d'un parent, parfois une valeur voisine, rarement une valeur de la répartition de son lieu (un aïeul qui ressort). Des poids simples, les mêmes pour tous les traits ; pas de dominance ni de gènes cachés.
- Un parent inconnu compte comme la répartition du lieu.
- Les figures de l'histoire tirent leurs traits dans l'ordre des générations, à graine fixe.
- Le portrait (V4-31) peut dire la ressemblance quand le parent est connu du personnage : le moteur la donne comme un fait (« les yeux de sa mère »).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Deux parents aux yeux bruns ont le plus souvent des enfants aux yeux bruns (test sur mille tirages).
- [ ] Une dynastie d'Anteau garde un trait reconnaissable sur trois générations (test sur la graine).
- [ ] L'héritier ou l'héritière du personnage tire ses traits de lui et de l'autre parent, s'il est connu.

**Dépend de.** V4-31 ; V4-32 pour la répartition du lieu.

**Ce qui a été fait** (à remplir à la clôture).
