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

**Critères d'acceptation** (revus à la clôture : un PNJ à terre se relève avant de marcher, V4-68 ; le Mur d'épines passe en V4-186)
- [x] Un PNJ dans une zone de terrain difficile parcourt la moitié de sa vitesse sur le plan ; l'espace d'un ennemi de sa taille lui barre le passage (tests `npcPlanMoves.test.ts`).
- [x] À la table, grimper sans vitesse d'escalade coûte double, voler prend la vitesse de vol (refusé sans elle), un saut trop long est refusé avec sa portée et rien n'est écrit (tests `combatPositionsAllure.test.ts`, `deplacement.test.ts`).
- [x] Une créature en vol jetée à terre tombe et subit la chute : en solo (`turnLoop`, `chuteDuVol`), à la table (fenêtre de chute du MJ, `volALaTable.test.ts`, `enVol.test.ts`).
- [ ] ~~Traverser un Mur d'épines en solo coûte quatre mètres par mètre~~ → V4-186 (PR 379, V4-181, pas encore fusionnée).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-91, V4-92, V4-181.

**Ce qui a été fait** (13 décembre 2026, branche `claude/project-thread-a4efr6`, sans migration).
- **Le pas des PNJ** (`soloNpcTurns.ts`, `terrainDuPnj`) : `terrainPourLePas` reçoit le sol du lieu, les zones de terrain difficile qui touchent ce PNJ (`facteurDesZonesPour`, extrait de `deplacementSolo.ts`) et l'espace des autres (taille lue sans requête de plus : la fiche du personnage n'est relue que si un autre geste l'a chargée) ; passé à `moveToward`, `stepToward`, `seekCover`. La division de la vitesse par le sol difficile disparaît (le terrain la remplace).
- **L'allure à la table, esquisse A** (choisie par l'auteur le 13 décembre) : `SelecteurDAllure.tsx` sous la capsule du tour d'un PJ (volet de la joueuse et volet du MJ) ; le choix vit en mémoire sur l'appareil (`lib/ui/allureDuTour.ts`), daté du tour, et part avec le pas (`allure`, `saut` dans `moveParticipantSchema`). Le serveur (`combatPositions.ts`) : vitesse de l'allure (`vitesseDeLAllure`), surcoût sans la vitesse dédiée, en vol le sol peint ne gêne pas ; refus `no_fly` et `jump_too_far` AVANT d'écrire. Le saut (`sautALaTable`) : élan acquis après 3 m courus ce tour, ou payé 3 m ; en hauteur, la hauteur franchie se paie ; retomber sur un sol difficile ajoute au journal « Acrobaties DD 10, à terre si raté ». « Sauter… » se referme après un saut. La capsule du MJ se rafraîchit au pas (mouvement cumulé rendu par la route).
- Vérifié à l'écran du MJ (Banc d'essai) : grimper compte double, saut trop long refusé (« Trop loin pour un saut : 2 m au plus. »), saut avec élan compté 3 m de plus.
- **Complété avant fusion** (« Compléter d'abord », esquisses A, A, A choisies par l'auteur le 13 décembre, toujours sans migration) :
  - **En l'air en solo** : « je m'envole (à 6 m) » met le PJ en l'air (`etatDeVolApres`, `scene.enVol`), « je me pose » le ramène ; jeté à terre ou neutralisé en l'air, il tombe (`chuteDuVol`, `degatsDeChute`).
  - **En l'air à la table** : marque `en_vol:<m>` sur la ligne (`src/core/rules/enVol.ts`), ▲▼ de 1,5 m sous les pastilles quand Voler est choisi (route `hauteur`, payée en mètres de vol), badge « ↑6 » sur le jeton, un jeton en l'air vole quand il bouge, « Marcher » le pose, la fin du combat aussi. À terre ou neutralisé en l'air : la fenêtre de chute du MJ (`FenetreDeChute.tsx`, route `chute`) : dés de l'app, vrais dés, ou « se pose sans dommage ».
  - **La hauteur des obstacles** (solo) : `hauteurDuMeuble` (une trentaine de meubles), `obstacleDuSaut` : un obstacle bas demande Athlétisme DD 10, trop haut refuse le saut.
  - **L'élan** se court sur 3 m libres derrière (`placePourLElan`), sinon refusé.
  - **L'eau, la paroi et le vide** : trois pinceaux du MJ ; l'eau se nage, la paroi se grimpe (un mètre de plus par mètre sans la vitesse), le vide refuse le pas à pied et l'atterrissage d'un saut.
  - **Le jet d'atterrissage** : « Acrobaties DD 10 » par la fenêtre des sauvegardes, des deux côtés (`effect.skill` d'une demande : aucune migration).
  - **L'allure des monstres** à la table : pastilles d'après leur bloc de statistiques (journal, sans compte du mouvement).
  - Vérifié à l'écran du MJ : un jeune dragon rouge monte à 4,5 m (badge, état « En l'air : 4,5 m »), mis à terre, la fenêtre « Chute de 4,5 m : 1d6 contondants » applique les dégâts et le pose.
- **Deuxième complément** (« Compléter d'abord » encore, esquisses A, A, A du 13 décembre, sans migration) :
  - **Obstacle bas / obstacle haut** : deux pinceaux de plus (`low`, `high`) ; sauter par-dessus un bas demande « Athlétisme DD 10 » par la fenêtre des tests (raté : le jeton revient devant, `effect.retour`) ; un haut refuse le saut (`jump_blocked`). À pied, le bas compte comme un terrain difficile, le haut se grimpe. `obstaclesSousLeSaut`.
  - **La chute des deux côtés** : la joueuse a la même fenêtre pour son PJ (dés de l'app ou vrais dés, écritures signées) ; « se pose sans dommage » reste au MJ ; la seconde réponse lit « déjà résolue ».
  - **L'élan** : une trace pointillée de 3 m derrière le jeton pendant le glissé (rouge sans place, `traceDElan`) ; le serveur refuse un élan payé sans 3 m libres (`no_run_up`).
  - Vérifié à l'écran : trace d'élan, obstacle haut refusé, obstacle bas raté au vrai dé (le jeton revient devant), fenêtre « Tu tombes » sur le téléphone de la joueuse (2d6 lancés, À terre). Données d'essai effacées, état du personnage rétabli.
- **Reste → V4-186** : le Mur d'épines en solo et le Mur de vent qui laisse passer qui vole (PR 379).
