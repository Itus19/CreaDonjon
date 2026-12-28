# Publier une version de l'app installée

Une version publiée est une étiquette `vX.Y.Z` posée sur `master`. Une fusion ordinaire ne publie rien : l'app en ligne (Vercel) suit `master`, les postes suivent les versions.

**Qui le fait.** L'auteur, ou Claude quand l'auteur le demande. Jamais de façon automatique.

## Avant

- Les migrations de cette version sont **appliquées à la base en ligne**. Sinon chaque poste mis à jour dira que la base est plus ancienne que lui.
- L'app en ligne est à jour de `master` : le poste lui demande les signatures du moteur.

## Les gestes

1. Dans `poste/package.json`, monte `version` (et `poste/package-lock.json` : `npm version 0.2.0 --no-git-tag-version` dans `poste/` fait les deux). Fusionne.
2. Pose l'étiquette sur `master`, ou demande-le à Claude (ne passe pas par le bouton « Draft a new release » de GitHub : il créerait une version sans installateur) :
   `git fetch origin && git tag v0.2.0 origin/master && git push origin v0.2.0`
3. L'action « Installateur » construit sous Windows, installe, ouvre, ferme, essaie une mise à jour, cherche des secrets, puis dépose l'installateur dans les « Releases ». Compter dix minutes. Une étape en échec ne publie rien.

L'étiquette doit être sur `master` et porter la version de `poste/package.json` : l'action le vérifie d'abord.

## Ce que voit la personne

Une fois le jeu ouvert, l'app demande à GitHub s'il existe plus récent. Elle le propose, télécharge pendant qu'on joue, puis propose de redémarrer ; refuser installe à la fermeture. Sans Internet, ou si GitHub ne répond pas en trois secondes, elle ne dit rien et réessaie au prochain démarrage.

Sur le portail, la page Compte propose l'installateur de cette version aux personnes qui mènent une table ou jouent en solo (V4-7), dans l'heure qui suit la publication.

Le fichier reçu est comparé à la somme SHA-512 publiée avec la version ; un fichier abîmé est refusé. L'app n'est pas signée (un certificat est payant) : la somme protège d'un téléchargement abîmé, pas d'une personne qui aurait la main sur le dépôt GitHub. Garde l'accès à ce compte avec une double authentification.

## Revenir en arrière

Une version ratée ne se retire pas des postes qui l'ont prise : on publie la suivante, corrigée. Pour empêcher les autres de la prendre en attendant, supprime la version dans « Releases ».
