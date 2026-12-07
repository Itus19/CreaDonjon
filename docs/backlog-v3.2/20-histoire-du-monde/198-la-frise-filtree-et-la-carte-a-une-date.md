# ☑ V3.2-198 — La frise filtrée par genre, et la carte à une date · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Avec une histoire riche, la frise du MJ devient longue ; et rien ne montre comment les frontières ont bougé.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Filtre de la frise par genre (guerres, catastrophes, migrations, économie, politique, climat).
- Un curseur « la carte à une date » pour le MJ : frontières d'une année passée d'après les maîtres successifs, ruines et royaumes disparus.
- **Esquisses d'abord**, choix de l'auteur avant de coder.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §7.4. **Esquisses d'abord**, pour le filtre comme pour le curseur.

- **Le filtre** lit la famille de chaque entrée (les sept familles de §12.10), portée par l'entrée elle-même depuis V3.2-193 ; il ne devine rien d'après le titre. Filtrage côté client sur des entrées déjà autorisées : il ne sert jamais à cacher (règle 6).
- **La carte à une date** repose sur deux fonctions pures du noyau, sur le résumé compact : `maitreEn(ville, année)` et `etatDuMondeEn(année)` (villes vivantes, ruines, États vivants et leurs capitales). Aucune simulation n'est relancée pour dessiner.
- **Le dessin** : la carte ne connaît que les frontières du présent. Pour une année passée, on colorie les **villes** (et leur cellule) par leur maître de l'époque, sans redessiner de frontières exactes : dire dans l'esquisse que c'est une approximation voulue. Les ruines vivantes à cette date s'affichent comme des villes ; les villes pas encore fondées disparaissent.
- **Réservé au MJ** : le curseur et ses données ne sont envoyés qu'au MJ (règle 5) ; la personne qui joue ne reçoit pas le résumé.
- **Coût** : aucune requête de plus, le résumé est déjà chargé avec le monde ; le dire dans `docs/QUOTAS.md`.

*Tests.* `maitreEn` avant la fondation (personne), entre deux prises, après la dernière ; `etatDuMondeEn(présent)` égale la carte.

**Sous-tâches Haiku** : Planches du catalogue.

**Critères d'acceptation**
- [x] Le filtre ne garde que le genre choisi : tests de `filtrerEntrees` et `basculerFamille` (`lib/ui/frise.test.ts`) ; le projet n'a pas d'outil de test de composant, la vérification à l'écran est à la fin de `docs/BACKLOG_V4.md`.
- [ ] La carte à une date montre les frontières de cette année (à l'écran) : tests du noyau faits (`carteADate.test.ts`, `mapViewALaDate.test.ts`) ; la vérification à l'écran est à la fin de `docs/BACKLOG_V4.md`.

**Dépend de.** V3.2-193.

**Ce qui a été fait** (7 décembre). Esquisses : https://claude.ai/artifact/MSocRGnXoKrMsAYiDuAUM9 ; l'auteur a choisi C (la légende qui filtre) et A (le curseur sous la carte).
- Noyau : `src/core/worldgen/history/carteADate.ts` (`etatDeVilleEn`, `maitreEn`, `etatDuMondeEn` sur le résumé compact) et `mapViewALaDate.ts` (la vue de la carte d'une année : villes pas encore fondées retirées, ruines en croix, chaque cellule d'un État du présent prend le maître, cette année-là, de sa ville vivante la plus proche ; approximation voulue, dite à l'écran). `MapView` gagne `ruines` et `teintes`.
- Dessin : `lib/carte/dessinCarte.ts` teinte les États vivants (`couleurDEtat`, teinte tirée de l'identifiant, 32 %) et marque les ruines.
- Écran MJ : `CarteDuMondeMj.tsx`, curseur des années, « Lire », « Présent », légende des États vivants et des royaumes tombés. Le composant ne vit que sur le bloc MJ de la géométrie : la personne qui joue ne reçoit ni curseur ni résumé.
- Frise : `FAMILLES_DE_FRISE` et `familleDuGenre` dans `lib/ui/axeBande.ts` (huit familles : les sept de §12.10 plus « personnes » pour naissances et morts), `famillesCachees` dans les filtres, légende qui filtre dans `WorldTimelineView.tsx`.
- Mesure sur Anteau (4 741 cellules, résumé 151 ko) : ≈ 1 ms pour l'état du monde, ≈ 3 à 5 ms pour la vue, aucune requête de plus (`docs/QUOTAS.md`).
- Écart : la famille vient du genre de l'entrée (table `familleDuGenre`), pas d'un champ séparé ; elle ne devine rien d'après le titre.
