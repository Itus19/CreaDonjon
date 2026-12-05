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
- Le rendu hybride et la vue sur le plan sont tranchés par l'ADR 0133 : lumière par case de 1,5 m et ligne de vue par lancer d'ombres (V3.2-137, réutilisé par la fouille de V3.2-126), dessin client par genre de meuble avec un caractère et deux couleurs de repli (V3.2-138).
- `specs/generation-du-monde.md` §7 renvoie ici. `docs/SCHEMA.md` gagne le bloc `space_plan` avec V3.2-124.
- Hors périmètre : la taille des créatures (un jeton reste un point), les étages superposés dans un même plan, les terrains hors des villes.
