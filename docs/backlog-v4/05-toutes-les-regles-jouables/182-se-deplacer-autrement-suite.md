# ☑ V4-182 — Se déplacer autrement, suite : ce qui reste après V4-91 · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-91 (13 décembre 2026). Le personnage du solo grimpe, nage, rampe, vole et saute au bon coût sur le plan ; restent les cas que la première PR n'a pas couverts.

**À faire.**
- **L'allure à la table** : aujourd'hui la table compte ramper et l'espace des ennemis, mais grimper, nager ou voler ne se choisissent pas en posant un jeton. Il faut un geste à l'écran : **esquisses d'abord**, attendre le choix de l'auteur.
- **Le pas des PNJ au plus près** : en solo, un PNJ subit le sol difficile du lieu (moitié de sa vitesse), pas encore les zones de terrain difficile, l'espace du personnage ni le fait de ramper à terre (`terrainPourLePas` existe, il reste à le passer à `moveToward`, `stepToward` et `seekCover` dans `soloNpcTurns.ts`).
- **Être en vol** : aucun état ne dit qu'une créature est en l'air ; `tombeEnVol` attend son appelant, et la chute (V4-92) ses dégâts.
- **Le saut en hauteur** et la hauteur des meubles : le plan ne connaît pas la hauteur d'un obstacle ; un saut en longueur passe au-dessus de tout, sans le test d'Athlétisme DD 10 d'un obstacle bas.
- **L'eau sur le plan** : aucune case n'est de l'eau ; « je nage » se paie comme une nage, où qu'on soit.
- **Le Mur d'épines** (V4-181, facteur 4) : le coût du pas en solo lit le terrain difficile des zones (`sceneEn`), pas encore le `movement_cost` d'un mur.
- **L'élan** : payé (3 m), mais le personnage ne recule pas sur le plan pour le prendre.

**Critères d'acceptation** (revus à la clôture : un PNJ à terre se relève avant de marcher, V4-68 ; le vol et le Mur d'épines passent en V4-186)
- [x] Un PNJ dans une zone de terrain difficile parcourt la moitié de sa vitesse sur le plan ; l'espace d'un ennemi de sa taille lui barre le passage (tests `npcPlanMoves.test.ts`).
- [x] À la table, grimper sans vitesse d'escalade coûte double, voler prend la vitesse de vol (refusé sans elle), un saut trop long est refusé avec sa portée et rien n'est écrit (tests `combatPositionsAllure.test.ts`, `deplacement.test.ts`).
- [ ] ~~Une créature en vol jetée à terre tombe~~ → V4-186 (il faut d'abord savoir à quelle hauteur elle vole).
- [ ] ~~Traverser un Mur d'épines en solo coûte quatre mètres par mètre~~ → V4-186 (PR 379, V4-181, pas encore fusionnée).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-91, V4-92, V4-181.

**Ce qui a été fait** (13 décembre 2026, branche `claude/project-thread-a4efr6`, sans migration).
- **Le pas des PNJ** (`soloNpcTurns.ts`, `terrainDuPnj`) : `terrainPourLePas` reçoit le sol du lieu, les zones de terrain difficile qui touchent ce PNJ (`facteurDesZonesPour`, extrait de `deplacementSolo.ts`) et l'espace des autres (taille lue sans requête de plus : la fiche du personnage n'est relue que si un autre geste l'a chargée) ; passé à `moveToward`, `stepToward`, `seekCover`. La division de la vitesse par le sol difficile disparaît (le terrain la remplace).
- **L'allure à la table, esquisse A** (choisie par l'auteur le 13 décembre) : `SelecteurDAllure.tsx` sous la capsule du tour d'un PJ (volet de la joueuse et volet du MJ) ; le choix vit en mémoire sur l'appareil (`lib/ui/allureDuTour.ts`), daté du tour, et part avec le pas (`allure`, `saut` dans `moveParticipantSchema`). Le serveur (`combatPositions.ts`) : vitesse de l'allure (`vitesseDeLAllure`), surcoût sans la vitesse dédiée, en vol le sol peint ne gêne pas ; refus `no_fly` et `jump_too_far` AVANT d'écrire. Le saut (`sautALaTable`) : élan acquis après 3 m courus ce tour, ou payé 3 m ; en hauteur, la hauteur franchie se paie ; retomber sur un sol difficile ajoute au journal « Acrobaties DD 10, à terre si raté ». « Sauter… » se referme après un saut. La capsule du MJ se rafraîchit au pas (mouvement cumulé rendu par la route).
- Vérifié à l'écran du MJ (Banc d'essai) : grimper compte double, saut trop long refusé (« Trop loin pour un saut : 2 m au plus. »), saut avec élan compté 3 m de plus.
- **Reste → V4-186** : être en vol (avec une hauteur) et tomber, la hauteur des obstacles et l'Athlétisme DD 10, l'eau sur le plan, le recul pour l'élan, le Mur d'épines en solo, le jet d'atterrissage par la fenêtre de dés de la table (il faut un type de demande « test de compétence »), l'allure des monstres à la table (leur mouvement n'y est pas compté).
