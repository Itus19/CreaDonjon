# ☐ V4-215 — Les gens qui passent : foires, pèlerinages, saisonniers et réfugiés sur les routes · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les migrations de l'histoire déplacent des gens d'une année à l'autre, mais au présent personne ne voyage pour une raison : il n'y a ni foire qui attire les marchands une semaine par an, ni pèlerinage vers un sanctuaire, ni bras qui descendent des montagnes pour la moisson. Une fois le ticket fait, le monde a ses saisons de passage, et une route ou une ville se remplit quand c'est le moment.

**À faire.**
- **Un calendrier des passages** par région, à graine fixe et tiré de l'histoire : foires des villes marchandes (richesse, trafic de V4-214), pèlerinages vers les centres des religions (V3.2-199) et les lieux marqués (V4-42), transhumance des pays d'élevage, saisonniers des moissons et des vendanges (récoltes, V3.2-187), réfugiés d'une crise en cours (migrations, V3.2-189).
- **Ce que ça change** : le trafic de V4-214 monte sur les liens concernés ; les présents d'une ville en foire ou d'un sanctuaire en fête changent (marchands étrangers, pèlerins, saltimbanques, tire-laine) ; les prix bougent (V4-85) ; les événements de la ville en tiennent compte.
- **De près** : un groupe qui passe se matérialise à graine fixe (qui, d'où, pourquoi), comme les occupants d'un lieu ; ses membres ont leur peuple et leur religion d'origine.
- **Dans l'histoire** : une foire qui dure enrichit sa ville et attire les colons ; un pèlerinage répand sa religion le long de sa route.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.3.

*État ajouté* (dans la clé `routes` de V4-214) : `foireDepuis[i]` (année, ou vide) et `foireSerie[i]` (les années de suite où la condition tient, ou ne tient plus). Rien d'autre : le calendrier se recalcule.

*Le calendrier.* `passagesDe(monde, instantané, année)` rend une liste triée de passages `{ genre, ville, semaines, liens, facteur }`, selon la table du §13.3. Les semaines fixes viennent d'un tirage sans objet (§12.4) sur la graine du monde et l'indice de la ville ou de la religion, **sans l'année** : la foire revient à la même date. `passagesDeLaSemaine(calendrier, semaine)` filtre ; `traficDuLien` (V4-214) le lit et ne monte que d'un cran au plus.

*Les chemins de pèlerinage.* Calculés une fois par centre de religion, à la naissance du pèlerinage ou quand le centre change, par un parcours en largeur à trois liens au plus ; jamais un plus court chemin par an.

*Dans l'histoire.* Une foire : condition tenue vingt ans (richesse au-dessus de 1,2 et deux liens fréquentés), perdue vingt ans ; revenu de la ville +2 %, attrait +10 %. Événements `fair_founded` et `fair_lost`, famille `economie`, avec leur cause. Le pèlerinage ajoute son poids à la couche des religions par un nombre que cette couche lit dans l'état ; il ne l'appelle pas (§12.1).

*Au présent.* Pendant un passage, les occupants tirés d'un lieu gagnent les archétypes du passage (marchands étrangers, pèlerins, saltimbanques, tire-laine) par un facteur sur les poids existants, et les événements `week` « foire » et « réfugiés » de la ville lisent le calendrier au lieu d'un tirage libre. Un groupe croisé : graine `deriveSeed(graine du monde, "passage", genre, ville, année)` ; ses membres ont le peuple (parts de la ville d'origine) et la religion de cette ville.

*Pièges.* Les réfugiés existent déjà dans le présent de l'histoire (`PresentDeVille.refugies`) : les lire, ne pas les tirer une seconde fois. Une ville en guerre n'a pas de foire cette année-là (lien fermé : pas de passage).

*Tests en plus.* Aucun passage sur un lien fermé. Le calendrier de deux années de suite a les mêmes semaines de foire.

*Banc.* Part des villes à foire (§13.9) ; aucun pèlerinage vers une religion éteinte.

*Budget.* Dans les 40 ms de la couche `routes`.

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [ ] Une ville marchande a sa foire à la même date chaque année, et sa route est plus fréquentée cette semaine-là (test).
- [ ] Les pèlerins d'une religion vont vers son centre, pas au hasard (test).
- [ ] Les réfugiés d'une famine en cours viennent de la ville touchée (test).

**Dépend de.** V4-214.

**Ce qui a été fait** (à remplir à la clôture).
