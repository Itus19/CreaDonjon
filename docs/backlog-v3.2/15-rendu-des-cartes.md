# Backlog V3.2 — 15. Le rendu des cartes

Question de l'auteur (5 décembre) : un rendu en caractères colorés à la Dwarf Fortress conviendrait-il aux cartes, ou fait-il perdre du visuel pour rien face à Azgaar ? Une démo jouable compare les deux habillages sur les mêmes données : https://claude.ai/artifact/AcxzegBPwYesirmwjK9aVL

Choix de l'auteur (fil « Comparer rendu ASCII et carte Azgaar ») : **l'hybride**. La carte du monde dessinée façon Azgaar ; les plans d'espace dessinés sur leur trame, avec un caractère pour tout objet qui n'a pas encore de dessin. Décision : ADR 0133.

## Ce qui existe (vérifié le 5 décembre)

- **La carte gardée** : le bloc `generated_world` (`src/core/schemas/blocks/generatedWorld.ts`) garde le monde abstrait (villes, États, liens), **sans aucune géométrie** : ni cellules, ni côtes, ni rivières.
- **Les plans d'espace** : spécifiés par l'ADR 0132 et V3.2-122 à 132, pas encore construits.
- **Qui voit qui** : niveaux de lumière et sens (`src/core/rules/perception.ts`, ADR 0078), sans calcul de ligne de vue sur un plan.
- **Le plan de combat à table** : `components/shell/combat/PlanCombat.tsx`.
- **La démo** : un lancer d'ombres, une carte de lumière par case et le dessin des deux habillages, en canvas 2D sans bibliothèque. Copie dans les fichiers du projet (`apercu-ascii/index.html`) : elle sert de croquis, pas de code à reprendre tel quel.

## Ordre recommandé

V3.2-139 dès que V3.2-122 est fusionné, puis 140. Pour la carte du monde : 141, puis 142, puis 143. Les deux suites sont indépendantes.

---

### ☑ V3.2-139 — Noyau : la lumière et la vision sur la trame d'un plan · `M` · sans modèle IA · Modèle conseillé : Opus

- `src/core/rules/planSight.ts` : à partir d'un plan d'espace (V3.2-122) et de ses sources de lumière (meubles qui éclairent, torche portée, jour par les fenêtres et les portes), rendre pour chaque case de 1,5 m le niveau de lumière (vive, faible, obscurité, ADR 0078) et, depuis un point, les cases en ligne de vue (lancer d'ombres sur les meubles qui bloquent la vue et les murs).
- Le même calcul sert à l'affichage (V3.2-140) et à la perception d'un indice (V3.2-126) : une seule source de vérité.
- Tests d'abord.

**Critères d'acceptation**
- [x] Un mur ou un meuble qui bloque la vue cache ce qui est derrière ; une porte ouverte et une fenêtre laissent passer la vue et la lumière.
- [x] Une torche éclaire en lumière vive puis faible selon les portées des règles ; une pièce sans source est dans l'obscurité la nuit.
- [x] Un plan de 40 m de côté se calcule en moins de 5 ms.

**Fait (5 décembre).** `src/core/rules/planSight.ts` : `planCells`, `cellOf`, `cellCenter`, `planSight(plan, from, {range?}) → Set<number>` (les cases vues), `planLight(plan, {ambient, carried?, daylight?, outside?}) → {cols, rows, light: number[]}` (un niveau `LIGHT_LEVEL` par case, à plat, ligne par ligne). La ligne de vue est un segment échantillonné tous les 25 cm plutôt qu'un lancer d'ombres : plus simple à vérifier, et moins d'une milliseconde sur un plan de 40 m. Le jour entre par les sorties qui donnent dehors (vive 3 m puis faible 3 m). Les plans n'ont pas encore de fenêtres : le jour par une fenêtre attendra qu'un gabarit en pose.

**Dépend de.** V3.2-122.

### ☑ V3.2-140 — Dessiner un plan d'espace, avec repli sur un caractère · `M` · sans modèle IA · Modèle conseillé : Sonnet

- Un composant client en canvas 2D dessine le plan visible : sol, murs, portes, fenêtres, meubles et présents. Chaque genre connu a sa petite fonction de dessin ; **un genre sans dessin s'affiche par son caractère et ses deux couleurs**, donnés par le catalogue (ADR 0133 §3).
- La lumière et la vision de V3.2-139 se dessinent adoucies (une image basse résolution agrandie) ; dehors, la météo (ADR 0116) et l'heure se posent en calque.
- Le serveur n'envoie que les cases vues ; une case vue autrefois arrive comme souvenir, sans ses occupants (règle 5).
- Se déplacer au clic ou au clavier propose un déplacement au moteur ; le client n'en décide pas.
- Réutiliser ce qui peut l'être de `PlanCombat` ; le même composant sert ensuite au combat sur le plan (V3.2-127) et au plan de ville (V3.2-132).

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [x] Un meuble d'un genre sans dessin s'affiche par son caractère, jamais en blanc ni en erreur.
- [x] Un présent hors de vue n'est jamais envoyé au client.
- [x] Un plan de 60 × 30 cases s'anime sans à-coups sur un téléphone ; l'animation s'arrête avec « réduire les animations ». *(mesuré en navigateur sans tête ; sur un vrai téléphone : à vérifier par l'auteur)*

**Fait (6 décembre).** Noyau `planViewOf` (`src/core/rules/planView.ts`) : les cases vues (ligne de vue et lumière, ou vision dans le noir), les meubles qui les touchent, les présents dessus ; les sorties sans leur destination. `goTo` (`scenePositions.ts`) change un point proposé en place libre. Service `vueDuPlan.ts` et route `GET/POST /api/campaigns/:id/plan` (solo seulement, hors combat). Dessin `lib/plan/dessinPlan.ts`, composant `components/plan/PlanDeLaPiece.tsx`, onglet « Plan » du Monde. **Écart assumé** : le souvenir des cases vues vit dans l'onglet, le temps de la partie ouverte (il ne contient que ce que le serveur a déjà envoyé) ; le garder d'une session à l'autre demanderait de l'écrire dans la scène, à faire si l'auteur le veut. Un déplacement dans la pièce ne fait pas passer de temps.

**Dépend de.** V3.2-125, 139.

### ☑ V3.2-141 — Garder la géométrie de la carte à l'import · `M` · sans modèle IA · Modèle conseillé : Opus

- À la création d'un monde depuis une carte Azgaar (G-7b), extraire une géométrie compacte : cellules (sommets, hauteur, biome, État, lac), rivières, routes et sentiers, côtes (lissées au dessin). Mesuré sur Anteau : 441 ko.
- Un bloc `map_geometry` réservé au MJ sur la fiche de la frise, à côté du `generated_world` (ADR 0133 amendé : un fichier réservé au MJ ne serait pas protégé par la barrière actuelle du stockage). Chaque monde copié (ADR 0126) garde son exemplaire.
- Une carte qu'on ne peut pas dessiner (champs absents) s'importe quand même, sans géométrie.
- Un monde importé avant ce ticket n'a pas de géométrie : la carte (V3.2-142) dira qu'il faut réimporter, sans erreur.
- `docs/QUOTAS.md` dit ce qu'une carte consomme en stockage.

**Critères d'acceptation**
- [x] Réimporter la même carte donne une géométrie identique (`geometry.test.ts`, vérifié aussi sur Anteau).
- [x] ~~Copier un monde ne duplique pas le fichier.~~ Remplacé (ADR 0133 amendé) : la copie emporte le bloc, ≈ 0,45 Mo de plus par partie, dit dans `docs/QUOTAS.md`.

**Dépend de.** G-7b (fait).

### ☑ V3.2-142 — La carte du monde dessinée, limitée à ce que sait le personnage · `M` · sans modèle IA · Modèle conseillé : Opus

- Dessin en canvas 2D dans le style d'Azgaar, comme la démo : biomes, côtes lissées, relief et forêts en icônes, rivières, routes, frontières, villes et noms. La carte se dessine une fois par niveau de zoom puis se garde en cache ; zoom et déplacement à la souris et au pincement.
- Le serveur filtre avant l'envoi : le MJ reçoit tout ; un joueur ne reçoit que les cellules autour des lieux découverts et des chemins parcourus, et les villes qu'il connaît (règle 5, découvertes).
- Remplace G-7c (`specs/generation-du-monde.md`).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Une ville non découverte n'est jamais envoyée à un joueur (`mapView.test.ts`, `worldMap.test.ts`).
- [x] La carte d'Anteau entière s'affiche en moins d'une seconde sur un téléphone récent : ≈ 55 ms dans Chromium sans accélération, en vue téléphone. À revérifier sur un vrai téléphone (section « À vérifier par l'auteur »).

*Fait (5 décembre)* : le pays connu est celui à 80 km d'une ville découverte (les cellules d'Anteau font une soixantaine de kilomètres) ; les chemins parcourus s'y ajouteront quand le voyage les retiendra. Une personne qui ne peut pas lire les blocs réservés au MJ (joueuse d'une table) n'a pas de carte pour l'instant : en solo, la personne qui joue est la MJ de son monde.

**Dépend de.** V3.2-141.

### ☑ V3.2-143 — Les calques de la carte : le groupe, le brouillard de guerre, la météo, le jour et la nuit · `S` · sans modèle IA · Modèle conseillé : Sonnet

- Le groupe à sa position ; le brouillard de guerre adouci (inconnu noir, déjà vu voilé, en vue net) ; les nuages et la pluie ou la neige de la météo du moment (ADR 0116) ; la nuit, les villes éclairées.
- Tout se calcule dans le navigateur à partir de ce que V3.2-142 a envoyé : aucune requête de plus.

**Critères d'acceptation**
- [x] Ce qui est sous le brouillard reste illisible : rien de l'inconnu n'est envoyé (V3.2-142), il reste noir, et son bord s'estompe.
- [x] Changer l'heure ou la météo ne relance aucune requête : les calques viennent de la scène déjà chargée avec la page (`lib/carte/calques.ts`), un changement ne fait que redessiner.

*Fait (6 décembre)* : le groupe se pose sur la ville dont la page est le lieu de la scène, sinon sur celle qui porte le nom du lieu englobant (une auberge dans sa ville). En vue : 70 km autour du groupe ; la météo porte à 250 km, sur le pays connu seulement. Nuit de 21 h à 5 h, une heure et demie de crépuscule de chaque côté.

**Dépend de.** V3.2-142.
