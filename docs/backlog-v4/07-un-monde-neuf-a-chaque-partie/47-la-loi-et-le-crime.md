# ☑ V4-47 — La loi et le crime · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce qui est interdit et comment on punit ne varient pas d'une ville à l'autre. Une fois le ticket fait, chaque ville a ses lois, tirées de ses mœurs et de son histoire, et le personnage les rencontre dès qu'il vole une bourse.

**À faire.**
- Par ville ou par État : quelques interdits et leur peine (amende, bannissement, geôle, mort), le zèle de la garde, la corruption, qui échappe à la justice (rang, V4-39).
- Ils découlent des mœurs (V4-35), du régime (`regime.ts`) et des traces laissées par les crises (V4-36).
- En partie : un acte vu (hauts faits, V3.2-166) reçoit la suite que la loi du lieu prévoit, décidée par le moteur ; la captivité reste racontée avec des jets ordinaires (décision de l'auteur, 28 novembre).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le même vol n'a pas la même suite dans deux villes de mœurs opposées (test).
- [x] La page d'une ville dit ses lois connues du personnage, en mots.

**Dépend de.** V4-35.

**Ce qui a été fait** (28 décembre 2026, spec `specs/vie-du-monde.md` §18).
- Chaque ville a sa loi, calculée : sept délits, cinq peines, le zèle de la garde, sa corruption et qui lui échappe. Elle suit les mœurs, le régime et les traces des crises.
- En partie, un délit vu peut amener la garde. Elle exige, attend, et chaque réponse (payer, soudoyer, se rendre, partir, refuser) a une suite décidée par le moteur ; la captivité reste racontée.
- La page d'une ville dit les lois que le personnage connaît (esquisse A), apprises en les demandant ou en les heurtant ; le bloc « Ville » les dit toutes au MJ.
- V4-39 n'est pas codé : le rang se lit pour l'instant sur le train de vie (V4-97).
- Aucune migration.
