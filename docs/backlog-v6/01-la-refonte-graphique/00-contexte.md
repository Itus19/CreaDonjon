# Backlog V6 — 1. La refonte graphique

Demande de l'auteur (30 décembre 2026, fil « Auditer l'interface et son esthétique ») : l'interface la plus agréable, la plus jolie, la plus cohérente et la plus rapide possible ; refaire les esquisses de chaque écran, de chaque outil, de chaque bouton, les distances, les compositions. Références de l'auteur : Alchemy (sa préférée), vvd.world, Project Nat20.

## Ce que l'audit a trouvé

Audit : [`docs/audit/2026-12-30-interface-et-esthetique.md`](../../audit/2026-12-30-interface-et-esthetique.md).

- **Des fondations saines** (jetons, quatre modes, charte, catalogue, grammaire des mécaniques, ADR 0192), mais **aucun parti pris** : un tableau de bord soigné, un fond flouté qu'on ne voit pas.
- **Tout a le même poids** : au solo, le journal du moteur prend plus de place que le récit.
- **Trois langues typographiques**, douze écritures de titre, huit rembourrages, 101 textes sous 12 px.
- **Une navigation grandie par ajout** : vingt outils du MJ par ordre alphabétique, trois rails.
- **Des arrivées vides**, 116 vides dits en gris italique.
- **La vitesse se perd avant le premier affichage** : 309 Ko de libellés par page, 1,7 à 4,6 Mo de JavaScript.

## Les règles qui tiennent

- **Le code fait foi** jusqu'à ce qu'un ticket le change ; jamais de passe globale à l'aveugle : les fondations changent les jetons, puis un écran à la fois, comparé par captures.
- On garde les jetons en OKLCH, les quatre modes et le contraste élevé, la grammaire des mécaniques (ADR 0179), les écrans qui suivent la place (ADR 0192), l'écriture inclusive, aucune émoji.
- **Chaque famille d'écrans a ses esquisses, choisies par l'auteur, avant son code** (consigne du 7 décembre).
- La refonte ne change ni ce que le moteur calcule ni ce que le serveur envoie (règles 5 et 21).
- Toute police ou dépendance ajoutée dit sa licence et son poids.
- Le graphisme n'était pas une priorité du cap (`docs/CAP.md`) : le V6 ne démarre qu'à la demande de l'auteur.

## Les choix de l'auteur

- **30 décembre 2026** : ce chantier est le backlog V6 (le V5 porte la carte).
- **30 décembre 2026, après lecture des esquisses** : le grimoire est écarté ; le wiki publié change peu ; « la scène d'abord » lui plaît, à condition de tenir pour le MJ (deux temps, mener et préparer : audit §5).
- À poser : la direction (audit §5 et §8), le nom affiché, la vitesse et les petits défauts avant le V6.

## Décisions de l'auteur (30 et 31 décembre 2026)

- **La direction retenue est « le récit au centre »** (la scène d'abord). Le grimoire et « les cartes sur la table » sont écartés ; « le verre minéral resserré » n'est pas retenu.
- **Le wiki publié reste tel qu'il est aujourd'hui.** La refonte n'y touche pas.
- **En solo et à la table, la fiche reste visible à droite**, avec les actions possibles.
- **Les jauges circulaires sont gardées**, notamment pour les points de vie ; pas de retour aux barres horizontales.
- **Les ascenseurs sont fins et discrets**, jamais ceux du navigateur par défaut.
- **L'écran suit la fenêtre**, celle de l'app installée comprise : le récit et la saisie ne bougent pas, le journal, puis la fiche et les présents, puis le rail se replient dans cet ordre.
- **Le fond de scène sera l'image du lieu** (V6-21).
- **Une maquette dit ce qui est décidé et ce qui est du remplissage**, à chaque envoi.
- Les maquettes jouables (solo, table, MJ, wiki de travail) sont dans les fichiers du projet, dossier `refonte-graphique/`.
