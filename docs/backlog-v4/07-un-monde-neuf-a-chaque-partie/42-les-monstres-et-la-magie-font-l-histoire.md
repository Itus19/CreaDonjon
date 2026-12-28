# ☑ V4-42 — Les monstres et la magie font aussi l'histoire · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire est faite aujourd'hui par des États et des peuples. Une fois le ticket fait, des puissances qui ne sont ni l'un ni l'autre y pèsent : un dragon qui s'installe, un archimage, une terre hantée, et la magie change la façon dont une société traverse une crise.

**À faire.**
- **Fable d'abord** : la section de la spec, avec une liste courte de genres de puissances et ce que chacune fait à une région.
- **Les puissances** : une créature ou une personne hors du commun s'installe, à graine fixe et pour une cause (une ruine, une richesse, une guerre) ; elle dépeuple, rançonne, protège ou règne ; elle a une fin (tuée, endormie, partie), et laisse un lieu.
- Les créatures viennent des monstres du ruleset ; ce ticket n'en invente aucune et ne fixe aucun chiffre de règle.
- **La magie dans la société** : une part de gens qui la pratiquent, par ville, liée aux mœurs et aux institutions (V4-39) ; elle ouvre des réponses aux crises (V4-36 : soigner une épidémie, nourrir une ville) et en cause d'autres (un sortilège qui tourne mal).
- **Les terres marquées** : un lieu maudit ou sacré reste vide ou attire, pendant des siècles.
- **L'empreinte magique** (V4-98) : rendre ces faits (guerre de mages, catastrophe magique, puissance, lieu marqué) dans `faitsMagiques` (`src/core/nature/empreinte.ts`) ; leurs forces et leurs rythmes y sont déjà.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur vingt graines, des puissances apparaissent, durent et finissent, chacune avec une cause au journal (test).
- [x] Une région tenue par une puissance hostile perd population et commerce, puis se repeuple après sa fin (test).
- [x] Une ville riche en magie ne répond pas comme une autre à la même épidémie, en moyenne (test).

**Dépend de.** V4-36.

**Ce qui a été fait** (28 décembre 2026). La spec est `histoire-du-monde.md` §26, écrite par Opus (Gab n'étant pas là pour lancer Fable).
- Une couche de plus dans la simulation (`history/sim/puissances.ts`), et son catalogue fermé (`worldgen/puissances.ts`) : cinq genres de puissances, quatre conduites, trois fins, chacune avec une cause au journal.
- La magie de chaque ville, liée à ses mœurs, à sa foi, à une source naturelle, à une école ou à un interdit. V4-39 (les institutions) y ajoutera les siennes dans `cibleDeMagie`.
- Cinq réponses de plus aux crises, dont trois qui demandent des mages, et une crise de plus : le sortilège qui tourne mal.
- Les terres maudites et sacrées, et les quatre genres de faits de l'empreinte magique (V4-98).
- Au présent : trois lignes sur la page d'une ville, un secret pour le récit, deux causes de menace, un genre de lieu d'aventure (l'antre), et les mages de l'histoire pour les artefacts (le tirage provisoire de V4-51 est remplacé).
- Un défaut plus ancien corrigé : deux guerres nées la même année entre les mêmes États.
