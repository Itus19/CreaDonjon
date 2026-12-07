# ☑ V3.2-183 — Saisir l'âge à la création, et l'année de naissance suit · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'étape « Identité » de la création de personnage, le champ « Âge » affiche « — » et refuse tout chiffre (retour de l'auteur, 7 décembre 2026, en créant un personnage dans le monde Anteau). Le champ n'est modifiable que si le monde a une date du jour réglée, et ce monde n'en a pas. Une fois le ticket fait, l'âge se saisit toujours ; avec une date du jour, il écrit l'année de naissance, et changer l'année recalcule l'âge.

**À faire.**
- `lib/ui/naissance.ts` (nouveau, pur) : `ageAffiche`, `patchAge`, `patchAnneeNaissance`, `patchJourMois`, la logique des champs de naissance sortie du composant pour être testée.
- `components/blocks/CharacterSheetHeader.tsx` (`BirthFields`, partagé par la fiche et l'assistant) : « Âge » et « Année de naissance » toujours visibles et modifiables. Saisir l'âge ne fabrique plus de jour ni de mois de naissance (avant : le 1er du premier mois).
- Sans date du jour : l'âge saisi se garde dans l'ancien champ `age` (ADR 0063 le garde lisible), l'année à part, et une ligne dit pourquoi les deux ne se suivent pas.
- `src/core/genealogy/lifeDates.ts` : `ageFromCharacter` préfère l'âge dérivé de la naissance à l'ancien champ, qui devient le repli (règle 16).
- `components/blocks/CharacterCreatorWizard.tsx` : retire le champ « Nom affiché (si le prénom est vide) », reste d'avant la séparation prénom/nom (choix de l'auteur, 7 décembre). Le nom de l'entité est « Prénom Nom » ; une fiche existante dont le bloc n'a ni prénom ni nom reprend son nom actuel dans Prénom.
- Planche « Identité » du catalogue (`docs/catalogue/Fiche.dc.html`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Avec une date du jour, saisir 25 ans écrit l'année de naissance ; saisir une année recalcule l'âge ; un anniversaire connu décale l'année d'un an s'il n'est pas encore passé (`lib/ui/naissance.test.ts`).
- [x] Sans date du jour, l'âge saisi s'écrit et s'affiche ; l'année se saisit sans l'effacer (`lib/ui/naissance.test.ts`).
- [x] Une naissance datable l'emporte sur l'ancien champ pour les garde-fous du récit (`src/core/genealogy/lifeDates.test.ts`).
- [ ] À l'écran : l'étape « Identité » n'a plus de champ « Nom affiché » ; l'assistant lancé sur une fiche ancienne montre son nom dans Prénom.
- [ ] À l'écran : dans l'assistant de création, taper un âge, voir l'année de naissance se remplir (monde avec date du jour), puis changer l'année et voir l'âge suivre.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026, fil « Corriger l'âge à la création de personnage ». Fichiers ci-dessus ; les trois premiers critères sont vérifiés par les tests cités. Le monde Anteau, importé d'Azgaar, n'a pas de date du jour : l'import ne la règle pas, alors que la carte connaît son année présente. C'est repris par V3.2-184, avec le choix du calendrier.
