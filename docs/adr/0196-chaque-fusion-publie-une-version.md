# 0196 — Chaque fusion qui change l'app publie une version

**Date :** 2026-12-30
**Statut :** acceptée (décision de l'auteur). Amende l'ADR 0189, point 3.

## Contexte

L'ADR 0189 publiait sur une étiquette posée à la main. Aucune ne l'a été : l'app installée cherchait une mise à jour à chaque lancement et n'en trouvait jamais. L'auteur veut une version à chaque fusion.

## Options

- **Une étiquette à la main** : un geste de plus à chaque ticket, donc oublié.
- **Une version par jour** : proposée, puis écartée par l'auteur.
- **À chaque fusion**, par la même action GitHub, essais Windows compris.

## Décision

1. Un `push` sur `master` publie, sauf si seuls de la documentation, des tests ou l'outillage ont changé depuis la dernière version : l'app serait la même.
2. Le numéro vient de la dernière étiquette, plus un. `poste/package.json` ne l'emporte que s'il est en avance. Aucun commit automatique sur `master`.
3. La base en ligne est interrogée avant de publier, avec les témoins que l'app emploie à son démarrage. S'il manque une migration, rien n'est publié.
4. L'étiquette ne déclenche plus rien : elle est posée par l'action, à la fin.

## Conséquences

- Un poste ne prend que la dernière version, quel que soit le nombre de versions sautées.
- Une fusion ratée peut atteindre les postes en un quart d'heure ; seuls les essais de l'action la retiennent. On corrige par la fusion suivante.
- Une migration qui ne change qu'une fonction ne laisse pas de témoin : elle doit être appliquée avant la fusion.
