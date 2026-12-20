# ☐ V4-217 — Les drogues et les commerces du vice : substances, culture, commerce et poids sur une société · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aucune drogue n'existe dans le jeu : le pavot est dans la liste des plantes (`docs/nature/flore.md`) avec la mention qu'il « rend esclave », mais rien ne le cultive, ne le vend ni ne le consomme. Une fois le ticket fait, des substances poussent quelque part, se vendent ailleurs, librement ou en cachette, et pèsent sur les villes qui en consomment beaucoup.

**À faire.**
- **Le catalogue des substances** : la liste est `docs/economie/substances.md` (plantes déjà dans la flore, plantes et produits animaux à ajouter à la flore et à la faune, préparations faites par la fabrication de V4-89, substances magiques par teinte d'empreinte), proposée le 20 décembre, à relire par l'auteur. Elle passe en données (`data/nature/` pour les plantes et les bêtes ; les effets et la dépendance dans le ruleset personnel, jamais de texte de règle dans Git).
- **Une famille de denrées « drogues »** (`specs/economie-des-denrees.md` §3, ADR 0150) : production par biome, abondance par ville (V4-84), prix (V4-85). Les denrées nommées peuvent en être (« la résine de tel pays »).
- **Le statut légal** par État et par ville : libre, taxé, **encadré** (permis, quartier réservé, contrôle : la prostitution à Amsterdam), **tenu par l'État** (régie ou monopole : la régie de l'opium d'une colonie, les maisons publiques des villes médiévales), interdit (les politiques de V4-87, qui gagnent la forme « encadré » et s'appliquent aussi aux commerces du vice, décision de l'auteur du 20 décembre), tiré des mœurs (V4-35), de la religion et des crises passées. Un interdit pousse la famille au marché noir (V4-88) ; un monopole d'État enrichit le trésor.
- **Dans l'histoire** : une part de la population qui consomme, par ville, qui monte avec la misère, la guerre récente, le trafic d'une route de la drogue, et qui baisse avec la répression ; au-dessus d'un seuil, la productivité baisse et le crime monte (agrégats du régime) ; une crise de la drogue est une crise comme une autre, avec plusieurs réponses (V4-36 : interdire, taxer, tolérer, soigner) ; deux États peuvent se faire la guerre pour un commerce (cause au journal).
- **Les commerces du vice** (décision de l'auteur, 20 décembre : ils sont dans la simulation) : tripots, maisons closes, combats clandestins suivent les mêmes règles que la drogue (statut légal par État et par ville, marché noir sous un interdit, part qui monte avec la misère et le trafic, crime et corruption qui suivent) ; ce sont des lieux et des métiers de la ville, à graine fixe. Les maisons closes ne concernent que des adultes ; le récit suit les réglages de contenu de la partie (V4-49, V4-50).
- **Au présent** : des fumeries, des revendeurs et des consommateurs parmi les présents, selon le statut et la part de la ville ; un revendeur est un archétype de vie (`lifeArchetype.ts`, à côté de « malfrat ») ; acheter, vendre, transporter passe par le commerce ordinaire ou le marché noir.

**Sous-tâches Haiku** : libellés, report des substances dans le catalogue.

**Critères d'acceptation**
- [ ] Le pavot pousse dans ses biomes et se vend loin de là, plus cher (test sur un monde écrit à la main).
- [ ] Sous un interdit, une substance ne s'achète qu'au marché noir (test, avec V4-88).
- [ ] Un État peut encadrer ou tenir lui-même un commerce du vice ; sa recette entre au trésor et le marché noir de ce commerce y est plus faible (test).
- [ ] Sur vingt graines, les villes où la part de consommateurs est la plus haute ont une cause lisible (misère, guerre, route de la drogue) (test).

**Dépend de.** V4-74 (le catalogue de la nature), V4-84, V4-85, V4-87, V4-88. Avec V4-218 (ce que la drogue fait au corps).

**Ce qui a été fait** (à remplir à la clôture).
