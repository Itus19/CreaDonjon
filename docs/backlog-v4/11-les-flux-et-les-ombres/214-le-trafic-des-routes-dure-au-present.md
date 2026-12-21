# ☐ V4-214 — Le trafic des routes vient de l'histoire et se sent sur la route · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [ ] Sur un monde écrit à la main, la route entre les deux plus grandes villes est d'un cran plus fréquenté qu'un chemin entre deux hameaux (test).
- [ ] Une guerre qui ferme un lien fait tomber son trafic, et les marchands disparaissent de la route (test).
- [ ] Sur une route riche et mal gardée, les brigands sont plus fréquents que sur une route pauvre ou bien gardée (test).
- [ ] Sur vingt graines, des sentiers deviennent des routes et des routes s'effacent, chacun avec sa cause (test).
- [ ] Même monde, même date : même trafic (test).

**Dépend de.** V3.2-196 (l'instantané). Avec V4-84 (les apports des routes) et V4-46 (la vitesse des nouvelles), qui lisent le même trafic.

**Ce qui a été fait** (à remplir à la clôture).
