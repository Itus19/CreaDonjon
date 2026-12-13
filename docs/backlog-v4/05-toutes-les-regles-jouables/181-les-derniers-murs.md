# ☑ V4-181 — Les derniers murs : Mur de vent, Mur prismatique et ce que V4-179 laisse à la main · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-179 (13 décembre, ADR 0172) a laissé : deux murs du SRD qu'aucune brique ne joue encore, et des détails des murs joués qui restent à la main.

**À faire.**
- **Lire d'abord** : `docs/adr/0172-le-mur-est-une-zone-qui-dure.md` (et sa suite V4-179), `src/core/rules/zones.ts` (murs et pans), `src/server/services/pansDeMur.ts`.
- **Mur de vent** : les projectiles et les gaz qui le traversent, la sauvegarde de Force à l'apparition.
- **Mur prismatique** : ses sept couches, chacune avec sa sauvegarde et son effet, et les sorts qui en défont une.
- **Mur d'épines** : le quadruple du déplacement à travers la haie (aujourd'hui le double, en terrain difficile).
- **La poussée d'un mur** du côté que choisit le lanceur (aujourd'hui, du côté où se tient la créature).
- **Mur de glace** : la nappe d'air glacial d'une section détruite (sauvegarde de Constitution, 5d6 froid).
- **Mur de pierre** : l'effondrement des pans voisins, au choix du MJ.
- **Les demandes de sauvegarde** (`saveRequests`) et les défenses d'un PNJ du wiki lisent les modificateurs des zones (immunité au tonnerre du Silence).

**Critères d'acceptation**
- [x] Un projectile tiré à travers un Mur de vent rate d'office.
- [x] Traverser un Mur d'épines coûte quatre mètres par mètre.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-179.

**Ce qui a été fait (13 décembre, PR 379, avec V4-179, sur le « Compléter d'abord » de l'auteur).**
- **Mur d'épines** : `wall.movement_cost` (4) ; `coutDuPas` compte chaque tronçon au plus grand des facteurs (terrain difficile 2, mur 4).
- **Mur de glace** : un coup `where: "breach"` frappe qui entre dans la brèche d'un pan brisé (Constitution, (niveau − 1)d6 froid, moitié sur une réussite).
- **Mur de vent** (`wind-wall`) : Force 4d8 contondants à l'apparition ; `wall.blocks_projectiles` : une flèche, un carreau ou une arme à munitions tiré à travers rate (`estUnProjectile`, `murQuiDevie`), à la table (`targetedRoll`) comme pour les PNJ en solo (`soloNpcTurns`).
- **Mur prismatique** (`prismatic-wall`, ligne ou globe, 10 minutes sans concentration) : le traverser, ce sont sept sauvegardes de Dextérité (12d6 feu, acide, foudre, poison, froid ; Entravé ; Aveuglé) ; le lanceur et les créatures désignées passent ; opaque ; il arrête les projectiles ordinaires.
- **Côté de la poussée** (esquisse A de l'auteur : une flèche par créature) : `poussesHorsDuMur` prend `retourne` ; à la table, le mur tracé reste en aperçu (`apercuDeLaPoussee`) tant que le lanceur n'a pas validé, une touche sur une créature retourne sa flèche ; la route `wall` prend `retournes`. En solo, `retournesParLeLanceur` : ses adversaires loin de lui, ses alliés de son côté.
- **Effondrement** (esquisse A : voisins proposés à la chute) : toucher une brèche ouvre « pan N · tombé » ; le MJ seul y voit « Faire tomber le pan N » pour chaque voisin debout (`faireTomberUnPan`, route `wall` avec `faireTomber`).
- **Silence et zones dans les demandes de sauvegarde** : `saveRequests` passe par `defensesAvecLesZones` (le personnage par une lecture signée, le MJ par `targetDamageDefenses` avec les zones).
- **Mur prismatique, les restes** (second « Compléter d'abord » de l'auteur) : coup `where: "near"` + `reach` + `needs_sight` (à 6 m ou moins, qui voit le mur : Constitution ou Aveuglé 1 minute) ; tenue `hold` d'un coup, avec sa sauvegarde répétée : l'indigo compte trois réussites ou trois échecs (`tally`, Pétrifié à la limite), la violette se rejoue au début du tour du lanceur (`on: "source_turn_start"`, ratée : la créature quitte le plan) ; `wall.blocks_spells` : un sort visé à travers ne part pas (abri total), à la table comme en solo ; `wall.fails_if_occupied` : posé sur une créature, le sort prend fin sans effet.
- **Couches** (esquisse A de l'auteur : la couche du dessus se vise) : `wall.layers` (sept, de la rouge à la violette : dégâts d'un type et seuil, ou sorts qui la défont, et ce qu'elle arrête) et `wall.layers_ac` (10) ; les coups portent `layer` et cessent avec leur couche. Marques `couche:<id>:<dégâts>` (ou `:x`) sur l'objet du sort (`frapperUneCouche`, `couchesTombees`, `coucheDuDessus`, `coupsActifs`) ; la dernière tombée, le mur tombe. À la table, la carte du mur montre les sept pastilles et « Attaquer la couche X » la met en tête des cibles de l'outil de dés ; seuls les dégâts de son type comptent ; Bourrasque visée la défait d'un coup ; le MJ a « Défaire la couche X » pour les sorts sans jet ciblé (Passe-muraille, Lumière du jour, Dissipation de la magie). En solo, « je frappe le mur » vise la couche du dessus, et un sort lancé sur le mur la défait (`sortSurUnMurEnSolo`, qui ouvre aussi un pan ou fait tomber un Mur de force).
- **Mur de vent à coudes** (esquisse A de l'auteur) : `wall.free_shape` ; chaque touche ajoute un coude, la longueur restante s'affiche, « Terminer le mur » le pose (`murPoseParCoudes`, route `wall` avec `points`) ; le tracé figé (`wall.trace`, relatif à l'objet du sort, posé à mi-longueur) sert à chaque tronçon : dedans, traversée, projectiles déviés, côté. En solo, il reste droit.
- **Les trois derniers écarts** (troisième « Compléter d'abord ») : la lumière d'une zone (`scene.light` : vive puis faible, depuis le tracé d'un mur), lue par la vue (`lightAt`, `lumiereEnPlace`) ; le Mur prismatique éclaire 30 m puis 30 m. Un tir à distance à travers un mur (`murQuiDevie` avec `{ projectile, magique }`) : la couche rouge arrête tout tir non magique, l'orange tout tir magique (`armeMagique` : un modificateur « avec cette arme » vient de l'objet, Arme +1 ou Arme sacrée) ; le Mur de vent laisse passer une flèche magique. À la table (`targetedRoll`), pour les PNJ en solo, et pour le personnage solo (`murQuiArreteLeTirSolo`). Couche verte : dans le SRD 5.2.1, seul Passe-muraille ouvre un passage dans une surface solide ; un sort maison qui le fait s'ajoute aux `spells` de la couche, ou le MJ la défait.
- Aucune migration.

- **Le dernier écart du Mur de vent** (quatrième « Compléter d'abord », l'auteur a choisi « Tout dans cette PR ») : une zone `scene.gas` (Nappe de brouillard, Nuage nauséabond, Brume mortelle, trois sorts jouables ajoutés) n'est plus là où se dresse un mur `wall.repels_gas` (`chasseePar`, lu par `dansLaZone`). `wall.bars` nomme qui le mur arrête alors que d'autres passent : une créature en vol de taille P ou moins (`flying_up_to`), ou qui porte un état (`conditions` : `forme_gazeuse`). `murQuiBloqueLePas` et `arretAvantLeMur` prennent un `Passant` (vole ce pas-ci, taille, états) : le pas du personnage solo (allure « vol » de V4-91), le familier qui vole vers un ennemi, le pas posé à la table (états seulement). Forme gazeuse devient jouable (état `forme_gazeuse`, résistances, Immunité contre À terre, Avantage aux sauvegardes de For, Dex, Con, vol de 3 m, ni parole ni sort, fin à 0 PV).

**Reste à la main** (écarts de couverture, mot pour mot dans `playable-2024.json`) : le Mur de vent et le Mur prismatique n'ont plus d'écart. Sur la table, le vol d'un jeton posé à la main n'est pas encore connu (l'état « en vol » arrive avec V4-182) : le Mur de vent n'y arrête que la forme gazeuse. Forme gazeuse : occuper l'espace d'une autre créature, les ouvertures étroites et les liquides, l'attaque interdite et la cible de plus par niveau restent à la main. Nuages : la dispersion par Bourrasque, le rayon du brouillard qui croît, le déplacement de la Brume mortelle.
