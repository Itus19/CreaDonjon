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

**Sous-tâches Haiku** : libellés des crans.

**Critères d'acceptation**
- [ ] Sur un monde écrit à la main, la route entre les deux plus grandes villes est d'un cran plus fréquenté qu'un chemin entre deux hameaux (test).
- [ ] Une guerre qui ferme un lien fait tomber son trafic, et les marchands disparaissent de la route (test).
- [ ] Sur une route riche et mal gardée, les brigands sont plus fréquents que sur une route pauvre ou bien gardée (test).
- [ ] Sur vingt graines, des sentiers deviennent des routes et des routes s'effacent, chacun avec sa cause (test).
- [ ] Même monde, même date : même trafic (test).

**Dépend de.** V3.2-196 (l'instantané). Avec V4-84 (les apports des routes) et V4-46 (la vitesse des nouvelles), qui lisent le même trafic.

**Ce qui a été fait** (à remplir à la clôture).
