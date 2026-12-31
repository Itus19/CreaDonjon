# 0217 — La mise à jour se fait dans l'écran de démarrage, avant d'ouvrir

**Date :** 2026-12-31
**Statut :** acceptée (demande de l'auteur). Amende l'ADR 0189, point 2.

## Contexte

Deux fenêtres de Windows posaient des questions après l'ouverture : hors du style de l'app, et presque à chaque lancement depuis que chaque fusion publie (ADR 0197). Sur le poste de l'auteur, le premier lancement d'une version dépassait aussi la minute.

## Options

- **Garder les questions, dans un bandeau de l'app** : il faudrait un pont entre la page et l'ordinateur, que la spec interdit (P5).
- **Télécharger derrière le jeu, installer à la fermeture** : discret, mais on joue toujours avec une version de retard.
- **Avant d'ouvrir, dans l'écran de démarrage**, avec une sortie.

## Décision

1. L'écran de démarrage cherche, télécharge avec une barre, installe et rouvre, sans question. Le serveur de l'app n'est pas encore lancé : aucun fichier n'est tenu ouvert.
2. « Jouer sans attendre » ouvre l'app ; la version s'installe à la fermeture.
3. Rien ne bloque l'ouverture : quinze secondes au plus pour savoir (trois ne suffisaient pas à une machine lente qui vient d'ouvrir l'app), avec « Jouer sans attendre » dès la recherche, et un échec se dit en une ligne. Une version déjà tentée et toujours absente n'est pas retentée, pour ne pas boucler.
4. Dans l'app installée, Next ne charge plus toutes les pages au démarrage (`preloadEntriesOnStart`). Mesuré sur le serveur construit, sous Linux : 23 Mo lus et 1,1 s avant l'écran de connexion, contre 7 Mo et 0,6 s.

5. L'écran suit l'esquisse A, choisie par l'auteur : logo, barre dorée, et un carrousel des illustrations fournies avec l'app (`public/backgrounds/`), dans un ordre tiré à chaque lancement.

## Conséquences

- Le lancement qui suit une fusion attend le téléchargement (143 Mo au plus, souvent moins : seuls les blocs changés sont repris).
- L'installation prend une bonne minute, app fermée (67 s mesurées sous Windows) : l'ADR 0220 garde l'écran-titre visible pendant ce temps.
- La première ouverture d'une page dans l'app lit ses fichiers à ce moment-là.
- Le gain sur le poste de l'auteur, où l'antivirus contrôle chaque fichier, se lira dans son journal.
