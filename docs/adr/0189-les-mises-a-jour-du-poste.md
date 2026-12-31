# 0189 — Les mises à jour du poste : une étiquette publie, l'app propose après l'ouverture

**Date :** 2026-12-27
**Statut :** acceptée (V4-6). Suit l'ADR 0142, point 5, et l'ADR 0188. Point 3 amendé par l'ADR 0197 : chaque fusion publie. Point 2 amendé par l'ADR 0217 : dans l'écran de démarrage, sans question.

## Contexte

Publier une version doit suffire : chaque poste la propose et l'installe, sans jamais retarder ni interrompre une partie. L'exécutable n'est pas signé.

## Options

- **L'outil.** electron-updater (MIT, 0,6 Mo, huit petites dépendances), de la même famille qu'electron-builder ; ou à la main : lire les versions de GitHub, reprendre un téléchargement, vérifier la somme, remplacer un programme ouvert. C'est la partie où une erreur casse l'app de tout le monde.
- **Où le dire.** A, une fenêtre du système, après l'ouverture. B, un bandeau dans l'app : il faudrait un pont entre la page et l'ordinateur, que la spec interdit (P5). C, l'écran de démarrage : il ferait attendre.

## Décision

1. **electron-updater**, seule dépendance livrée du poste.
2. **A.** Deux questions, « Télécharger » puis « Redémarrer ». Refuser la seconde installe à la fermeture. Trois secondes au plus pour savoir ; sans réponse, silence.
3. **Une étiquette `vX.Y.Z` sur `master`** déclenche la même action que les PR, essais compris, puis un second travail, seul à pouvoir écrire, dépose l'installateur. Aucun secret au-delà du jeton de GitHub.
4. **L'essai de mise à jour est réel** : à chaque PR qui touche `poste/`, l'app installée refuse un fichier dont la somme est fausse, puis passe à la version suivante.

## Conséquences

- La somme SHA-512 protège d'un fichier abîmé, pas d'une personne qui aurait la main sur le dépôt : la double authentification du compte GitHub en est la garde.
- Une version ratée se corrige par la suivante ; l'app ne redescend pas.
- « La base est plus ancienne que l'app » se dit déjà au démarrage (ADR 0188, témoins).
