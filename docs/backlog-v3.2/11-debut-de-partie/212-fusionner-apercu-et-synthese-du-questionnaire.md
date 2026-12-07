# ☑ V3.2-212 — Fusionner l'aperçu et la synthèse du questionnaire de psyché · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** L'auteur s'attendait, à la fin du questionnaire, à voir les blocs de psyché et de valeurs avec leurs radars. Ils existaient, mais sur l'écran d'après (« en un coup d'œil », V3.2-134), une fois la fiche déjà écrasée. Une seule étape, avec tout ce que font les deux (esquisse A choisie par l'auteur, 7 décembre).

**À faire.**
- `SynthesePsyche` devient une présentation pure : elle reçoit les données (pôles, aspirations, intérêts, intimité) et des boutons en `children`.
- L'étape `apercu` de `QuestionnairePsyche` l'affiche à partir des réponses, **avant** d'écrire : caractère (identité de la fiche), radars, aspirations, intérêts, intimité.
- Boutons : « Appliquer et continuer » (la suite `?suite=`), « Appliquer et ouvrir la fiche » (hors suite `fiche`), « Recommencer ». « Passer le questionnaire » reste en haut.
- La page `synthese` est supprimée ; `appliquerQuestionnaireAction` redirige directement. L'identité vient de `lib/questionnaire/identite.ts`, lue par la page du questionnaire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'étape finale montre les deux radars, les aspirations, les intérêts et l'intimité de ce qui sera écrit.
- [x] Rien n'est écrit avant le clic sur « Appliquer ».
- [x] Les trois suites (ouverture, joueur, fiche) et « ouvrir la fiche » mènent au bon endroit.
- [ ] Regardé à l'écran, deux tailles.

**Dépend de.** V3.2-134, V3.2-36.

**Ce qui a été fait.** 7 décembre. Typecheck, lint et tests de la psyché verts. Pas encore regardé en navigateur.
