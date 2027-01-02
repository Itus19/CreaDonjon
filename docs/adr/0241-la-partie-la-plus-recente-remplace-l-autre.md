# 0241 — La partie la plus récente remplace l'autre, entre la table et la machine

**Date :** 2027-01-02
**Statut :** proposée (V5-5). Suit les ADR 0140, 0238 et 0240.

## Contexte

Une partie solo descendue vit dans deux bases. Jouée hors ligne, elle doit se retrouver en ligne ; avancée en ligne, sur la machine. Le ticket prévoyait un dépôt de sauvegardes en ligne.

## Options

- **Un dépôt de sauvegardes en ligne** : un compartiment de stockage nouveau (migration), de la place prise en ligne, et une partie en ligne qui reste en arrière tant que personne n'y reprend le fichier.
- **La partie en ligne est elle-même le dépôt** : la plus récente remplace l'autre, par la même reprise que celle d'un fichier. Rien à ajouter à la base.
- **Seulement sur un geste** : rien ne se perd par surprise, mais on oublie.

## Décision

La deuxième. L'app installée mène l'échange elle-même (`poste/src/noyau/synchro.ts`), sans toucher à la page ouverte : à l'ouverture, toutes les vingt minutes, et à la fermeture, vingt secondes au plus. Elle ne voit passer que des jetons ; une requête ne lit toujours qu'une base.

Elle ne regarde que les parties de la machine : celles restées en ligne descendent par un geste (ADR 0240). Deux petites lectures par partie disent s'il y a quelque chose à faire ; la reprise compare ensuite les deux journaux, et elle seule décide d'écrire. Deux versions qui ont chacune avancé ne bougent pas : l'accueil de la machine montre les deux et demande.

Avant chaque remplacement, d'un côté ou de l'autre, la version remplacée s'écrit dans un fichier de la machine (`versions-remplacees`, les trois dernières par partie). Si elle ne peut pas s'écrire, rien n'est remplacé. L'onglet « Sauvegarde » les liste ; une version se reprend comme partie à part, jamais par-dessus.

## Conséquences

- Sans migration. Une partie née sur la machine monte en ligne dès son premier tour joué.
- Une partie supprimée en ligne n'y revient pas ; supprimée sur la machine, elle reste en ligne.
- Ce qui ne laisse pas de trace au journal de la partie (une fiche retouchée à la main, un réglage) ne déclenche pas d'échange : il part avec le tour suivant. Si l'autre côté a joué entre-temps, c'est sa version qui l'emporte, et la retouche reste dans la version gardée.
- Une partie jouée dans les deux dernières minutes attend le passage suivant : son tour s'écrit peut-être encore.
- Remplacer une partie fait oublier au serveur ce qu'il en avait lu (`oublierLesPartiesLues`) : deux versions d'une même partie partagent leurs identifiants.
- `POSTE_SYNCHRO=0` dans l'environnement de Windows éteint l'échange.
