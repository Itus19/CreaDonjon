# ☑ V4-91 — Se déplacer autrement : sauter, grimper, nager, ramper, voler, le terrain difficile · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Le moteur compte les mètres d'un déplacement, mais toutes les façons de bouger coûtent pareil et aucune n'a sa règle. Une fois le ticket fait, sauter, grimper, nager, ramper, voler et traverser un terrain difficile suivent le SRD, sur le plan comme dans les zones abstraites.

**Ce ticket ne refait pas** : le budget de déplacement du tour (V4-64), Foncer (V4-66), les plans d'espace et leurs chemins (ADR 0132, `planPaths.ts`), l'allure de voyage entre deux lieux (ADR 0139, déjà jouée), la chute et ses dégâts (V4-92).

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- Le coût : grimper, nager et ramper coûtent un mètre de plus par mètre, sauf vitesse d'escalade ou de nage ; le terrain difficile aussi ; les coûts se cumulent.
- Sauter : longueur et hauteur d'après la Force, avec ou sans élan ; le saut prend sur le déplacement.
- Voler : vitesse de vol, vol stationnaire ; une créature jetée à terre ou immobilisée en vol tombe (la chute est dans V4-92).
- Se relever coûte la moitié de la vitesse : **fait par V4-68** (solo, personnage et PNJ ; ramper aussi) ; traverser l'espace d'une créature (alliée, ennemie, selon la taille) ; ne pas finir dans un espace occupé.
- Sur un plan, le mobilier et le sol disent où le terrain est difficile ; sans plan, le moteur le déduit du lieu (marais, éboulis, neige).
- Le DD d'une escalade ou d'une nage difficile reste celui de `fineDc.ts`.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] Avec 9 m de vitesse, un personnage grimpe 4,5 m ; avec une vitesse d'escalade, 9 m (tests).
- [x] Le saut en longueur d'un personnage de Force 14 avec élan suit la règle ; sans élan, la moitié (tests).
- [x] Ramper en terrain difficile coûte trois mètres par mètre (test).
- [x] Sur un plan, un chemin qui traverse un terrain difficile coûte plus que le détour quand le détour est plus court en coût (test).
- [x] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [x] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-64.

**Ce qui a été fait** (13 décembre 2026, PR 382 fusionnée, sans migration ni changement d’écran).
- **Le noyau** `src/core/rules/deplacement.ts`, chiffres dans `data/srd/deplacement-2024.json` : un mètre coûte le facteur du terrain (1, 2 en terrain difficile, plus pour un mur lent) plus un mètre par gêne de l'allure (grimper ou nager sans la vitesse, ramper à terre, traîner sa prise) : ramper en terrain difficile coûte 3, grimper en terrain difficile le triple (`coutParMetre`, `surcoutDeLAllure`, `vitesseDeLAllure`). Le saut (`porteeDuSaut`, d'après `sheet.jump` ; `elanDuSaut` : 3 m déjà courus ce tour, ou l'élan pris exprès et payé ; `atterrissageDuSaut` en ligne droite, par-dessus un meuble ou vers un point). Le vol (`tombeEnVol`). L'espace des autres (`peutTraverser`, `espaceDifficilePour`, `rayonDeLEspace`). Le sol du lieu (`terrainDifficileDuLieu`), et `terrainPourLePas` qui réunit tout pour le plan.
- **Le plan** : `walkDistances`, `walkPath` et `stepToward` prennent un `TerrainDuPlan` (facteur par point, surcoût de l'allure, points barrés) ; entrer dans une case coûte sa longueur fois son facteur, le plus court chemin évite le terrain difficile quand le détour coûte moins. Un meuble `difficult` (tas de charbon, d'ordures, de filets) ou brisé se traverse à double coût au lieu de barrer. L'article « une » se lit enfin en entier (« une table » était lue « e table »).
- **Le solo** : `pasDuPjEnCombat` compte le terrain (zones du combat, sol du lieu, espace des autres : un ennemi de sa taille barre le passage) et l'allure ; « je grimpe vers… », « je nage… », « je vole… » (vitesse de vol : au-dessus des meubles) déplacent à leur coût, le fil dit les mètres de mouvement dépensés. « Je saute par-dessus la table », « je prends mon élan et je saute… » : saut en ligne droite payé sur le mouvement, trop court il ne part pas, à terre il ne saute pas, retomber en terrain difficile demande Acrobaties DD 10 (dés du serveur) ou À terre. Le sol du lieu (`solDifficileDuLieu` : nom du lieu ou de la pièce dans `DIFFICULT_GROUND_WORDS_FR`, ou la neige dehors) compte aussi au toucher du plan, au recul et pour les PNJ (la moitié de leur vitesse sur le plan).
- **La table** : à terre, chaque mètre coûte un mètre de plus ; l'espace d'une créature non alliée traversé en ligne droite compte en terrain difficile.
- Tests : `deplacement`, `planPaths`, `scenePlanAutrement` ; `vueDuPlan` simule le sol.
- **Reste** (V4-182) : l'allure choisie à la table (un bouton, esquisses d'abord), le terrain des PNJ au pas près (zones, espaces, ramper), l'état « en vol » et la chute (avec V4-92), le saut en hauteur et la hauteur des obstacles, l'eau sur le plan, le Mur d'épines (V4-181) dans le coût du pas en solo.
