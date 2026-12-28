# ☑ V4-214 — Le trafic des routes vient de l'histoire et se sent sur la route · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire calcule chaque année le volume de commerce de chaque lien (`sim/economie.ts`, `volumeDuLien`), puis l'oublie : au présent, une grande route entre deux capitales et un chemin entre deux hameaux se ressemblent, à leur genre près. Une fois le ticket fait, une route fréquentée se voit et se vit : plus de marchands, de patrouilles et d'auberges, moins de bêtes, et des brigands attirés par ce qui passe.

**À faire.**
- **Le trafic au présent** : `traficDuLien(instantané, lien)` dans le noyau, recalculé depuis l'instantané de l'histoire (V3.2-196) avec la même formule que `volumeDuLien`, plus le passage des gens (migrations, pèlerins de V4-215). Rien n'est stocké (règle 16). Cinq crans lisibles : désert, peu fréquenté, ordinaire, fréquenté, grand axe.
- **Ce que le trafic change sur la route** (`voyage/imprevus.ts`) : un facteur par cran sur les rencontres (marchands, pèlerins, patrouilles, voile en vue) et à l'inverse sur les bêtes et l'égarement ; les brigands suivent le trafic **et** la faiblesse de l'emprise (une route riche et mal gardée les attire). Le réglage « Paisible / Périlleux » de la partie multiplie toujours le tout.
- **Les relais** : sur une route fréquentée, des auberges, relais et postes de péage naissent à la découverte, à graine fixe, à distance d'une journée de marche ; un chemin désert n'en a pas.
- **La durée** : dans l'histoire, un lien très fréquenté pendant des générations devient une route (un sentier s'élargit), un lien abandonné redevient un sentier puis s'efface (événement au journal, avec sa cause). C'est un fait gardé dans l'état de la simulation, pas une valeur dérivée.
- **Ce que le personnage sait** : la page d'une route dit son cran tel qu'on le lui a décrit ou qu'il l'a vu.
- Mesurer sur Anteau : le calcul du trafic au présent reste négligeable devant un tour ; la couche « routes » de l'histoire tient le budget §12.9.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.2.

*Le fichier des mesures d'abord.* `sim/mesures.ts` : `misere(state, i)`, `garde(state, i)`, `gardeDuLien`, `trafic(...)` et `cranDuTrafic(trafic)`. Ce ticket l'écrit ; V4-215 à V4-221 le lisent. Tests d'abord.

*État ajouté* (clé facultative `routes` de l'état, absente d'un instantané écrit avant) : par lien de terre, `usage` (nombre) et `genre` (0 effacé, 1 sentier, 2 route), dans des tableaux parallèles à `voisins` ; rien pour les liens de mer. Au départ : tous les liens sont des sentiers, usage 0.

*Formules.* Trafic `V + passages` ; crans à 50, 300, 1 500 et 6 000 ; `usage ← usage + (trafic − usage) / 50` ; route au-dessus de 1 500, sentier sous 150, effacé sous 20 quand un bout est une ruine ; seuil divisé par deux pour un lien que la carte donne pour une route, forcé dans les cinquante dernières années (cause `reglement`). Facteurs des imprévus par cran : §13.2. Les brigands : `cran × (1 − garde du lien)`, à la place de la sensibilité au crime quand l'instantané existe ; sans histoire, le calcul d'aujourd'hui reste le repli.

*La boucle « une route porte mieux » (`V × 1,15`)* ne s'allume qu'après V4-223 : livrer d'abord la couche sans elle, puis l'allumer et vérifier que les cibles du §12.8 tiennent encore.

*Au présent.* `traficDuLien(instantané, monde, lien, date)` recalcule pour un seul lien : il ne refait pas le commerce du monde. Les relais : un par 30 km sur un lien fréquenté ou grand axe, un sur deux sur un lien ordinaire ; graine `deriveSeed(graine du monde, "relais", lien, rang)`. La page d'une route garde le cran **tel qu'il a été dit ou vu** à la découverte (un segment écrit par le moteur) : elle ne se met pas à jour toute seule, le personnage peut se tromper sur une route qu'il n'a pas reprise depuis dix ans.

*Événements.* `road_built` et `road_lost`, famille `economie`, écrits au changement de genre, avec la cause la plus lourde (`paix`, `commerce`, `guerre`, `ruine`, `bande`) et `because`. Deux genres de plus dans l'énumération de la frise : du Zod, pas de SQL.

*Pièges.* Ne pas comparer le trafic à une médiane recalculée chaque année (tout serait toujours « ordinaire ») : les seuils sont fixes. Ne pas garder le trafic. Ne pas laisser un lien changer de genre deux fois en vingt ans (l'écart entre les seuils y veille : le tester). Ne rien allouer par an (§12.2) : les tableaux par lien sont créés une fois.

*Tests en plus.* Les trois repères chiffrés du §13.2 tombent dans leur cran. Un lien que la carte donne pour une route en est une au présent, sur vingt graines. Un instantané sans `routes` se relit et part vide.

*Banc (V4-223).* Répartition des liens par cran, part des liens qui changent de genre par siècle (§13.9), aucun changement de genre sans cause.

*Budget.* La couche `routes` sous 40 ms sur Anteau à 2 000 ans ; `traficDuLien` sous 1 ms.

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés des crans.

**Critères d'acceptation**
- [x] Sur un monde écrit à la main, la route entre les deux plus grandes villes est d'un cran plus fréquenté qu'un chemin entre deux hameaux (test).
- [x] Une guerre qui ferme un lien fait tomber son trafic, et les marchands disparaissent de la route (test).
- [x] Sur une route riche et mal gardée, les brigands sont plus fréquents que sur une route pauvre ou bien gardée (test).
- [x] Sur vingt graines, des sentiers deviennent des routes et des routes s'effacent, chacun avec sa cause (test).
- [x] Même monde, même date : même trafic (test).

**Dépend de.** V3.2-196 (l'instantané). Avec V4-84 (les apports des routes) et V4-46 (la vitesse des nouvelles), qui lisent le même trafic.

**Ce qui a été fait** (28 décembre 2026).

- **Les mesures communes** : `src/core/worldgen/history/sim/mesures.ts` (`misere`, `garde`, `gardeDuLien`, `trafic`, `traficDuLien`) et `sim/crans.ts` (les cinq crans, sans import, que la scène peut lire). V4-215 et V4-216 les appellent.
- **La couche `routes`** (`sim/routes.ts`), après l'économie : l'usage de chaque lien de terre, son genre et l'année de son dernier changement, dans une clé facultative de l'état. `MondeSim` range maintenant les liens de terre une fois chacun (`liens`, `debutLiens`, `duDemi`). Deux genres d'événement, `road_built` et `road_lost`, avec leur cause ; la ruine d'un bout et la guerre entre deux États sont reliées à leur événement.
- **La boucle « une route porte mieux »** (`BONUS_D_UNE_ROUTE`, 1,15) est allumée. Au banc, avec et sans elle, aucune cible du §12.8 ne change de côté.
- **Sur la route** (`voyage/imprevus.ts`) : le passage remplace le facteur par genre de lien pour les marchands, les pèlerins, les patrouilles, la voile en vue et les bêtes ; les brigands et les pirates suivent le passage et l'absence de garde. Le trafic est relu au départ et figé pour le trajet, comme le régime ; sans histoire gardée, le calcul d'avant reste.
- **Les relais** (`voyage/relais.ts`) : un par 30 km. Après six heures de marche, un relais croisé fait étape ; au soir, un relais à moins d'une demi-heure remplace le campement. Sa page naît à la première halte, une auberge de hameau : l'aubergiste, les gens de passage et la nuit y sont ceux d'un lieu. La carte la retient, un relais n'en reçoit jamais deux.
- **La page d'une route** dit son passage tel que le personnage l'a vu la première fois, et ne se corrige pas toute seule. Le départ et chaque nouveau tronçon le disent aussi dans les faits du tour.
- **Après le présent**, un chemin qui change de genre change aussi sur la carte (`cheminsApresLAbsence`), donc la vitesse et les pages du voyage suivent.

**Écarts aux lignes directrices, choisis d'après Anteau**
- *Les seuils des crans* : 50, 800, 2 200 et 4 500 au lieu de 50, 300, 1 500 et 6 000. Les trois repères du §13.2 tombent dans le même cran. Avec ceux de départ, 33 % des liens étaient fréquentés et 0,5 % de grands axes.
- *Après le présent*, un sentier de la carte ne devient une route qu'au-dessus de 4 500 (son usage est tenu à 4 050 avant). Avec 1 500, un lien sur trois serait devenu une route dès la première année de jeu.
- *Vingt ans entre deux changements* : l'écart des seuils n'y suffit pas quand une ville très peuplée renaît ; l'année du dernier changement est gardée.
- *Les changements par siècle* se comptent sur les seules routes de la carte : elle interdit aux autres liens d'en devenir une avant le présent.

**Mesures** (Anteau, 959 liens de terre, 2 000 ans) : déserts 24 %, peu fréquentés 19 % (cible 25 à 40), ordinaires 38 %, fréquentés 15 %, grands axes 3 % ; 6,1 changements par siècle pour cent routes. La couche prend 42 à 49 ms ici, un peu au-dessus des 40 visés (l'économie en prend 72 sur la même machine) ; à remesurer avec V4-233. `traficDuLien` : 0,025 ms par lien.

**Ce qui attend d'autres tickets** : les passages saisonniers (V4-215), la bande qui tient un passage (V4-216), le poste de péage (V4-87). Aucune migration.
