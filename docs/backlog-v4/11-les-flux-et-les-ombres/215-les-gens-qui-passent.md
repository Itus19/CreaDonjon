# ☑ V4-215 — Les gens qui passent : foires, pèlerinages, saisonniers et réfugiés sur les routes · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Une ville marchande a sa foire à la même date chaque année, et sa route est plus fréquentée cette semaine-là (test).
- [x] Les pèlerins d'une religion vont vers son centre, pas au hasard (test).
- [x] Les réfugiés d'une famine en cours viennent de la ville touchée (test).

**Dépend de.** V4-214.

**Ce qui a été fait** (28 décembre 2026, Opus). Aucune migration.

- **Dans l'histoire.** `sim/foires.ts` : une ville riche et bien reliée depuis vingt ans prend sa foire, et la perd après vingt ans sans ; `fair_founded` et `fair_lost` au journal et à la frise, avec leur cause. `sim/pelerinages.ts` : le centre de chaque religion et les chemins qui y mènent (trois liens au plus) ; le pèlerinage répand la foi dans les villes de son chemin.
- **Le calendrier.** `sim/passages.ts` : `passagesDe`, `passagesDeLaSemaine`, `passagesDuLien`, `traficAvecPassages`. Rien n'est gardé, sauf les foires. `worldgen/passages.ts` dit quel jour de jeu tombe une semaine de l'année, avec le calendrier du monde et la latitude du lieu : une foire a lieu une fois par an, quelle que soit la longueur de l'année.
- **En ville.** `history_present.passages` dit qui vient dans la ville. Pendant la foire, le pèlerinage ou un afflux de réfugiés : plus de monde à l'auberge, à la taverne, au marché ou au temple, avec deux archétypes nouveaux (saltimbanque, réfugié·e) ; la foire et les réfugiés ne sont plus tirés au hasard ; plus de vols à la tire, de chanteurs ou d'offrandes ; ce qui est rare devient plus facile à trouver, et la nourriture monte de 10 % quand des réfugiés arrivent (`economie/passages.ts`).
- **Sur la route.** `voyage/passages.ts` : le trafic monte d'un cran au plus la semaine du passage, on croise plus souvent ceux qui passent, et deux rencontres n'existent qu'à leur saison (le troupeau, les saisonniers). Le groupe croisé dit d'où il vient et pourquoi ; deux ou trois de ses membres entrent dans la scène, avec le peuple et la foi de leur ville. Recroisé la même année, c'est le même groupe. Si l'un d'eux s'ancre, sa fiche suit son métier.

**Écarts avec les lignes directrices**, tous réglés sur Anteau.
- « Riche » se mesure par rapport au monde : 1,2 fois la richesse moyenne des villes vivantes. Le seuil fixe de 1,2 donnait une foire à 39 % des villes ; on en a 6,9 %.
- Les foires se regardent tous les cinq ans, une ville sur cinq chaque année, et les pèlerins tous les vingt-cinq ans : le même résultat pour moins de temps.
- Une ville au front (occupée, ou un lien fermé) n'a pas de foire, et ce sont ses réfugiés que l'on croise.
- « Pauvre », pour les saisonniers : misère au-dessus de 0,3, ou richesse sous 0,7 fois la moyenne.
- Les lieux marqués (V4-42) n'ont pas encore de pèlerins : ce ticket n'est pas codé. Il ajoutera ses centres à ceux de `centresDesReligions`.

**Mesures** (Anteau, 959 liens, 2 000 ans). 43 villes à foire ; au présent 41 foires, 20 pèlerinages, 65 départs de réfugiés, 28 de saisonniers, 6 transhumances ; les autres cibles du §12.8 ne bougent pas. La couche des routes prend environ 63 ms contre 44 avant, pour 40 visés : à reprendre en V4-233. Le calendrier du présent, 5 ms.
