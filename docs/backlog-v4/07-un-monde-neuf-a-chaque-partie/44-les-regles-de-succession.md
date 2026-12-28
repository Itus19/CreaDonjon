# ☑ V4-44 — Les règles de succession et de famille · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les lignées existent (`lineages.ts`), mais toutes se succèdent de la même façon. Une fois le ticket fait, chaque peuple a ses règles de succession et d'alliance, et elles fabriquent des crises.

**À faire.**
- Par peuple ou par État, à graine fixe et liées aux mœurs (V4-35) : l'aîné hérite, partage entre héritiers, élection, désignation ; qui peut régner.
- Conséquences : une régence, une crise de succession, un royaume partagé qui éclate, deux couronnes réunies par mariage. Chacune a sa cause au journal.
- Les familles notables se lient par mariage ; les traits de leurs enfants suivent V4-33.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un royaume à partage se divise plus souvent qu'un royaume à aînesse (test sur vingt graines).
- [x] Une crise de succession a toujours une cause lisible (test).

**Dépend de.** V4-35.

**Ce qui a été fait** (27 décembre 2026, spec `specs/histoire-du-monde.md` §23).
- Quatre lois de succession et trois façons de dire qui peut régner, tirées d'après les mœurs de la capitale ; régences, crises, partages, unions et mariages, chacun avec sa cause au journal.
- Les maisons suivent la loi : élues ou désignées sans usurpation, renversées plus souvent après une crise ; les règnes d'après le présent finissent aux dates jouées.
- Le trône au présent : une ligne du bloc « Ville », la section « Histoire » de l'État, le récit et les rumeurs.
- Les traits des enfants restent à V4-33, qui n'est pas encore codé : les traits hérités n'existent pas.