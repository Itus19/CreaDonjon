# ☑ V5-16 — Concevoir les routes qui naissent et la capacité d'accueil d'une terre · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Choix de l'auteur (30 décembre) : Azgaar ne donne plus que la terre ; l'histoire décide des villes et des routes. Il faut dire comment, avec V4-265 (le présent qui sort de l'histoire), dont ce ticket est le versant spatial (`docs/audit/2026-12-30-generation-de-carte.md` §7.4, §7.5). **Ce ticket change les histoires : sa conception attend le oui de l'auteur avant tout code.**

**À faire.**
- Dans `specs/histoire-du-monde.md` : la capacité d'accueil d'une cellule (croisement de la température, de la pluie, du drainage, de la pente, de l'eau proche), qui remplace l'indice d'Azgaar et la table par biome ; une seule fertilité, lue par l'histoire, la nature, l'économie et la contrée.
- Où une ville peut naître et jusqu'où elle grossit ; ce que deviennent les villes de la carte générée (des emplacements candidats, ou rien).
- Les routes : aucune à l'an zéro ; le commerce et les passages cherchent le chemin le moins coûteux sur les cellules (pente, forêt, marais, traversée d'eau) ; la règle de V4-214 fait du chemin foulé un sentier puis une route ; le col, le gué et le pont deviennent des lieux ; un État entretient ses routes selon son trésor.
- Dire si cela étend la couche des routes ou en demande une nouvelle (gel de la largeur, V4-261), le budget, les fourchettes du banc, et le rejet d'un monde raté.
- Comparer deux ou trois options chiffrées, une recommandée, posées à l'auteur en une carte. Lignes directrices dans V5-17 et V5-18.

**Critères d'acceptation**
- [x] Spec et ADR proposés, écrits avec V4-265.
- [x] Le choix de l'auteur est noté ici : **B, tout de notre main** (1er janvier 2027).

**Dépend de.** V4-264 (un banc qui retient) ; à écrire avec V4-265.

**Ce qui a été fait** (31 décembre 2026, documents seulement)
- `specs/histoire-du-monde.md` §35 : ce qui existe, trois options chiffrées, la capacité d'accueil d'une cellule (la formule entière), le pays et le terroir d'un emplacement, ce que le monde abstrait reçoit, l'effort et les liens possibles, la naissance et l'entretien des routes, les passages devenus des lieux, les fourchettes du banc, le garde-fou du monde raté, le budget, les cartes importées.
- ADR 0227, proposée. Écrite avec le §34 et l'ADR 0214 (V4-265 et V4-266, faits) : même drapeau à la création, même garde-fou, même règle pour les cartes importées.
- **Mesuré** par un prototype jetable sur Anteau (hors dépôt : `carte-routes-et-accueil/prototype-anteau.mjs` dans les fichiers du projet). 908 emplacements, 2 295 liens possibles en 20 ms, dont 666 des 733 liens de terre d'Azgaar ; 39 liens par 32 cols, 175 passages de rivière ; une capacité médiane de 4 600 par emplacement (4 800 aujourd'hui), un total de 4,7 millions (4,4 aujourd'hui).
- **Extension de la couche `routes`**, aucune couche nouvelle. Le gel de la largeur (V4-261) est de toute façon levé : V4-262 et V4-263 sont faits.
- **Aucune esquisse** : aucun écran nouveau, la carte garde ses deux traits (sentier, route).
- Lignes directrices écrites dans V5-17 et V5-18.

**Le choix de l'auteur** (1er janvier 2027, carte de décision du fil). Trois options étaient posées (§35.2) : A, les emplacements de la carte, notre mesure, nos routes (recommandée) ; B, tout de notre main ; C, la mesure seule. **L'auteur a retenu B** : il veut une émergence entière, où rien de la société ne vient d'Azgaar. Suites, le même jour : §35.2 et §35.11 de la spec (la règle de nos emplacements, mesurée sur Anteau : 877 emplacements, neuf villes d'Azgaar sur dix à moins de 45 km d'un des nôtres), ADR 0227 acceptée, ticket **V5-68** écrit, à coder entre V5-17 et V5-18. Le oui vaut pour le code de V5-17, V5-68 et V5-18. Le « départ de rien » (ADR 0214, option B), posé sur une seconde carte : **oui**, le même jour. Suites : §36 de la spec, ADR 0233, ticket **V5-81**, après V5-68.

**Limites.**
- Les constantes sont des choix maison, réglés sur une seule carte (Anteau, une carte importée) : les dix cartes du générateur n'ont pas été mesurées, faute d'outil sans le dépôt installé. V5-17 commence par là.
- La règle de la capitale (6 % des plafonds de ses villes) n'est pas mesurée : seule la raison de l'ajouter l'est (la plus grande ville tombe de 56 000 à 16 000 sans elle).
- Le poids des liens en plus (une centaine de kilo-octets) est une estimation ; V5-18 mesure.
- V4-264 (le banc qui retient) n'est pas fait : V5-17 et V5-18 relancent le banc à la main, comme V4-266 l'a fait.
