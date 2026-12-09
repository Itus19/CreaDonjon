# ADR 0153 — La fiche de don : un bloc d'identité, des prérequis en conditions, la hausse en brique

- Statut : proposée (V4-56, 9 décembre 2026)
- Contexte du ticket : `docs/backlog-v4/05-toutes-les-regles-jouables/56-des-fiches-de-dons-et-d-aptitudes-standard.md`

## Contexte

Un don n'était qu'une fiche `feature` comme une aptitude de classe. Sa catégorie (origine, général, style de combat, faveur épique) ne vivait que dans `source_raw.type`, une donnée brute de l'import que personne ne pouvait saisir ni surcharger. Ses prérequis étaient des textes (« Niveau 4 ou plus ») que le moteur montrait sans les vérifier, et une deuxième lecture, sur `source_raw`, ne savait lire que la forme 2014. La hausse de caractéristique d'un don (+1, au choix, maximum 20 ou 30) et la reprise d'un don n'avaient aucune forme.

## Options

1. Tout mettre dans le bloc `prerequisites` (catégorie comprise).
2. Un bloc d'identité `feat` (catégorie, reprise), `prerequisites` en version 2 (conditions), la hausse comme brique du bloc `choices` existant.
3. Un bloc `feat` qui porte tout : catégorie, prérequis, hausse, reprise.

## Décision

Option 2. Le bloc `feat` (`category`, `repeatable.distinct_choice`) est le seul bloc nouveau. `prerequisites` passe en version 2 : `all`, une liste de conditions fermées (`level`, `ability` avec alternatives, `capability` : `spellcasting`, `pact_magic`, `fighting_style`, `armor_training`, et `text` pour ce que le moteur ne sait pas lire, qui ne bloque jamais). La relecture v1 → v2 (`featBlocks.ts`) lit les tournures de l'import et du Manuel saisi. La hausse est le choix `ability` déjà existant, avec `increase` (`amount`, `max`) ; le plafond relevé d'une faveur épique passe par `Modifier.cap`. La catégorie garde les valeurs déjà écrites par l'import et les choix (`fighting-style`), pour ne pas réécrire chaque fiche de choix.

Les prérequis restent dans leur propre bloc parce qu'ils serviront à d'autres fiches (sous-classe, objet à harmonisation, V4-57 et V4-59) ; la hausse reste dans `choices` parce qu'un historique ou une espèce maison la porte de la même façon.

## Conséquences

- Une seule lecture des prérequis (le bloc) ; `mapPrerequisites` sur `source_raw` disparaît.
- La création de personnage juge un don choisi (`resolveChoices` avec `prerequisiteFacts`) : prérequis manquant, don déjà pris, même réponse au choix nommé ; elle le dit. La fiche calculée signale un prérequis qui ne tient plus.
- La liste des dons d'une catégorie se lit dans le bloc `feat` : il faut réimporter les dons du SRD et convertir les fiches personnelles (`scripts/convertir-fiches-de-don-v4-56.ts`) juste après la fusion, sinon les choix de don sont vides.
- L'état garde son bloc `condition_effects`, qui reçoit en plus `effect` (l'effet qui dure de V4-105) ; le moteur lira la fiche d'abord dans V4-121.
