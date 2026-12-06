# Backlog V3.2 — 14. Les plans d'espace

Question de l'auteur (29 novembre) : une grille viendra à terme (« je fouille la zone » autour de moi n'est pas « je fouille la rue »), mais comment l'articuler avec la génération du monde, où chaque partie a sa carte et où les détails n'existent qu'une fois découverts ?

Choix de l'auteur (fil « Concevoir la grille avec la génération du monde ») : **un plan en mètres pour chaque espace, tiré à la demande à graine fixe** (option B), puis, en seconde étape, **le plan de ville tiré à la première visite** depuis les traits d'Azgaar. Décision : ADR 0132.

## Ce qui existe (vérifié le 29 novembre)

- **La géométrie sans cases** : positions en mètres, distances, cônes, lignes, sphères (`src/core/rules/geometry.ts`, ADR 0077) ; le plan de combat à table (`PlanCombat`).
- **Qui voit qui** : lumière, sens, Invisible et Caché (`src/core/rules/perception.ts`, ADR 0078).
- **Les espaces** : le bloc `rooms` (`src/core/schemas/blocks/rooms.ts`) : identifiant, nom, description, exposition. Aucune géométrie.
- **Les indices de lieu** posés à l'arrivée en paragraphe dissimulé (V3.2-121), sans place précise dans le lieu.
- **Les graines** : `deriveSeed` (`src/core/worldgen/seed.ts`), graine de partie (ADR 0126).

## Ordre recommandé

V3.2-122 et 123 d'abord (noyau pur, testable en millisecondes). Puis 124 (ce qui change), 125 (positions dans la scène), 126 (fouille et indices), 127 (le combat sur le plan), 128 (le récit lit le plan). La seconde étape (129 à 132) commence par l'étude du portage, 129.

---

### ☑ V3.2-122 — Noyau : le plan d'un espace, tiré à graine fixe · `M` · sans modèle IA · Modèle conseillé : Opus

- `src/core/worldgen/spacePlan.ts` : `drawSpacePlan(gabarit, pièce, agrégats, graine)` rend les dimensions, les sorties sur les bords (vers les autres pièces du lieu ou dehors) et le mobilier (position, emprise, repère, bloque la vue, abri).
- Le champ facultatif `features` du bloc `rooms` (liste de repères que la pièce doit contenir, sans changer `__v`) : le tirage les pose d'abord. Un repère sans place possible est signalé, jamais ignoré en silence.
- La graine : `deriveSeed(graine de partie, lieu, pièce)`.
- Tests d'abord.

**Critères d'acceptation**
- [x] Le même appel rend toujours le même plan ; deux pièces différentes rendent deux plans différents.
- [x] Les repères de `features` sont tous posés, sans chevauchement, et chaque sortie reste accessible.
- [x] Aucune dimension ne dépasse 40 m.

**Fait (5 décembre).** `src/core/worldgen/spacePlan.ts` (`drawSpacePlan`), tests dans `spacePlan.test.ts`. Le tirage compte en demi-mètres entiers ; devant chaque sortie, un passage de 1,5 m reste libre, et un meuble n'est posé que si toutes les sorties restent reliées (parcours en largeur sur des cases de 0,5 m). Un repère demandé que le gabarit ne connaît pas devient un objet d'un mètre, sans abri ni masque. Un repère demandé, ou un meuble obligatoire, sans place va dans `unplaced`. Champ `features` ajouté au bloc `rooms`. Rien n'est encore branché : le service viendra avec V3.2-125.

### ☑ V3.2-123 — Les gabarits d'espace · `M` · sans modèle IA · Modèle conseillé : Sonnet

- Une quinzaine de gabarits écrits en données, dans le code comme les archétypes (ADR 0127) : salle commune, comptoir, cuisine, chambre, cave, atelier, boutique, entrepôt, nef, cour, écurie, rue, ruelle, place, quai.
- Chaque gabarit : plage de dimensions, mobilier probable avec ses drapeaux, sorties typiques, variantes selon la richesse de la ville (`settlement.wealth`).
- Le genre d'une pièce se déduit de son nom quand il n'est pas donné, comme `outdoorKindOf` (V3.2-121).
- Pour le rendu et la vue (ADR 0133) : chaque meuble porte un caractère et deux couleurs de repli (V3.2-140), et un drapeau « éclaire » avec sa portée en mètres (cheminée, lanterne) pour la lumière de V3.2-139.

**Sous-tâches Haiku** : recenser les noms de pièces déjà présents dans les blocs `rooms` des mondes de test.

**Critères d'acceptation**
- [x] Chaque gabarit passe le schéma de V3.2-122 et produit un plan valide pour trois graines.
- [x] Une auberge modeste et une auberge réputée donnent un mobilier différent.

**Fait (5 décembre).** Seize gabarits dans `src/core/worldgen/spaceTemplates.ts` (le comptoir est un meuble, pas un espace ; s'y ajoutent la forge et une pièce ordinaire de repli), avec leur schéma Zod `zSpaceTemplate`. Chaque meuble porte son caractère et ses deux couleurs, et une source de lumière sa portée ; le plan les recopie sur chaque meuble posé. `spaceKindOf` lit le genre dans le nom, `spaceTemplateFor` choisit le gabarit (genre donné, puis nom, puis cour dehors ou pièce ordinaire). Le tirage pose maintenant les meubles obligatoires avant les facultatifs, et essaie chaque position avant de déclarer un meuble obligatoire sans place. Sur 300 graines avec trois sorties, une seule chambre ne trouve pas la place de son lit : c'est signalé dans `unplaced`. La sous-tâche Haiku (recenser les noms de pièces des mondes de test) n'a pas servi : le genre se déduit des mots du nom.

**Dépend de.** V3.2-122.

### ☑ V3.2-124 — Ce qui change dans un plan est mémorisé · `S` · sans modèle IA · Modèle conseillé : Opus

- Le bloc `space_plan`, réservé au MJ (visibilité imposée côté serveur, comme `regime`), sur la page du lieu : par identifiant de pièce, les retouches (meuble déplacé, retiré, brisé ; objet posé avec sa position).
- Le plan affiché = le tirage + les retouches, recalculé à chaque lecture (règle 16).
- `docs/SCHEMA.md` décrit le bloc.

**Critères d'acceptation**
- [x] Un objet posé dans une pièce s'y retrouve à la visite suivante, à la même place.
- [x] Le bloc n'est jamais envoyé à un lecteur joueur.

**Fait (5 décembre).** `src/core/worldgen/spacePlanEdits.ts` : le schéma du bloc (retouches `move`, `remove`, `break`, `add`, rangées par espace, `@lieu` pour l'espace principal), `applyPlanEdits` (dans l'ordre ; une retouche qui vise un meuble absent ou sortirait de la pièce revient dans `ignored`), `withEdit`, `editsForSpace`. Un meuble brisé reste au sol sans abri ni masque. Le bloc est dans `GM_ONLY_BLOCK_TYPES` (visibilité MJ imposée par le serveur, comme `regime`), hors palette, lu sans édition sur la fiche du MJ. Aucune migration. Personne n'écrit encore de retouche : les actions de scène viennent avec V3.2-125 et 126.

**Dépend de.** V3.2-122.

### ☑ V3.2-125 — Les positions dans la scène solo · `M` · sans modèle IA · Modèle conseillé : Opus

- Le personnage et les présents ont une position dans le plan de la pièce où ils se trouvent (état de scène). À l'entrée : près de la sortie empruntée ; les présents, sur un repère qui va avec leur archétype (le tavernier au comptoir).
- Se déplacer vers un repère ou une personne : le moteur calcule la distance et le temps.
- Les zones `engaged`, `near`, `far` deviennent une lecture des distances (ADR 0077). Sans plan, elles restent celles d'aujourd'hui.

**Critères d'acceptation**
- [x] Une scène sans plan se joue exactement comme avant.
- [x] « Je m'approche du comptoir » met le personnage au contact du tavernier.

**Fait (5 décembre).** Noyau : `src/core/rules/scenePositions.ts` (`placeActors`, `approach`, `zoneBetween`, `readApproach`, `landmarkFor`) et `scenePlacement.ts` (`refreshPositions`), avec leurs tests. La scène garde `positions` (lieu, pièce, un point par acteur), champ facultatif sans changer `__v`. Serveur : `src/server/services/scenePlan.ts` tire le plan de la pièce courante (gabarit d'après le nom de la pièce, ou d'après le genre du lieu pour l'espace principal ; une pièce ouvre sur l'espace principal, l'espace principal sur dehors et sur chaque pièce), applique les retouches, puis tient les positions à jour dans le tour solo (`turnLoop.ts`, avant l'écriture de la scène, jamais en combat). Un verbe de déplacement (`APPROACH_VERBS_FR`) suivi d'un repère ou d'un présent déplace le personnage ; la phrase (« Le personnage se déplace près du comptoir (6 m). ») part dans les faits du tour pour la narration.

Les zones : à l'entrée dans une pièce, les positions font foi et réécrivent la zone de chaque présent ; ensuite, une zone changée par un effet ou par le récit fait foi, et la personne est reposée dans cette zone. Une scène sans `positions` (ou en combat) garde ses zones telles quelles.

Coût (`docs/QUOTAS.md`) : une lecture de blocs par tour hors combat, plus une lecture des noms des présents quand la phrase contient un verbe de déplacement.

**Écarts** : la distance est à vol d'oiseau (le chemin autour des meubles viendra avec la vue, V3.2-139) ; le repère d'un métier n'est connu que pour les PNJ du wiki reliés au lieu (`works_at` avec archétype), pas pour les occupants calculés ; le personnage entre par la sortie de la pièce d'où il vient, mais une pièce n'a qu'une sortie (vers l'espace principal) tant que le bloc « Pièces » ne dit pas quelles pièces se touchent.

**Dépend de.** V3.2-122, 123.

### ☑ V3.2-126 — Fouiller à portée, et la place des indices · `M` · sans modèle IA · Modèle conseillé : Opus

- Deux fouilles : « ici » (environ 3 m autour du personnage, une minute) et « la pièce » (toute la surface, en un temps qui croît avec elle). Le classement d'intention les distingue (`intent.ts`).
- L'emplacement d'un indice dans la pièce se tire de la graine et de l'indice, sur un repère qui lui convient (« sous le comptoir », « derrière l'autel ») : rien de plus n'est stocké.
- Un indice ne se révèle que dans la zone fouillée, ou par la Perception passive s'il est en ligne de vue, à portée des sens et assez éclairé (`perception.ts`), ligne de vue et lumière par `planSight.ts`, V3.2-139).
- Une fouille vide et une fouille ratée disent pareil : « tu n'as rien trouvé ».

**Critères d'acceptation**
- [x] Un indice à 10 m n'est jamais trouvé par une fouille « ici ».
- [x] Un indice derrière un meuble qui bloque la vue n'est pas vu passivement.

**Dépend de.** V3.2-121, 125.

**Fait (5 décembre).** Le noyau est `src/core/rules/searchReach.ts` : `readSearchScope`, `withinSearch`, `searchMinutes` (une minute par 10 m²), `clueSpace`, `clueSpot` et `noticesPassively`. La Perception passive porte à 9 m, en ligne de vue (`planSight`, V3.2-139) ; la pénombre retire 5, sauf vision dans le noir. Dedans, la lumière ambiante a un cran de moins que dehors, et le jour entre par la porte.
- Une fouille sans précision vaut « ici ». Elle couvre toute la pièce quand la phrase nomme la pièce ou dit « partout » (`SEARCH_ROOM_WORDS_FR`, plus le nom de la pièce où l'on est). Les minutes de la fouille passent avant la narration.
- La fouille d'un lieu (`revealCluesFromCheck`) ne garde que les indices de la zone fouillée et dit leur repère (« près du comptoir »). Sans position connue, elle couvre tout le lieu, comme avant.
- À chaque tour hors combat, `placerDansLePlan` cherche ce que la Perception passive remarque, et l'écrit lié au tour (« Annuler ce tour » le défait). Un indice d'intrigue remarqué ainsi ouvre une quête, comme un indice trouvé en fouillant.
- Fouiller un lieu sans rien à portée dit maintenant « rien trouvé ». Avant, la réponse se taisait, ce qui trahissait qu'il n'y avait rien.

**Écarts.**
- Le repère d'un indice est tiré au hasard parmi les meubles intacts. Le texte de l'indice ne sert pas encore à choisir un repère qui lui convient.
- Ajouter une pièce au lieu peut ranger un indice pas encore découvert dans un autre espace.

**Coût.** Aucune lecture de plus par tour : les blocs texte du lieu viennent dans la lecture du plan. Il y a une lecture de plus pour une fouille de toute la pièce, qui doit mesurer sa durée. Quand la Perception passive remarque un indice, s'ajoutent la garde de MJ, les facettes déjà connues et une écriture.

### ☐ V3.2-127 — Le combat solo sur le plan · `M` · sans modèle IA · Modèle conseillé : Opus

- À l'ouverture d'un combat (ADR 0121), les positions de la scène deviennent celles du plan de combat ; le mobilier donne l'abri.
- Le plan s'affiche dans une fenêtre repliable (décision du 18 novembre), en réutilisant `PlanCombat`. Le dessin et la ligne de vue suivent l'ADR 0133 (V3.2-139, 140).
- Les tactiques des PNJ (moral, but, V3.2-73) choisissent leurs déplacements sur le plan.

**Critères d'acceptation**
- [x] Un adversaire derrière un comptoir (abri demi) a +2 à la CA contre une attaque à distance.
- [x] Un combat dans une scène sans plan se joue comme aujourd'hui.

**Dépend de.** V3.2-125.

**Première partie faite (6 décembre).**
- `src/core/rules/planCover.ts` (`coverBetween`, `coverAcBonus`) applique les règles 2024 : un meuble intact traversé par le segment de l'attaquant à la cible l'abrite, et seul le meilleur abri compte. L'abri demi donne +2 à la CA, l'abri aux trois quarts +5. Avec un abri total, on ne peut pas viser : l'attaque est refusée (`total_cover`), et aucun combat ne s'ouvre. La règle vaut aussi au corps à corps, à travers un comptoir.
- À l'ouverture du combat, chacun entre là où il se tenait dans le plan (`pos_x`, `pos_y`).
- L'attaque d'arme du personnage (`abriDeLaCible`) mesure l'abri sur les positions de la scène avant le combat, et sur celles des participants pendant. Sans plan ou sans position, rien ne change.

**Reste.**
- Les attaques des PNJ et les sorts d'attaque ne lisent pas encore l'abri.
- Les créatures ne donnent pas encore d'abri.
- Les PNJ ne choisissent pas encore leurs déplacements sur le plan.
- La fenêtre repliable du plan attend le dessin (V3.2-140).

**Coût.** À chaque attaque d'arme du personnage : la scène, les blocs du lieu et, en combat, les lignes des participants.

### ☐ V3.2-128 — Le récit lit le plan · `S` · **avec modèle IA** · Modèle conseillé : Opus

- Le contexte de narration reçoit les repères et les sorties de la pièce, et où sont les présents, encadrés comme donnée (règle 10).
- Un objet ou une sortie que la narration invente et que le plan n'a pas est refusé, ou posé s'il trouve une place (`narratedItem.ts`, ADR 0104 §2).

**Critères d'acceptation**
- [ ] Avec le modèle local, la narration ne cite aucune porte absente du plan sur dix tours de test.

**Dépend de.** V3.2-125.

---

## Seconde étape : le plan de ville à la demande

### ☐ V3.2-129 — Étude : porter TownGeneratorOS · `S` · sans modèle IA · Modèle conseillé : Opus

- Lire TownGeneratorOS (Watabou, GPL-3.0, Haxe) : taille, ce qu'il produit (remparts, quartiers, rues, bâtiments), ce qu'il demande en entrée, et ce qu'il faudrait porter en TypeScript pur pour `src/core`.
- Comparer avec un générateur écrit à la main, et avec toute autre bibliothèque ouverte trouvée.
- Amender l'ADR 0132 ; prévoir la notice dans `NOTICE.md` si du code est repris.

**Critères d'acceptation**
- [ ] L'auteur choisit entre portage et écriture à la main, avec une estimation en tickets.

### ☐ V3.2-130 — Noyau : le plan d'une ville, tiré à la première visite · `M` · sans modèle IA · Modèle conseillé : Opus

- Depuis la population et les drapeaux de la ville d'Azgaar (remparts, citadelle, port, place, temple, bidonville) et une graine dérivée de la graine de partie et de la ville : remparts, quartiers, rues, empreintes des bâtiments.
- Fonction pure ; rien n'est stocké.
- Taille réelle à fixer par V3.2-129 (à découper si plus gros que `M`).

**Critères d'acceptation**
- [ ] Le même appel rend toujours le même plan ; une ville sans remparts n'en a pas.

**Dépend de.** V3.2-129.

### ☐ V3.2-131 — Raccorder les lieux du wiki au plan de ville · `M` · sans modèle IA · Modèle conseillé : Opus

- Chaque lieu qui a déjà une page reçoit un bâtiment du plan, selon son genre et son quartier ; les autres bâtiments restent anonymes jusqu'à ce qu'on y entre.
- Une rue du plan devient un ou plusieurs espaces au sens de V3.2-122.

**Critères d'acceptation**
- [ ] Aucun lieu existant ne reste sans bâtiment ; aucun bâtiment n'a deux lieux.

**Dépend de.** V3.2-130.

### ☐ V3.2-132 — Afficher le plan de ville, au fil des découvertes · `M` · sans modèle IA · Modèle conseillé : Sonnet

- Le plan de ville s'affiche dans le volet de la carte, dessiné selon l'ADR 0133 (V3.2-140) ; seules les rues et les bâtiments découverts sont dessinés (brouillard de guerre, ADR 0117), filtrés côté serveur.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Un bâtiment non découvert n'est jamais envoyé au client.

**Dépend de.** V3.2-131.
