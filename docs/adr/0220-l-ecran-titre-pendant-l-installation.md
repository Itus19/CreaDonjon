# 0220 — L'écran-titre reste visible pendant l'installation

**Date :** 2026-12-31
**Statut :** acceptée (demande de l'auteur). Complète l'ADR 0217.

## Contexte

Windows ne remplace pas un programme ouvert. L'app se fermait donc une bonne minute pendant sa mise à jour (67 s mesurées), sans rien à l'écran : on croit à une panne.

## Options

- **La fenêtre de l'installateur** : une vraie avancée, mais le style de Windows que l'auteur ne veut plus.
- **Un script PowerShell** qui dessine la fenêtre : rien à compiler, mais un script caché lancé par une app non signée ressemble à un logiciel malveillant pour un antivirus.
- **Une seconde copie d'Electron** : 300 Mo.
- **Un petit programme Windows**, compilé à la construction par le compilateur livré avec Windows.

## Décision

`poste/aide/EcranInstallation.cs`, une dizaine de Ko, sans dépendance ni réseau. L'app photographie son écran de démarrage, copie ce programme dans un dossier à lui (`%LOCALAPPDATA%`) et le lance ; il montre la photo à la même place, avec la barre qui bouge. L'app rouverte efface un fichier témoin, et il se ferme.

## Conséquences

- La barre dit que cela avance, pas combien il reste : l'installateur silencieux ne le dit pas.
- S'il ne se lance pas, l'installation se fait quand même, sans rien à l'écran. Il disparaît seul après dix minutes.
- L'action Windows vérifie qu'il est là pendant l'installation et plus après, et garde une photo de l'écran.
- « Jouer sans attendre » installe à la fermeture, sans écran : la personne a fini de jouer.
