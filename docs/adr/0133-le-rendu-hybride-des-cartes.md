# ADR 0133 — Le rendu hybride des cartes : la carte du monde dessinée, les plans d'espace dessinés avec repli sur un caractère

**Statut** : accepté (5 décembre 2026, choix de l'auteur dans le fil « Comparer rendu ASCII et carte Azgaar »). Mise en œuvre : V3.2-139 à 143.

## Contexte

L'auteur s'est demandé si un rendu en caractères colorés à la Dwarf Fortress (une case, un glyphe, deux couleurs, avec lumière, météo et brouillard de guerre) conviendrait aux cartes du jeu, ou s'il ferait « perdre du visuel pour rien » face au rendu d'Azgaar. Une démo jouable montre les deux habillages sur les mêmes données, à trois échelles (la carte d'Anteau, un village tiré d'une graine, une auberge) : https://claude.ai/artifact/AcxzegBPwYesirmwjK9aVL

Constats de la démo :
- **Sur la carte du monde**, les caractères perdent les côtes, le relief, les frontières et les noms, sans rien apporter : le groupe s'y déplace de cellule en cellule le long des routes, jamais sur une grille.
- **Sous la ville**, Azgaar n'a plus rien. Ce qui compte est le plan de l'espace (ADR 0132), la lumière et la vision.
- **Les calculs sont les mêmes dans les deux habillages** : lumière par case, champ de vision par lancer d'ombres, brouillard de guerre, déplacements. Seul le dessin change, et tout se dessine dans le navigateur, sans requête.
- Le dessin graphique coûte environ deux fois le code des caractères ; chaque genre d'objet y demande un petit dessin, là où un caractère tient en une ligne.

## Options

- **A. Tout en caractères.** Le moins cher, extensible d'une ligne par objet, lisible comme du texte. Mais la carte du monde y perd beaucoup, et les caractères rapetissent vite sur un téléphone.
- **B. Tout en graphique.** Le plus beau, mais chaque objet du catalogue attend son dessin avant de pouvoir s'afficher.
- **C. Hybride.** Retenu.

## Décision

1. **La carte du monde est dessinée** dans le style d'Azgaar : biomes, côtes lissées, relief et forêts en icônes, rivières, routes, frontières, villes et noms. Elle est dessinée depuis une **géométrie compacte gardée à l'import** (cellules, sommets, hauteurs, biomes, États, rivières, routes, côtes), pas depuis l'image SVG : un dessin par cellule permet de n'envoyer au joueur que ce que son personnage connaît (règle 5), ce qu'une image d'un seul tenant ne permet pas.
2. **Le groupe, le brouillard de guerre, la météo, le jour et la nuit** sont des calques posés par-dessus la carte.
3. **Les plans d'espace sont dessinés sur la trame d'affichage de 1,5 m** (ADR 0132 §3 : la trame n'est qu'un affichage, les positions restent des points en mètres). Chaque genre de meuble ou d'objet connu a son dessin ; **un genre sans dessin s'affiche par son caractère et ses deux couleurs**, donnés par le catalogue. Aucun objet n'attend un dessin pour exister à l'écran.
4. **La lumière et la vision par case se calculent dans `src/core`**, à partir du plan et des sources de lumière, en cohérence avec les niveaux de lumière de l'ADR 0078. Le client ne fait que les dessiner, adoucies.
5. **Le serveur filtre avant l'envoi** : une case jamais vue n'est pas envoyée ; une case vue autrefois est envoyée comme souvenir, sans ses occupants du moment.
6. Le rendu en caractères reste possible plus tard, sans calcul de plus ; il n'est pas prévu tant que l'auteur ne le demande pas.

## Conséquences

- `specs/generation-du-monde.md` : G-7c (« poser l'image SVG ») est remplacé par V3.2-141 à 143.
- La géométrie d'une carte pèse quelques centaines de ko (441 ko pour Anteau). *Amendé par V3.2-141, 5 décembre 2026* : elle va dans un bloc `map_geometry` réservé au MJ, à côté du bloc `generated_world` sur la fiche de la frise, et non dans un fichier. Le stockage de fichiers n'accepte que des images, et sa barrière ouvre tout le dossier d'un monde à chaque membre : un fichier réservé au MJ y serait lisible par les personnes qui jouent. Le bloc reprend la barrière déjà sûre (RLS, visibilité MJ, écarté des liens publics) et suit la copie d'un monde sans code de plus. Contrepartie : chaque partie copiée garde son propre exemplaire, au lieu d'un fichier partagé. Un monde importé avant V3.2-141 n'a pas de géométrie : sa carte ne s'affiche pas tant qu'on ne réimporte pas la carte.
- Les plans de ville (V3.2-132) et le combat solo sur le plan (V3.2-127) utilisent le dessin de plan de V3.2-140.
- Coût serveur : la lecture du bloc de géométrie à l'ouverture de la carte, puis rien ; tout le reste se dessine chez la personne qui joue (`docs/QUOTAS.md`).
