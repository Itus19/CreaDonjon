# ☑ V4-217 — Les drogues et les commerces du vice : substances, culture, commerce et poids sur une société · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aucune drogue n'existe dans le jeu : le pavot est dans la liste des plantes (`docs/nature/flore.md`) avec la mention qu'il « rend esclave », mais rien ne le cultive, ne le vend ni ne le consomme. Une fois le ticket fait, des substances poussent quelque part, se vendent ailleurs, librement ou en cachette, et pèsent sur les villes qui en consomment beaucoup.

**À faire.**
- **Le catalogue des substances** : la liste est `docs/economie/substances.md` (plantes déjà dans la flore, plantes et produits animaux à ajouter à la flore et à la faune, préparations faites par la fabrication de V4-89, substances magiques par teinte d'empreinte), proposée le 20 décembre, à relire par l'auteur. Elle passe en données (`data/nature/` pour les plantes et les bêtes ; les effets et la dépendance dans le ruleset personnel, jamais de texte de règle dans Git).
- **Une famille de denrées « drogues »** (`specs/economie-des-denrees.md` §3, ADR 0150) : production par biome, abondance par ville (V4-84), prix (V4-85). Les denrées nommées peuvent en être (« la résine de tel pays »).
- **Le statut légal** par État et par ville : libre, taxé, **encadré** (permis, quartier réservé, contrôle : la prostitution à Amsterdam), **tenu par l'État** (régie ou monopole : la régie de l'opium d'une colonie, les maisons publiques des villes médiévales), interdit (les politiques de V4-87, qui gagnent la forme « encadré » et s'appliquent aussi aux commerces du vice, décision de l'auteur du 20 décembre), tiré des mœurs (V4-35), de la religion et des crises passées. Un interdit pousse la famille au marché noir (V4-88) ; un monopole d'État enrichit le trésor.
- **Dans l'histoire** : une part de la population qui consomme, par ville, qui monte avec la misère, la guerre récente, le trafic d'une route de la drogue, et qui baisse avec la répression ; au-dessus d'un seuil, la productivité baisse et le crime monte (agrégats du régime) ; une crise de la drogue est une crise comme une autre, avec plusieurs réponses (V4-36 : interdire, taxer, tolérer, soigner) ; deux États peuvent se faire la guerre pour un commerce (cause au journal).
- **Les commerces du vice** (décision de l'auteur, 20 décembre : ils sont dans la simulation) : tripots, maisons closes, combats clandestins suivent les mêmes règles que la drogue (statut légal par État et par ville, marché noir sous un interdit, part qui monte avec la misère et le trafic, crime et corruption qui suivent) ; ce sont des lieux et des métiers de la ville, à graine fixe. Les maisons closes ne concernent que des adultes ; le récit suit les réglages de contenu de la partie (V4-49, V4-50).
- **Au présent** : des fumeries, des revendeurs et des consommateurs parmi les présents, selon le statut et la part de la ville ; un revendeur est un archétype de vie (`lifeArchetype.ts`, à côté de « malfrat ») ; acheter, vendre, transporter passe par le commerce ordinaire ou le marché noir.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.5 et §13.7 ; `specs/economie-des-denrees.md` §3.3 et §6.2.

*État ajouté* (clé facultative `vice`) : par ville, `consommateurs[i]` et `vice[i]` (0 à 0,4) ; par État, `statut[e]` : quatre entiers (un par commerce de l'ombre, de 0 libre à 4 interdit) ; par ville, `criseDepuis[i]` pour la crise de la drogue en cours. Les politiques de V4-87 gagnent « encadré » et « tenu par l'État » dans leur liste : si V4-87 n'est pas encore codé, ce ticket pose la liste et V4-87 la reprend.

*Formules.* Les deux cibles, le rythme (`/ 10`), le seuil de 0,12 sur le revenu, la recette au trésor, la force du marché noir, la crise au-dessus de 0,15 pendant cinq ans : §13.5. Tant que V4-84 n'existe pas, « l'abondance des drogues » vaut 1 dans une ville dont le biome porte une plante de la famille, 0,5 chez ses voisines par un lien fréquenté, 0 ailleurs.

*Le statut de départ.* Tiré une fois par État, d'après les mœurs (V4-35) quand elles existent ; sinon par la graine de l'État, avec ces poids : libre 3, taxé 3, encadré 1, tenu par l'État 1, interdit 2.

*Les réponses à la crise* (V4-36) : interdire (garde au-dessus de 0,6, ou État pieux), taxer ou prendre la régie (trésor sous 1), encadrer (ville marchande, richesse au-dessus de 1,2), soigner (la cible baisse de 0,03 pendant dix ans). Événement `vice_policy`, famille `economie`, cause : la crise.

*Le catalogue.* Les substances passent en données : les plantes et les bêtes dans `data/nature/` (V4-74), chacune avec `famille: "drugs"` ou sa famille ordinaire (§3.3) ; **les effets, les DD, les prix et la dépendance dans le ruleset personnel, jamais dans Git**. Les prix par dose du §3.3 sont une proposition à valider par l'auteur.

*Au présent.* Un archétype de vie « revendeur » à côté de « malfrat » ; des consommateurs parmi les occupants tirés, à hauteur de la part de la ville ; fumeries, tripots, maisons closes et fosses sont des types de lieu tirés à graine fixe selon le statut (ouverts s'il est libre, taxé, encadré ou tenu par l'État ; cachés, donc à découvrir, s'il est interdit). L'héritage du régime lit les deux parts (V4-220).

*Bornes.* Maisons closes : des adultes seulement. Le récit suit les réglages de contenu de la partie (V4-49, V4-50). Filtres d'amour et de désir : `docs/economie/substances.md` §4.1.

*Pièges.* Une seule part de consommateurs par ville, pas une par substance. Ne pas faire de la drogue une cause de ruine à elle seule : le revenu ne perd jamais plus de 14 % par cet effet (part bornée à 0,4).

*Banc.* Les deux lignes « consommateurs » et « crises » du §13.9 ; chaque ville au-dessus de 15 % a une cause lisible (misère, guerre récente, abondance) ; aucun changement de statut sans cause.

*Budget.* Sous 30 ms.

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés, report des substances dans le catalogue.

**Critères d'acceptation**
- [x] Le pavot pousse dans ses biomes et se vend loin de là, plus cher (test sur un monde écrit à la main).
- [x] Sous un interdit, une substance ne s'achète qu'au marché noir (test, avec V4-88).
- [x] Un État peut encadrer ou tenir lui-même un commerce du vice ; sa recette entre au trésor et le marché noir de ce commerce y est plus faible (test).
- [x] Sur vingt graines, les villes où la part de consommateurs est la plus haute ont une cause lisible (misère, guerre, route de la drogue) (test).

**Dépend de.** V4-74 (le catalogue de la nature), V4-84, V4-85, V4-87, V4-88. Avec V4-218 (ce que la drogue fait au corps).

**Ce qui a été fait.**

*Première partie (28 décembre 2026)* : l'histoire, le catalogue et le commerce.
- La couche `vice` de l'histoire (`sim/vice.ts`, `sim/mesures.ts`) : les deux parts par ville, le statut légal par État, la recette au trésor, la crise de la drogue et ses cinq réponses, la guerre pour un commerce, l'héritage du régime. Écarts aux formules et mesures : `specs/histoire-du-monde.md` §13.5, « Tel que codé ».
- Le catalogue : trente-huit substances (`data/nature/substances.json`), dix plantes et quatre bêtes de plus, la table des drogues par biome.
- Le commerce : l'opium suit le pavot, la loi change le prix des drogues, et un interdit les retire de tout marché ouvert.

*Seconde partie (28 décembre 2026)* : le présent.
- Quatre types de lieu (fumerie, tripot, maison close, fosse de combat), tirés de la graine selon la part et la loi de la ville. « Je cherche un tripot » en apprend le chemin ; un lieu interdit ne s'indique que par quelqu'un du milieu (`src/core/worldgen/lieuxDuVice.ts`, `src/server/services/lieuxDuVice.ts`).
- L'archétype « revendeur », et des consommateurs parmi les présents, à hauteur de la part de la ville, sans changer les autres tirages.
- Le comptoir sous le manteau : une fumerie ou une personne qui revend achète et vend des drogues, au prix du marché noir sous un interdit.

*Laissé à d'autres tickets* : ce que la drogue fait au corps (V4-218) ; les autres biens au marché noir, le risque, l'octroi et les peines (V4-88). Les politiques de V4-87 reprennent la liste `STATUTS_LEGAUX`. Les effets, les DD et les prix par dose sont à saisir dans le ruleset personnel.

*Vérifié* : par des tests (noyau et service avec une base simulée) ; pas joué dans un navigateur.
