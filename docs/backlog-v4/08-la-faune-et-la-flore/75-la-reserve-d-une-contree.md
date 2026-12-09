# ☐ V4-75 — La réserve d'une contrée : un niveau par famille, qui suit la saison et s'épuise · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui la nature est la même partout, toute l'année, et ne s'épuise jamais. Une fois le ticket fait, le noyau sait dire, pour une contrée, une date et une famille, s'il y a « rien, rare, ordinaire, abondant ou foisonnant », et ce niveau baisse quand on prélève, puis se refait.

**À faire.**
- `src/core/nature/reserve.ts`, pur, tests d'abord : `niveauDeReserve(contrée, date, famille, pression)` d'après `specs/faune-et-flore.md` §4.3 : base du biome et du relief, saison lue dans le climat du lieu (`src/core/weather`), météo récente, année de la région (`sim/climat.ts`, `sim/recoltes.ts`), pression de fond d'après la population du site.
- La période d'une date dans un lieu (`spring`… `wet`, `dry`) se déduit du climat du lieu, jamais d'un nom de mois ni d'un hémisphère : une carte à l'envers marche pareil.
- La pression : `prelever(pression, famille, quantité)` et `pressionALaDate(pression, depuis, date)` qui l'efface au rythme de la famille (semaines, saison, années, décennies).
- Règle 16 : le niveau n'est jamais stocké. Seule la pression se garde, par contrée et par famille, seulement quand elle n'est pas nulle. Où la garder : là où vit déjà l'état de la partie par ville, sans migration si possible. **S'il faut un changement de schéma, s'arrêter et demander.**
- Aucune carte fixe : tests sur `mondeEssai` et sur un monde aux biomes tropicaux écrit à la main.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Les champignons d'une forêt tempérée sont au plus haut après les pluies d'automne et à « rien » sous la neige (test).
- [ ] Dans une forêt tropicale, les fruits suivent la saison des pluies, pas l'hiver (test).
- [ ] Dix prélèvements de suite font tomber le petit gibier d'un cran au moins ; une saison plus tard il est revenu (test).
- [ ] Autour d'une ville de 20 000 personnes, le gros gibier est plus rare qu'autour d'un hameau du même biome (test).
- [ ] Même graine, même date, même pression : même niveau (test).

**Dépend de.** V4-74.

**Ce qui a été fait** (à remplir à la clôture).
