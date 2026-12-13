# ADR 0172 — Le mur est une zone qui dure, centrée sur son objet de sort

**Statut :** proposée (13 décembre 2026, V4-143).

**Contexte.** V4-108 (ADR 0162) a fait les zones qui durent rondes et carrées. Restaient les murs (Mur de feu, Mur de force, Mur de pierre) : une ligne ou un anneau, qui peut bloquer le passage ou la vue et n'agir que d'un côté ; et le silence d'une zone, déclaré (`scene.silence`) mais jamais appliqué.

**Options.**
1. Peindre le mur en cases d'obstacle (V4-161, `combats.obstacles`) : une seconde vie à côté de l'effet qui dure (durée, concentration, fin), et pas de côté brûlant.
2. Deux objets de sort, un par bout : deux jetons à déplacer, et une zone qui dépend de deux lignes.
3. Une brique `wall` dans la zone qui dure : la forme (`line` : longueur et épaisseur ; anneau : rayon), ce qu'il bloque (`blocks_movement`, `blocks_sight`), son côté actif (`active_side`, `side_reach`), et un coup qui frappe dans le mur ou près du côté actif (`hits[].where`). Le mur figé garde son orientation (`angle`) et sa taille posée (`size`, au plus celle de la fiche) ; son centre est l'objet du sort.

**Décision.** Option 3. Un jeton est un point : une créature est « dans » le mur quand le tracé passe à moins d'une demi-case (0,75 m) de son centre. Le côté se lit tel qu'on le voit sur le plan (y vers le bas) : à droite ou à gauche du tracé, dedans ou dehors d'un anneau. Un mur qui bloque le passage donne l'abri total ; un mur opaque coupe la vue (`sceneSurLaVue().mur`). Le Silence donne, là où l'on se tient, Assourdi et `silenced` (que `refusComposantes` lit), recalculés et jamais stockés (règle 16). À la table, le mur se pose par deux touches (esquisse A de l'auteur, 13 décembre) : `POST …/combats/[id]/wall` écrit l'effet et place l'objet du sort au centre ; un bouton retourne le côté actif.

**Conséquences.** Aucune migration. Un pas à travers un mur qui bloque est signalé au journal, pas refusé (le jeton est écrit avant la lecture des zones ; le MJ arbitre, comme pour la peur). `castSpell` refuse un sort à composante verbale lancé depuis une zone de Silence (`mouth_not_free`), sauf Sort subtil, pour la table comme pour le solo. Restent (V4-179) : le solo (placer le mur sans plan, esquisse C), les dégâts à l'apparition, les murs qu'on brise (Mur de glace, de pierre), les autres murs du SRD, et les sorts de monstre sous Silence.

**Suite (V4-179, 13 décembre).** En solo, le moteur pose le mur entre le lanceur et la cible nommée (esquisse C). Un moment `appear` (la première pose, quand `wall.size` est encore vide) joue les coups d'apparition et la poussée hors du mur (`wall.pushes_out`) ; qui est touché se lit aux places d'avant la poussée. Le pas d'une joueuse à travers un mur qui bloque est désormais refusé (les zones sont lues avant d'écrire la place) ; le MJ reste libre. `wall.cover` donne un abri sans bloquer (Barrière de lames). Le Silence donne l'immunité au tonnerre par un modificateur de zone, et bloque aussi les sorts verbaux des monstres et des PNJ solo.

