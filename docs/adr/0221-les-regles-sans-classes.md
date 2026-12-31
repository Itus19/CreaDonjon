# ADR 0221 — Les règles sans classes : des heures de pratique, une magie composée

**État** : acceptée le 31 décembre 2026 (V4-431). Prolonge les ADR 0152 (un seul vocabulaire d'effets) et 0219 (le profil `sans_classes`).

## Contexte

L'auteur veut ses propres règles, sur les dés de D&D 2024 : aucune classe, tout s'apprend par la pratique, le temps est la monnaie ; aucune liste de sorts fermée, on compose et on découvre. Les PNJ et les créatures suivent les mêmes règles. Elles doivent valoir en solo, à la table et à distance.

## Options

1. **Un moteur à part** pour ces règles. Deux moteurs à tenir, deux fiches, deux magies.
2. **Les mêmes pièces, lues autrement** : la compétence remplace la classe comme source des aptitudes, un sort composé produit la même charge d'effets qu'un sort écrit.

## Décision

L'option 2, avec les choix de l'auteur :

- **On garde des heures, jamais un niveau** (règle 16). Le niveau `n` coûte `10 × 1,5ⁿ` heures ; aucun plafond écrit, le temps borne. Les espèces à longue vie sont plus fortes, sans correction.
- **Plus de caractéristiques** : quatre compétences de fond (Vigueur, Réflexes, Volonté, Puissance). Les armes vont par groupe. Pas de rouille. Une langue est une compétence.
- **Les aptitudes se rattachent à `(compétence, niveau)`** ; l'exécuteur d'effets ne change pas.
- **Un sort composé (intention × élément × réglages) devient une charge du vocabulaire commun.** Il ne peut changer que ce que le moteur suit ; une poignée qui manque est une brique à créer, jamais un effet décrit. L'IA ne décide de rien (règle 8).
- **Deux puits** : la Canalisation (soi) et un Lien par protecteur (foi, pacte), dont le prix est une obligation.
- **Les listes sont des données du ruleset de l'auteur**, hors de Git. Les réglages passent par le registre du début de partie (V4-417). Les sorts connus au départ suivent la source du domaine `magie` : tout le grimoire avec « les règles », des recettes nées de l'histoire avec « le monde ».
- **Tous les styles de jeu** : le journal de pratique a deux entrées, le moteur et le MJ.

## Conséquences

- Un stockage nouveau (les heures par entité et par compétence) : changement de schéma, annoncé dans V4-432.
- Les règles à classes ne changent pas : tout se lit d'après le profil du ruleset de la partie.
- Les chiffres (points de vie, réserves, coûts) sont un point de départ, réglé par un banc (V4-436).
- Spec : `specs/regles-sans-classes.md`. Tickets : `docs/backlog-v4/19-les-regles-sans-classes/`.
