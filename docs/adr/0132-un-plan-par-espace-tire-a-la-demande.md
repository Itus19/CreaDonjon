# ADR 0132 — Un plan en mètres pour chaque espace, tiré à la demande

**Statut** : proposée (29 novembre 2026, choix de l'auteur dans le fil « Concevoir la grille avec la génération du monde » : option B). Mise en œuvre : V3.2-122 à 128, puis V3.2-129 à 132 pour le plan de ville.

## Contexte

L'auteur veut à terme des positions fines : « je fouille la zone » autour de moi n'est pas « je fouille la rue », et un indice ne doit jamais se dévoiler hors de portée des sens (V3.2-121). Aujourd'hui le solo ne connaît que des espaces sans géométrie (bloc `rooms`, ADR 0104 §5) et trois zones de distance (ADR 0121 §6). Il ne voyait pas comment poser une grille sur un monde généré : chaque partie a sa carte Azgaar (ADR 0126), et les détails n'existent qu'une fois découverts (ADR 0104 §3).

Le moteur sait déjà la moitié du travail : des positions en mètres sans cases et la géométrie des zones (ADR 0077, `src/core/rules/geometry.ts`), qui voit qui selon la lumière et les sens (ADR 0078, `perception.ts`). Il lui manque un plan où poser tout ça en solo.

## Options

- **A. Un plan fin de toute la ville** (à la Watabou), dessiné d'un coup. Cohérent, mais un générateur de villes à écrire ou à porter, lourd en base pour des centaines de villes par carte.
- **A à la demande** (question de l'auteur) : le plan de ville se tire à la première visite, depuis les traits d'Azgaar. Même principe que B, un étage plus haut ; il ne donne ni les intérieurs ni ce qu'il faut pour fouiller une salle. Gardé en seconde étape.
- **B. Un plan par espace, tiré à la demande.** Retenu.
- **C. Des repères sans géométrie** (« près du comptoir »). Léger, mais ni murs ni cônes : une impasse pour le combat. Ses repères deviennent le mobilier de B.

## Décision

1. **Des échelles emboîtées**, chacune tirée de celle du dessus, seulement quand on y entre : la carte Azgaar (kilomètres) ; la ville en agrégat (sans géométrie) ; le lieu, graphe d'espaces (bloc `rooms`) ; **le plan de l'espace**, en mètres.
2. **Le plan d'un espace** : dimensions, sorties posées sur ses bords (vers les autres espaces du lieu, ou dehors), mobilier du catalogue avec deux drapeaux (bloque la vue ; abri demi, trois quarts ou total, `specs/generation-du-monde.md` §7) et un nom de repère (« le comptoir », « la cheminée »). Un espace dépasse rarement 40 m de côté : une grande place ou une longue rue se découpe en plusieurs espaces.
3. **Pas de cases.** Les positions sont des points en mètres, comme à table (ADR 0077). Une trame de 1,5 m n'est qu'un affichage, facultatif.
4. **Tiré, jamais stocké.** Le plan est une fonction pure du gabarit de l'espace, des agrégats de la ville et d'une graine dérivée de la graine de la partie, du lieu et de l'espace (`deriveSeed`). Le même plan revient à chaque visite. Rien ne suppose une carte fixe.
5. **Seul ce qui change est mémorisé** : un objet déplacé ou posé, un meuble brisé, une retouche à la main. Dans un bloc `space_plan` réservé au MJ sur la page du lieu, indexé par l'identifiant de l'espace. Aucune migration SQL : les types de bloc ne sont pas contraints en base.
6. **Le wiki l'emporte.** Une pièce peut nommer ce qu'elle doit contenir (champ facultatif `features` du bloc `rooms`, sans changer `__v`). Le plan les pose d'abord. La prose ne parle pas d'une porte que le plan n'a pas ; un objet inventé par l'IA qui ne trouve pas de place est refusé (ADR 0104 §2).
7. **Les créatures** ont une position dans l'espace pendant la scène (état de scène, jamais une colonne de fiche). Les trois zones du solo deviennent une lecture des distances (ADR 0077).
8. **La fouille et les indices.** Fouiller « ici » couvre environ 3 m autour du personnage, en peu de temps ; fouiller l'espace le couvre entier, en un temps qui croît avec sa surface. L'emplacement d'un indice dans l'espace se tire de la graine et de l'indice, sur un repère qui lui convient : rien de plus n'est stocké (règle 16). Il ne se révèle que s'il est dans la zone fouillée, ou à portée des sens, en ligne de vue et avec assez de lumière (ADR 0078).
9. **Le rendu n'est qu'un habillage** (décision de l'auteur du 5 décembre, fil « Comparer rendu ASCII et carte Azgaar ») : le plan est dessiné graphiquement, sur une trame, avec un caractère ou un glyphe de repli pour tout objet qui n'a pas encore d'image ; un rendu en caractères peut rester une option. Aucune logique (positions, vue, lumière, déplacement, fouille) ne dépend du rendu : `drawSpacePlan` rend un modèle (rectangles en mètres, sur un pas de 0,5 m), et le dessin vit à part, dans l'interface. Le rendu choisit son image d'après l'identifiant du repère (`landmark` mis en slug).
10. **Seconde étape, le plan de ville à la demande** : remparts, quartiers, rues et empreintes des bâtiments, tirés à la première visite depuis la population et les drapeaux d'une ville d'Azgaar (remparts, citadelle, port, place, temple). La piste est un portage de TownGeneratorOS de Watabou (GPL-3.0, Haxe, seul outil ouvert de l'auteur ; acceptable ici, l'app n'étant jamais vendue). Les rues de B deviennent alors des morceaux de ce plan.

## Conséquences

- Coût en base quasi nul : seules les retouches s'écrivent (`docs/QUOTAS.md`). Coût en calcul : un tirage pur, en millisecondes, à l'entrée dans un espace.
- Le combat solo passe sur le plan déjà construit pour la table (`PlanCombat`), dans une fenêtre repliable (décidé le 18 novembre).
- L'éditeur de plans fait maison du jeu à distance sert à retoucher un plan.
- Le rendu hybride et la vue sur le plan sont tranchés par l'ADR 0133 : lumière par case de 1,5 m et ligne de vue par lancer d'ombres (V3.2-139, réutilisé par la fouille de V3.2-126), dessin client par genre de meuble avec un caractère et deux couleurs de repli (V3.2-140).
- `specs/generation-du-monde.md` §7 renvoie ici. `docs/SCHEMA.md` gagne le bloc `space_plan` avec V3.2-124.
- Hors périmètre : la taille des créatures (un jeton reste un point), les étages superposés dans un même plan, les terrains hors des villes.

## Amendement du 6 décembre 2026 : étude du plan de ville (V3.2-129)

**Ce que contient TownGeneratorOS** (dépôt `watabou/TownGeneratorOS`, GPL-3.0, Haxe/OpenFL, lu le 6 décembre). 4 400 lignes, dont environ **2 600 utiles à la génération** : la géométrie (`geom/` : polygones, Voronoï, graphe et chemin le plus court, segments, splines, 1 100 lignes), le modèle de la ville (`building/` : `Model`, `CurtainWall`, `Topology`, `Cutter`, `Patch`, 800 lignes), les quartiers (`wards/` : quatorze genres, 600 lignes) et trois utilitaires (aléa, tableaux, points). Le reste (affichage, interface, moteur de jeu `coogee`) ne se porte pas. La seule dépendance du cœur est le type `Point` d'OpenFL et une classe d'erreur.

- **Entrées** : un nombre de quartiers (6 pour un bourg, 15 pour une petite ville, 40 pour une métropole), une graine, et trois drapeaux tirés au sort (place, citadelle, remparts), faciles à imposer depuis Azgaar.
- **Sorties** : les quartiers (polygones), chacun avec son genre (artisans, marchands, cathédrale, marché, bidonville, patriciat, administration, militaire, parc, ferme, porte, château) ; les remparts, leurs tours et leurs portes ; les rues intérieures et les routes extérieures (polylignes) ; les empreintes des bâtiments (polygones). L'unité vaut à peu près le mètre (une maison d'artisan fait de 10 à 90 unités carrées).
- **Déterministe** : un générateur à congruence (48271, 2³¹−1), global. Une forme ratée relance le tirage avec la suite de l'aléa, ce qui reste déterministe pour une graine donnée.
- **Manques** : ni rivière, ni côte, ni port dans cette version ouverte (Watabou les a ajoutés ensuite sans publier le code). Le drapeau « port » d'Azgaar demandera une découpe de côte écrite ici.
- **Pièges du portage** : le code compare les sommets par identité d'objet (`indexOf`, `==`) et les déplace en place (lissage des rues, jonctions) ; un portage fidèle garde des objets partagés, sans copier les points. L'aléa global devient un générateur passé en paramètre (graine de `deriveSeed`).

**Autres pistes regardées.** Écrire à la main : on referait les mêmes briques (Voronoï, polygones, découpe des îlots, chemins), environ 1 500 lignes avec un résultat moins abouti, sans gain de licence puisque le GPL est acceptable ici. `d3-delaunay` (ISC) pourrait remplacer le Voronoï, mais c'est une dépendance de plus pour 260 lignes. Les générateurs de villes modernes (champs de tenseurs, ProbableTrain/MapGenerator) donnent des grilles contemporaines, pas une ville médiévale.

**Recommandation : porter.** Le portage est mécanique (Haxe et TypeScript sont proches), testable par graine, et donne d'emblée remparts, portes, quartiers typés et bâtiments. Estimation : **V3.2-130 se découpe en quatre tickets** :
1. la géométrie (`Polygon`, `Voronoi`, `Graph`, `Segment`, `Spline`, aléa en paramètre) et ses tests (`M`) ;
2. le modèle : quartiers, remparts, portes, rues (`Model`, `CurtainWall`, `Topology`, `Patch`) (`M`) ;
3. les quartiers et les bâtiments (`wards/`, `Cutter`) (`M`) ;
4. le raccord à Azgaar : population vers nombre de quartiers, drapeaux imposés, temple vers cathédrale, bidonville, graine dérivée, mètres, côte simple pour un port, et la notice dans `NOTICE.md` (`S`).
Puis V3.2-131 et 132 inchangés. Le code porté vit dans `src/core/worldgen/ville/`, avec l'en-tête de licence GPL-3.0 et l'attribution à Watabou dans chaque fichier repris.

**Décision de l'auteur (6 décembre) : porter.** Les parties 1 à 3 sont faites (V3.2-159 la géométrie, V3.2-160 le modèle et les quartiers, réunis dans une même PR) ; la partie 4 reste V3.2-130. **Échelle mesurée** : l'unité du modèle ne vaut pas un mètre mais environ 2,5 m (le bâtiment médian fait 10 unités carrées) ; `planDeVille` convertit (`METRES_PER_UNIT`).

**Amendement du 6 décembre (V3.2-163) : marcher dans les rues.** Les tronçons de `espacesDesRues` forment un graphe (voisins quand le bout de l'un touche le tracé de l'autre) ; aller d'un lieu à un autre de la ville suit son plus court chemin, et sa longueur avance l'heure (80 m par minute). Le tronçon courant tient lieu de pièce quand la scène est sur la ville elle-même ; la scène le garde (`street`), avec les tronçons parcourus par ville (`streetsWalked`). Option écartée : une facette découverte par tronçon sur la page de la ville, qui aurait demandé une migration de la contrainte de forme de `entity_facet_discoveries` ; l'état de scène suffit, et « Annuler ce tour » défait la marche avec le reste.

**Amendement du 7 décembre (V3.2-171) : flâner.** On passe aussi d'un tronçon à l'autre sans aller vers un lieu. Le moteur lit la phrase du joueur dans une liste fermée (un verbe de marche, puis une direction en huit vents, la place, la porte de la ville ou « je continue ») ; le récit peut aussi proposer un tronçon voisin (`walk_street`, énumération fermée) ; enfin, l'onglet Plan permet de toucher la sortie vers une rue voisine. Les trois passent par `flanerVers`. Une direction prend le voisin le plus proche de ce vent, à un huitième de tour près, sinon la marche est refusée. Ceux qui marchent au contact suivent, les autres restent derrière. Les lieux à enseigne dont la porte donne sur le nouveau tronçon passent `mentioned`.

