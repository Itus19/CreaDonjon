# ☐ V4-286 — Les villes voisines vivent au même pas que celle du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Recommandation 9 de l'audit (§5.6). Seule la ville où se trouve le personnage est rattrapée à la saison ; ses voisines restent au pas de l'année. À deux jours de route, on peut donc arriver dans une ville qui n'a pas vécu la saison qu'on vient de traverser à côté. Une fois le ticket fait, les villes proches avancent ensemble.

**À faire.**
- Rattraper à la saison les villes à moins de quelques jours de route de celle du personnage (rayon à régler, dix villes au plus), en une seule lecture et une seule écriture.
- Garder la règle de V3.2-201 : rien de ce que le rattrapage décide ne contredit le pas annuel suivant.
- Dire ce que cela coûte (39 ms par ville mesurés dans l'audit ; octets écrits) et le tenir dans le budget d'un tour d'arrivée.

**Critères d'acceptation**
- [ ] Une nouvelle née dans la ville voisine cette saison est connue en y arrivant (test à graine fixe).
- [ ] Le coût d'un tour d'arrivée, mesuré au banc V4-262, reste dans son budget.
- [ ] Dix pas d'une saison donnent le même monde qu'un rattrapage d'un coup (test).

**Dépend de.** V4-262, V4-285 (une seule écriture légère).

**Ce qui a été fait** (à remplir à la clôture).
