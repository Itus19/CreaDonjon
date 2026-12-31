# Publier une version de l'app installée

Chaque fusion sur `master` qui change l'app publie une version (ADR 0197, décision de l'auteur du 30 décembre 2026). Il n'y a aucun geste à faire.

## Ce qui se passe après une fusion

1. L'action « Installateur » regarde ce qui a changé depuis la dernière version. De la documentation ou des tests seuls ne publient rien.
2. Elle choisit le numéro : le dernier publié, plus un (`0.2.0`, `0.2.1`…).
3. Elle construit sous Windows, demande à la base en ligne si elle a les migrations attendues, installe, ouvre, ferme, essaie une mise à jour, cherche des secrets.
4. Elle dépose l'installateur dans les « Releases » et pose l'étiquette `vX.Y.Z`. Compter un quart d'heure. Une étape en échec ne publie rien.

Des fusions rapprochées sont groupées : pendant une publication, seule la dernière fusion attend son tour, et sa version contient les autres.

## Les gestes qui restent

- **Une migration s'applique avant la fusion.** Sinon la publication échoue en la nommant ; une fois la migration appliquée, relance l'action (« Run workflow »). Une migration qui ne change qu'une fonction ou une règle d'accès n'est pas détectée.
- **Marquer une étape** (`0.3.0`) : monte `version` dans `poste/` avec `npm version 0.3.0 --no-git-tag-version`, puis fusionne.
- Ne passe pas par le bouton « Draft a new release » de GitHub : il créerait une version sans installateur.

## Ce que voit la personne

À chaque lancement, l'écran de démarrage cherche une nouvelle version, la télécharge avec une barre d'avancement, l'installe et rouvre l'app, sans question (ADR 0217). « Jouer sans attendre » ouvre l'app tout de suite : le téléchargement continue et l'installation se fait à la fermeture. Sans Internet, si GitHub ne répond pas en quinze secondes ou si le téléchargement échoue, l'app s'ouvre dans sa version actuelle.

Sur le portail, la page Compte propose l'installateur de cette version aux personnes qui mènent une table ou jouent en solo (V4-7), dans l'heure qui suit la publication.

Le fichier reçu est comparé à la somme SHA-512 publiée avec la version ; un fichier abîmé est refusé. L'app n'est pas signée (un certificat est payant) : la somme protège d'un téléchargement abîmé, pas d'une personne qui aurait la main sur le dépôt GitHub. Garde l'accès à ce compte avec une double authentification.

## Revenir en arrière

Une version ratée ne se retire pas des postes qui l'ont prise : on fusionne la correction, qui publie la suivante. Pour empêcher les autres de la prendre en attendant, supprime la version dans « Releases ».
