# ☑ V4-338 — L'envers dans l'histoire : rafles, fugitifs, sortie au jour, cascade (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que l'envers fait au fil de l'histoire (`specs/societes.md` §6.6, §6.8), sans couche nouvelle.

**Lignes directrices** (Fable, 30 décembre). Un fait par commit :
1. Dans `violences` : la rafle, le procès, la purge reçoivent l'interdit visé et leur déclencheur ; les règlements de comptes de l'ombre, d'après `reste × pression`.
2. Dans `bandes` : le genre `fugitifs`, **à la fin** de la liste, sa cause de naissance, dans le plafond des bandes ; il prend un site par la porte existante.
3. Serrer et desserrer : un degré par pas en serrant ; tout sort en un pas en desserrant, événement `coming_to_light`.
4. La cascade, avec V4-277 : sous une emprise haute, le degré montré de l'échelle est plafonné ; il saute à son vrai niveau quand l'emprise tombe.
5. Le poids sur la corruption, borné.

À ne pas faire : créer une ville ; effacer la part d'une foi ou d'un peuple interdits ; ajouter un degré à l'échelle.

**Critères d'acceptation**
- [x] À graine fixe, un culte proscrit soixante ans revient au jour quand la loi tombe, cause au journal.
- [x] Une ville à servitude dure avec un marais à portée fait naître un village de fugitifs.
- [x] Le pas annuel ne monte pas de plus de 2 % ; réglage `simple` inchangé à l'octet.

**Dépend de.** V4-336, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026). Aucune migration, aucun chargement de plus : l'état tient dans l'instantané (0,4 à 1,1 Ko par monde), le reste au résumé.
- **Ce qu'on suit** (`sim/envers.ts`) : dans un monde « vivant », deux villes par État, sa capitale et celle qui cache le plus de gens. Leurs interdits sont relus tous les quinze ans, un État sur quinze chaque année, et sans attendre quand un fait de l'année fait tomber une loi. Suivre toutes les villes ajoutait de 27 à 83 % au pas annuel et plus de mille événements par histoire.
- **Serrer, desserrer** : un degré de l'ombre par lecture en serrant ; en desserrant, tout sort en un pas, avec l'événement `coming_to_light` et sa cause (la conversion du trône, l'édit, le nouveau maître). La part d'une foi ou d'un peuple interdits n'est jamais touchée.
- **Les rafles** (`crackdown`) disent l'interdit et ce qui les a déclenchées : une dénonciation, un édit, un nouveau maître. **Les règlements de comptes** (`shadow_feud`) suivent `reste × pression`. La purge et le massacre d'un peuple portent l'interdit visé quand la ville le suit.
- **Les fugitifs** : un genre de bande, à la fin de la liste, né d'une servitude dure ou d'un peuple pourchassé, là où un chemin voisin est mal tenu. Ils quittent la ville pour de bon, ne font pas de captifs, et l'État qu'ils fondent en prenant un bourg interdit toute servitude. Sur la page, leur refuge est un village de fugitifs.
- **La cascade** (`sim/silence.ts`) : là où personne n'a de voix sous une emprise qui surveille, ou là où l'on cache déjà une résistance, la contestation monte sans se montrer ni recevoir de réponse ; la page n'en laisse voir qu'un murmure. Le jour où l'emprise tombe, elle paraît à son vrai degré.
- **La corruption** : ce que les trafics versent à la garde s'y ajoute sur la page, dans le plafond de dix.
- **Coût mesuré** (800 ans, un réglage par processus) : `stepEnvers` prend 14,9 ms sur environ 760, soit 1,9 à 2 %. Les bandes ajoutent de 1 à 11 ms selon la graine, une mesure que le bruit de la machine domine. La limite des 2 % est donc tenue de justesse pour la règle elle-même.
- **Fréquence mesurée** : de 15 à 45 faits de l'ombre et de 0 à 3 villages de fugitifs par histoire de 800 ans.
- **Limites assumées** : les usages et l'intime interdits ne font pas d'événement (les couches qui les portent les racontent déjà) ; la fuite non plus, seule la bande qui en naît en a un ; les villes non suivies n'ont que l'envers lu sur leur page. Le marais n'a pas de règle à lui : c'est un chemin mal tenu, et la page de la ville nomme le refuge d'après le terrain.
- Vérifié : 13 essais dans `sim/envers.test.ts`, types et style propres, toute la suite unitaire (14 696 tests). L'intégration contre la vraie base n'a pas été relancée, et rien n'a encore été joué en vraie partie.
