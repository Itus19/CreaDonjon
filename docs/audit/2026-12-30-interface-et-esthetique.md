# Audit de l'interface et de son esthétique

**30 décembre 2026 · Fable · ticket V6-1 · aucun code touché**

Demande de l'auteur : rendre l'interface la plus agréable, la plus jolie, la plus cohérente et la plus rapide possible ; relever ce qui se chevauche d'un écran à l'autre ; proposer une esthétique en regardant ce que font des applications voisines (Alchemy, vvd.world, Project Nat20), sans perdre une interface logique et instinctive pour le MJ comme pour la table. L'auteur a rangé ce chantier dans un **backlog V6, la refonte graphique complète** : toutes les esquisses se refont, écran par écran.

Esquisses des trois directions proposées : `/mnt/project-files/refonte-graphique/esquisses.html`.

## 0. Méthode et limites

- **Ce qui a été regardé.** L'application construite (`npm run build`, puis `npm run start`), pilotée par Chromium sur le Banc d'essai avec Testeur MJ et Testeuse A : 16 écrans du MJ, 10 écrans côté table, 5 fiches (personnage, classe, sort, créature, sous-classe), à 1440 × 900, 1024 × 600 et 390 × 844. La charte (`docs/CHARTE-UI.md`), le catalogue, des comptages dans `app/` et `components/`.
- **Les références.** Les pages publiques d'Alchemy, vvd.world et Project Nat20, capturées le même jour. Leurs écrans de jeu ne sont vus qu'à travers les images que ces pages montrent.
- **Ce qui n'a pas été vu.** Les modes clair, demi-clair et contraste élevé ; un tour de solo réellement joué avec un modèle ; un combat avec des pions posés ; l'app installée sur la Surface. Les temps mesurés viennent d'une session cloud loin de la base : ils se comparent entre eux, ils ne disent pas ce que l'auteur ressent chez lui.
- **Watabou et Fantasy Name Generators** ont déjà été lus par les fils qu'ils concernent : la carte (V5-10 reprend Watabou comme référence de méthode et de rendu, code fermé, cartes libres) et les générateurs (les noms seuls sont réutilisables, les listes ne se copient pas ; nos tables sont écrites par nous, V4-259). Rien à ajouter ici.

## 1. Le verdict en dix lignes

1. **Les fondations sont saines.** Des jetons de couleur en OKLCH sur quatre modes, une charte extraite du code, un catalogue, une grammaire pour les mécaniques, des écrans qui suivent la place disponible (ADR 0192). Une refonte peut s'appuyer dessus sans tout réécrire : changer les jetons change déjà toute l'app.
2. **Le défaut n'est pas la laideur, c'est l'absence de parti pris.** L'app ressemble à un tableau de bord soigné : bleu nuit, liserés fins, pilules. Rien ne dit « jeu de rôle ». Le fond d'écran, seul élément d'ambiance, est flouté à 20 px sous un voile à 70 % : on paie une image qu'on ne voit pas.
3. **Tout a le même poids.** Bordure de 1 px, texte de 12 à 14 px, pilules partout : l'œil ne sait pas où se poser. L'écran du solo, le cœur du produit, noie le récit sous les puces du journal du moteur.
4. **Trois langues typographiques cohabitent** : Outfit et Geist dans l'app, un serif de parchemin dans la fiche de créature, du Geist Mono pour les valeurs. Les titres de page ont douze écritures différentes.
5. **La densité n'est pas réglée** : huit rembourrages de panneau, douze écarts, sept ombres, 101 textes sous 12 px.
6. **La navigation a grandi par ajout.** Vingt outils du MJ en liste alphabétique plate, trois rails différents (MJ, table, solo), des mots qui changent d'un rail à l'autre.
7. **Les écrans d'arrivée sont vides.** « Bienvenue. », « Choisissez une règle dans la barre latérale. », un volet vide de 650 px sur l'accueil des mondes.
8. **La vitesse se perd avant le premier affichage** : 309 Ko de libellés dans chaque page, 1,7 à 4,6 Mo de JavaScript, aucun `error.tsx`.
9. **Les références convergent** : la scène en grand, l'interface en retrait, une police de titre qui a du caractère, un seul accent chaud. C'est atteignable chez nous sans illustrations sur mesure.
10. **Recommandation** : la direction « la scène d'abord » pour les écrans de jeu, une lecture éditoriale calme pour le wiki et les règles, les mêmes fondations pour les deux (§5).

## 2. Ce que montrent les écrans

### 2.1 Ce qui se chevauche ou se coupe

| Où | Constat |
|---|---|
| Rail du MJ, 900 px de haut | La liste des outils est coupée sous le dé : « Rencontres » est tranché à mi-hauteur, sans fondu ni indice de défilement. « Règles actives » et tout ce qui suit ne se voient qu'en défilant. |
| Bas du rail, tous les rôles | Le bouton du dé mord à la fois sur le rail et sur la carte « Radio ». C'est voulu (le dé encoché), mais il recouvre le dernier lien du rail quand la liste est longue. |
| Table du MJ, fiche | Les commandes d'une jauge (flèches de 14 px, pilule « — ») sont collées à l'anneau ; la légende « vers le niveau 2 · 0 PX au total » passe sous la colonne voisine. Cibles de clic sous les 24 px de la charte. |
| Solo à 1440 px | Trois colonnes et un rail se partagent la largeur : rail 200 px, volet Wiki 380 px, fil 440 px, fiche 300 px. Le récit, raison d'être de l'écran, a moins du tiers de la place. |
| Solo à 1024 × 600 | Le rail prend 20 % de la largeur et la barre « Que fais-tu ? » un quart de la hauteur ; il reste six lignes de fil. |
| Solo au téléphone | Bandeau de scène, bandeau de fiche, fil, barre d'intention, barre d'onglets : cinq étages. Le fil garde 330 px sur 844. |
| Fiche du wiki | Le sommaire de la fiche (« PJ de Testeuse A », « Page du cahier ») flotte entre le rail et la fiche, sans cadre, à une autre hauteur que le titre. |
| Onglets pleine largeur | La pilule glissante s'étire sur 1100 px avec six libellés très espacés (Générateurs, fiche) : on vise loin pour changer d'onglet. |

### 2.2 Ce qui n'est pas cohérent d'un écran à l'autre

- **Titres de page.** `Générateurs`, `Table`, `Initiative` sont en Outfit gras ; `Calendrier ingame` est en Geist demi-gras, plus petit ; `Campagne` est dans un panneau, les autres non. Douze écritures de `<h1>` dans le code, dont 27 en `block-title text-base` et 6 en `text-xl font-semibold text-accent`.
- **Trois rails.** MJ : Monde, Règles, MJ puis une liste. Table : Personnage, Édition, Notes, Wiki, Chronologie, Règles, Chat. Solo : Quitter la partie, Quêtes, Changements, Wiki, Plan, Carte, Règles, Notes, Réglages, Combat, Ta réputation. « Apparence » est en bas pour la table, dans « Personnalisation » pour le MJ. « Mes mondes » d'un côté, une icône de sortie sans libellé de l'autre.
- **La fiche de créature parle une autre langue** : serif, petites capitales rouges, filets. Elle est belle, mais seule : la fiche de classe juste à côté est en Geist sur fond bleu.
- **Mots.** « Calendrier ingame » (anglais) ; une puce « celestial, fey, or fiend » non traduite aux Rencontres ; « Caracteristiques » sans accent sur les fiches de règle ; la description du Dragon rouge adulte affiche du JSON brut (`CA [{"type":"natural","value":19}]`).
- **Contrôles natifs.** 41 `<select>` et 24 cases à cocher natives restent dans le code (la charte les interdit), dont le modèle du calendrier et les cases du groupe aux Rencontres, visibles en bleu système.
- **Écrans vides.** `EmptyState` sert dans 15 fichiers ; 116 endroits disent encore le vide par une phrase grise en italique (« Aucun combat pour cette campagne. »).
- **Densité.** Rembourrage des panneaux : `p-3` (38), `p-6` (13), `p-4` (12), `p-2.5` (10), `p-2` (9). La charte dit `p-6`. Écarts : douze valeurs de `gap`. Ombres : sept. Textes sous 12 px : 101 (la charte disait 209 en septembre : la dette baisse, elle n'est pas soldée).
- **Deux écrans pour une fiche.** « Personnage » et « Édition » dans le rail de la table ouvrent la même entité sous deux formes ; côté MJ, la fiche jouable arrive sous un formulaire d'identité (espèce, pronoms, âge) qui occupe le premier écran.

### 2.3 Ce qui manque de hiérarchie

- **Le solo.** Le fil mélange trois natures de texte au même niveau : le récit, les lignes du moteur (cartes bordées), et le journal des effets (une vingtaine de puces : « Jet contre la mort : 3 », « Gobelin est à terre. »). Les puces prennent plus de place que le récit. Chez Alchemy, le journal est une colonne étroite et la scène prend tout le reste.
- **La table du MJ.** Chaque personnage est une grille de neuf tuiles égales. Les points de vie et l'état, ce qu'on regarde cent fois par séance, pèsent autant que la maîtrise, qu'on ne regarde jamais.
- **Les accueils.** Le monde s'ouvre sur un panneau de quatre lignes ; la table arrive sur « Bienvenue. » ; les règles sur une phrase. Aucun ne dit quoi faire ensuite : reprendre la séance, ouvrir sa fiche, voir ce qui a changé.

## 3. Ce que font les références

| Référence | Ce qu'elle fait bien | Ce qu'on peut reprendre | Ce qu'on ne reprend pas |
|---|---|---|---|
| **Alchemy** (la préférée de l'auteur) | La scène occupe tout l'écran ; l'interface est posée dessus en verre sombre, sans cadre lourd. Titres en capitales étroites, très petits et très espacés ; un seul accent or. Le journal des jets est une colonne de cartes à gauche ; la table est une colonne de portraits ronds à droite ; trois boutons ronds au centre en bas. | Le principe « la scène d'abord » ; le journal en colonne étroite ; les portraits ronds avec un point d'état ; la police de titre étroite ; l'accent unique. | Les illustrations d'éditeur (nous n'en avons pas) ; la voix et la vidéo ; les modules vendus. |
| **vvd.world** | Une seule image d'ambiance tient tout l'écran d'accueil ; une police humaniste douce ; presque aucun cadre ; les outils se présentent par trois icônes rondes. | Le calme de la lecture pour le wiki : une colonne, de l'air, des titres sans boîte. L'accueil porté par une image. | Le violet, le ton « produit ». |
| **Project Nat20** | Titres en petites capitales à empattements (un air de manuel), filet or sous chaque titre, sur-titres espacés précédés d'un ✦, bleu nuit et or. | Le couple sur-titre espacé + titre + filet court : il donne un rythme sans boîte. Le serif de titre pour les fiches de règle, où notre parchemin existe déjà. | Les boutons rectangulaires dorés à relief, qui datent. |

**Ce qu'elles ont en commun, et que nous n'avons pas** : une image qui porte l'ambiance au lieu d'un fond flouté ; des titres qui ont un caractère ; des surfaces qui diffèrent par leur fond et leur ombre plutôt que par un liseré ; beaucoup moins d'éléments visibles à la fois.

**Ce que nous avons, et qu'elles n'ont pas** : quatre modes de couleur calculés, un mode contraste élevé, une teinte dérivée de l'image du monde, une interface qui suit la taille de la fenêtre. La refonte les garde.

## 4. La vitesse

Mesuré sur l'app construite, page chargée à froid (tailles décompressées).

| Écran | Premier octet | Plus grand élément affiché | JavaScript | Page HTML | Requêtes |
|---|---|---|---|---|---|
| Accueil de la table (une ligne de texte) | 1,3 s | 1,4 s | 1,75 Mo, 32 fichiers | 312 Ko | 60 |
| Fiche de personnage | 1,1 s | 1,7 s (fin à 9 s) | 4,6 Mo, 84 fichiers | 739 Ko | 159 |
| Solo | 1,1 s | 4,3 s | 2,9 Mo, 53 fichiers | 393 Ko | 79 |
| Table du MJ | — | fin à 8 s | — | — | 88 |

- **309 Ko de libellés dans chaque page.** `app/layout.tsx` donne tout `messages/fr.json` à `NextIntlClientProvider` : la page d'accueil pèse 312 Ko pour afficher « Bienvenue. », et ce poids est repayé à chaque page chargée, sans cache. Découper par espace (coquille, fiche, solo, MJ, règles) ou ne passer que les espaces de nommage que l'écran lit ramènerait la page sous 40 Ko. C'est le gain le plus sûr.
- **Presque tout est client.** 514 fichiers sur 660 portent `"use client"`. La fiche charge 84 fichiers de JavaScript ; les plus gros composants dépassent 1 000 lignes (`EntityBlocks` 1 673, `blockContentRenderer` 1 469, `OutilDes` 1 295, `IntentBar` 1 105). Charger à la demande ce qui n'est pas à l'écran (éditeurs de bloc, outil de dés, assistant de création) allégerait le premier affichage.
- **Jusqu'à 54 préchargements de route** partent à l'arrivée sur la fiche (les liens du rail et de l'arbre). Chacun est une requête au serveur, donc à la base (`docs/QUOTAS.md`). À borner au survol.
- **Le solo attend ses données pour se dessiner** : 4,3 s avant le contenu, après huit appels dont deux fois `reference-chips`. Un squelette immédiat et le fil d'abord, la fiche ensuite.
- **Le flou coûte.** 63 `backdrop-blur` dans le code, plus le fond flouté en plein écran. Sur la Surface, c'est du temps de carte graphique à chaque défilement. La direction recommandée remplace le verre flouté par des fonds pleins légèrement translucides, sauf sur deux ou trois surfaces.
- **Aucun `error.tsx`** (huit `loading.tsx`). Une erreur de chargement laisse l'écran de Next.

La vitesse ne dépend pas de la refonte : le ticket V6-18 peut partir avant elle.

## 5. Trois directions esthétiques

Montrées sur le même écran, le solo, dans la page d'esquisses. Chacune garde les jetons, les quatre modes et la grammaire des mécaniques.

### A. La scène d'abord (recommandée pour le jeu)

L'image du lieu, ou à défaut une ambiance tirée de son biome, de l'heure et de la météo, occupe tout l'écran, nette, assombrie vers les bords. Le récit se lit dans une colonne centrale sans cadre, en 17 px. Le journal du moteur devient une colonne étroite de petites cartes à gauche, repliable. Les présents sont des portraits ronds à droite, avec un anneau d'attitude. La barre « Que fais-tu ? » flotte en bas. Le rail se réduit à une bande d'icônes de 56 px pendant le jeu. Titres en capitales étroites et espacées ; un seul accent, l'or actuel.

- **Pour** : c'est ce que l'auteur préfère chez Alchemy ; le récit redevient le sujet ; moins d'éléments, donc plus rapide ; les images existent déjà (fonds du monde, portraits) et le moteur connaît le biome, l'heure et la météo.
- **Contre** : un lieu sans image a besoin d'une ambiance de repli convaincante (dégradés par biome et par heure, sans illustration) ; le texte sur image demande un voile réglé par mode.

### B. Le grimoire

Tout devient page : fond de papier sombre ou clair, serif de lecture, lettrines, filets rouges, petites capitales. C'est l'extension de notre fiche de créature à toute l'app, dans l'esprit de Project Nat20.

- **Pour** : très identifiable ; magnifique pour le wiki et les règles ; aucun besoin d'image.
- **Contre** : fatigue sur les écrans denses (table du MJ, bataille) ; un serif en 12 px se lit mal ; le risque du pastiche.

### C. Le verre minéral, resserré

L'esthétique actuelle, remise au cordeau : une échelle de cinq tailles de texte, quatre espacements, deux ombres ; les liserés disparaissent au profit de fonds ; le fond d'écran redevient visible ; les titres prennent le couple sur-titre + filet.

- **Pour** : le moins de travail ; aucun risque ; corrige tout le §2.
- **Contre** : reste un tableau de bord. Ne répond pas à « le plus joli possible ».

### Deuxième passe : le retour de l'auteur (30 décembre, après lecture)

- **Le grimoire (B) est écarté** : l'auteur ne l'aime pas du tout. Il ne sert plus de référence, y compris pour « la lecture de B » citée ci-dessous : lire « une colonne de lecture calme ».
- **Le wiki publié lui convient tel qu'il est** : on le change peu. Trois retouches proposées, pas plus : un bandeau d'image en tête de fiche, des titres à filet, l'encadré à droite.
- **Sa question : comment « la scène d'abord » tient pour le MJ, qui a beaucoup d'outils ?** Réponse dessinée : le MJ a deux temps. *Mener* : la scène que voit la table est au centre, les outils l'entourent à des places fixes (ordre du tour en haut, groupe à droite, outil ouvert dessous, gestes rapides sous le plan). *Préparer* : la scène se replie et l'outil prend toute la place, dans le registre sobre du verre minéral resserré. Les vingt outils se rangent en quatre tiroirs (Jouer, Préparer, Le monde, Régler).
- **Une piste nouvelle à la place du grimoire, « les cartes sur la table »** : un tapis sombre, et tout ce qu'on manipule est une carte claire qu'on pose (un jet, une personne présente, une demande du MJ, la fiche) ; les outils du MJ sont quatre pioches. Pour : très lisible, le geste de la table. Contre : fatigue sur une longue lecture, mode clair à réinventer.
- La page d'esquisses montre désormais chaque direction sur quatre écrans : à la table, en solo, le MJ qui mène, le wiki publié.

### Recommandation

**A pour jouer, la lecture de B pour consulter, les fondations de C partout.** Concrètement : les écrans de jeu (solo, jeu à distance, bataille, table du MJ) suivent « la scène d'abord » ; le wiki et les règles prennent une colonne de lecture calme, avec un serif pour les titres et le parchemin déjà codé pour les créatures ; tous partagent une seule échelle de texte, d'espacement, de rayon et d'ombre. Deux registres, une seule grammaire : on sait toujours si l'on joue ou si l'on lit.

## 6. Ce qui rendrait l'usage plus instinctif

1. **Ranger les outils du MJ par moment**, pas par alphabet : *Préparer* (Rencontres, Générateurs, Création de personnage, Bloc-notes, Livre de sessions), *Jouer* (Table, Initiative, Afflictions, Milieu, Chat, Jeu à distance), *Le monde* (Calendrier, Journal d'historique, Probabilités), *Régler* (Gestion de campagne, Règles actives, Publication, Personnalisation, Calendrier réel). Quatre groupes repliables, les deux derniers fermés par défaut.
2. **Un seul rail, trois contenus.** Même gabarit, mêmes positions pour ce qui est commun (monde en haut, apparence et sortie en bas, dé et radio au même endroit), mêmes mots.
3. **Un accueil qui répond à « et maintenant ? »** : pour la table, sa fiche en résumé, la prochaine séance, ce qui a changé au wiki depuis sa dernière visite ; pour le MJ, « Reprendre la séance », les personnages en un coup d'œil, les derniers écrits.
4. **La fiche se lit d'abord, s'édite ensuite.** L'identité (espèce, pronoms, âge) passe dans un volet « Identité » ; l'écran s'ouvre sur ce qui se joue. « Personnage » et « Édition » deviennent une seule entrée avec un bouton « Modifier ».
5. **La palette de commandes en premier geste** (elle existe) : la montrer dans le rail (« Rechercher ou aller à… ») plutôt que de dérouler vingt liens.
6. **Les commandes de jauge à taille de doigt** : un clic sur la jauge ouvre un petit pavé (−5, −1, +1, +5, saisie), au lieu de flèches de 14 px.
7. **Dire le vide par une action**, partout (`EmptyState`).

## 7. Ordre proposé (backlog V6)

1. **Choisir la direction** sur trois écrans témoins (solo, fiche du wiki, table du MJ) : V6-2.
2. **Écrire les fondations** (texte, espacement, rayons, ombres, mouvement, ambiance sans image) et la **carte des écrans** : V6-3, V6-5.
3. **Coder les briques** en composants à variantes fermées, avec les règles ESLint qui empêchent d'écrire les classes à la main : V6-4. Puis la **coquille** : V6-6.
4. **Refaire les écrans par famille**, esquisses puis code, dans l'ordre de l'usage : le solo (V6-7, 8), la fiche (V6-9, 10), le wiki et les règles (V6-11, 12), les outils du MJ (V6-13, 14), les accueils et les écrans vides (V6-15), l'entrée et les assistants (V6-16), le téléphone (V6-17).
5. **Refaire le catalogue et la charte** d'après le code final : V6-20.
6. À part, sans attendre : **la vitesse** (V6-18) et **les petits défauts** du §2 (V6-19).

Règle de conduite : jamais de passe globale à l'aveugle. Les fondations changent les jetons (tout bouge d'un coup, sans toucher aux écrans) ; ensuite un écran à la fois, comparé avant et après par captures.

## 8. Les choix posés à l'auteur

1. **La direction** : A pour jouer et lecture calme pour consulter (recommandé), le grimoire partout, ou le verre minéral resserré.
2. **Le nom affiché.** L'écran de connexion dit « Antre Nous », le dépôt et les documents « CreaDonjon ». La refonte dessine un titre : lequel ?
3. **La vitesse et les petits défauts avant le V6** (recommandé : oui, ils ne dépendent d'aucune esquisse).
