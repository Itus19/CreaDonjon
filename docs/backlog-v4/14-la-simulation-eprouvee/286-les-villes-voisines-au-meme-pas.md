# ☑ V4-286 — Les villes voisines vivent au même pas que celle du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Recommandation 9 de l'audit (§5.6). Seule la ville où se trouve le personnage est rattrapée à la saison ; ses voisines restent au pas de l'année. À deux jours de route, on peut donc arriver dans une ville qui n'a pas vécu la saison qu'on vient de traverser à côté. Une fois le ticket fait, les villes proches avancent ensemble.

**À faire.**
- Rattraper à la saison les villes à moins de quelques jours de route de celle du personnage (rayon à régler, dix villes au plus), en une seule lecture et une seule écriture.
- Garder la règle de V3.2-201 : rien de ce que le rattrapage décide ne contredit le pas annuel suivant.
- Dire ce que cela coûte (39 ms par ville mesurés dans l'audit ; octets écrits) et le tenir dans le budget d'un tour d'arrivée.

**Critères d'acceptation**
- [x] Une nouvelle née dans la ville voisine cette saison est connue en y arrivant (test à graine fixe).
- [x] Le coût d'un tour d'arrivée, mesuré au banc V4-262, reste dans son budget.
- [x] Dix pas d'une saison donnent le même monde qu'un rattrapage d'un coup (test).

**Dépend de.** V4-262, V4-285 (une seule écriture légère).

**Ce qui a été fait** (30 décembre 2026).
- Noyau : `rattraperLesVilles` (`src/core/worldgen/history/rattrapage.ts`) fait vivre plusieurs villes en une lecture et une écriture de l'instantané. L'état, l'index du monde, le climat de l'année et les tirages de région se font une fois. Chaque saison passe pour toutes les villes, dans l'ordre de la carte, avant la suivante : l'ordre donné ne change rien, et une épidémie qui gagne une voisine la gagne à sa saison. Chaque ville garde sa date (`faitJusqua`) : une ville déjà à jour ne tire rien. `rattraper` (une ville) n'en est plus que le cas d'une ville, au même instantané près (test).
- Les voisines : `villesAuMemePas` prend la ville du personnage, puis les villes à trois jours de marche par la route (`VOISINES_KM` = 90 km, `sitesWithinKm`), dix au plus. Sur Anteau, les vingt plus grandes villes en ont de 0 à 6.
- Serveur (`rattraperLaVilleDeLaScene`) : à l'arrivée, la ville et ses voisines rattrapent ensemble ; le présent de chacune passe dans le résumé, puis **une seule écriture** du bloc `world_season` (V4-285) et une de la frise pour toutes. Les faits d'une voisine vont au MJ, sauf ceux qui sont publics d'eux-mêmes (`visibiliteApres`). En arrivant plus tard dans une voisine déjà à jour, sa page prend le présent du résumé quand sa famine ou son épidémie diffère de ce que la page tient, et la visite compare à la précédente comme avant.
- Critère 1 : test à graine fixe (`rattrapageDeLaVille.test.ts`, « les villes voisines au même pas ») : une épidémie portée dans la voisine pendant que le personnage est à Hornver ; en y arrivant la même saison, sa page la sait, la scène l'annonce, et la voisine ne vit pas sa saison deux fois.
- Critère 3 : tests du noyau. Trois pas d'une saison donnent le même monde qu'un pas de trois, à l'arrondi de l'instantané près (il arrondit à l'unité ce qui dépasse cent : un grain par écriture, un ou deux sacs de grain). Dix pas d'une saison, deux années passées comprises, donnent le même monde qu'un rattrapage d'un coup à 1 % près (ou cinq âmes près pour un hameau : 460 au lieu de 455 à Gué-Salé), mêmes famines et mêmes épidémies.
- Critère 2 : le banc V4-262 n'est pas encore sur `master` ; mesuré à part, *le 30 décembre*, sur Anteau à 2 000 ans (conteneur de Claude) : trois saisons, **≈ 29 ms en médiane pour une ville seule comme pour une ville et ses voisines** (50 ms au plus). Le coût est presque tout dans la lecture de l'instantané et l'index du monde, faits une fois. Les octets écrits ne changent pas : l'instantané a déjà une case par ville. À refaire au banc quand il sera là.
