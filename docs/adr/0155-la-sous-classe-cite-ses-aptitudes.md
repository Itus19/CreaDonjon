# ADR 0155 — La sous-classe cite ses aptitudes ; sorts toujours préparés et colonne propre en blocs

- Statut : proposée (V4-57, 10 décembre 2026)
- Contexte du ticket : `docs/backlog-v4/05-toutes-les-regles-jouables/57-des-fiches-de-classes-et-sous-classes-standard.md`

## Contexte

Une classe cite ses aptitudes par renvoi (`class_progression`, colonne `features`), chacune étant une fiche `feature`. Une sous-classe, elle, recopiait les siennes dans son bloc `subclass_features` (nom, niveau, texte, puis `modifiers`, `spells`, `grants` ajoutés par V3.1-117), et la mécanique SRD vivait à part, dans `data/srd/subclasses-2024.json`. Pour rendre une aptitude de sous-classe jouable (ressource, activation), il fallait en plus créer à la demande une fiche `feature` de même nom (V3.1-202, `AptitudesJouables`) : deux sources pour une même aptitude. Les sorts toujours préparés (domaine, serment, cercle) n'avaient pas de bloc, et une table propre à une sous-classe (dés psioniques, dés de supériorité) n'avait que `custom_table`.

## Options

1. Garder l'aptitude dans la sous-classe et y ajouter chaque brique jouable (activation, ressources…).
2. Faire de chaque aptitude de sous-classe une fiche `feature`, citée par la sous-classe comme la classe cite les siennes.

## Décision

Option 2.

- `subclass_features` passe en **version 2** : `features`, une liste de renvois `{ feature, level }` (niveau de classe), et facultativement `columns` (`key` en `snake_case`, `label`, `kind` `value` ou `die`) et `rows` (`level`, `values`), une colonne propre à la sous-classe. La v1 se relit par `subclassFeaturesV1ToV2` (`blockVersions.ts`) quand la fiche porte la table brute de l'import ; sinon elle est écartée et signalée, et `scripts/convertir-sous-classes-v4-57.ts` la réécrit en base.
- Un bloc nouveau, **`granted_spells`** (`spells` : `key`, `at_level`, `always_prepared`), sur la fiche de l'aptitude : les sorts toujours préparés d'un domaine, d'un serment, d'un cercle, et demain ceux d'un don. Le niveau est celui de la classe quand l'aptitude vient d'une classe ou d'une sous-classe, celui du personnage sinon.
- La colonne propre se fond dans la progression de la classe quand la sous-classe est choisie (`mergeProgressions` : une colonne de la classe n'est jamais écrasée) ; une ressource la lit par `column.<clé>`. « Cette colonne alimente une ressource » est déduit (une ressource dont le maximum lit la colonne), jamais stocké.
- La clé d'un choix d'aptitude de sous-classe ne change pas (`<sous-classe>.<aptitude>.<choix>`, `subclassChoiceKey`) : les personnages existants gardent leurs réponses.
- Clés des fiches d'aptitude : celles de l'import SRD (`life-preserve-life`) ; pour le contenu personnel et les sous-classes maison, `<sous-classe>-<identifiant du nom>` (`subclassFeatureEntryKey`), la clé que V3.1-202 donnait déjà aux fiches créées à la demande, qui sont donc reprises telles quelles.

## Conséquences

- Une seule source par aptitude : sa fiche. La mécanique SRD des sous-classes rejoint `modifiers-2024.json`, `choices-2024.json` et `granted-spells-2024.json` ; `subclasses-2024.json`, la route « rendre jouable » et `AptitudesJouables` disparaissent.
- Le formulaire de sous-classe maison écrit la sous-classe et une fiche par aptitude (texte et sorts toujours préparés), en attendant l'éditeur de V4-63.
- Après la fusion : réimporter `Classes,Subclasses,Features` du SRD, puis lancer `scripts/convertir-sous-classes-v4-57.ts --write` (36 sous-classes personnelles, 176 fiches à créer, 8 déjà là).
- Les traductions françaises de `subclass_features` (v1) sont ignorées (`UNTRANSLATED_BLOCK_TYPES`) : le nom traduit vient de la fiche d'aptitude.
