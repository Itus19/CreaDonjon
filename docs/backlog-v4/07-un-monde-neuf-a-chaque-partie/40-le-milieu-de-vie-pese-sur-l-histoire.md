# ☐ V4-40 — Le milieu de vie pèse sur l'histoire d'un peuple · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut que le milieu de vie compte (8 décembre) : un peuple installé sur des terres fertiles a plus de chances de grandir et de prospérer. C'est en partie vrai aujourd'hui : la récolte de chaque ville suit son climat et son biome (`sim/recoltes.ts`), et sa population plafonne d'après sa capacité et sa récolte (`sim/population.ts`). Mais la capacité d'une ville vient de la population que la carte lui donne au présent, pas de sa terre, et les ressources du sol ne comptent pas. Une fois le ticket fait, la terre explique la taille et la richesse des villes, au lieu de les recevoir de la carte.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` qui dit ce qu'un milieu apporte, au plus simple.
- **La terre nourrit** : une fertilité par site, tirée du biome, de l'eau (fleuve, pluie), de l'altitude et de la température ; la capacité d'une ville en découle. Sur une carte importée, la convergence vers le présent de la carte (§6 de la spec) reste : la terre explique le passé, la carte tient le présent.
- **Le site enrichit** : la côte et les fleuves ouvrent le commerce, un col ou un carrefour aussi ; des ressources (métal, sel, bois, pierre), tirées à graine fixe d'après le relief et le biome, ou lues dans l'export d'Azgaar quand il les donne.
- **Le milieu façonne** : une vallée isolée diverge plus vite dans ses mœurs (V4-35) ; une terre pauvre pousse à partir, à commercer ou à piller (les réponses de V4-36) ; une ressource rare attire les convoitises (guerres).
- **Le milieu s'abîme** : une terre surexploitée s'épuise, une forêt reculée ne revient pas vite. C'est la source des catastrophes écologiques voulues par l'auteur, à côté du climat.
- De près : le métier des personnes et ce qui se vend dans une ville suivent ses ressources.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur vingt graines, les villes des terres fertiles et bien reliées sont en moyenne plus grandes et plus riches à 1 000 ans (test).
- [ ] Une ville qui épuise sa terre décline pour une cause lisible dans le journal (test).
- [ ] Sur Anteau, le présent de la carte est toujours tenu (test de convergence existant).
- [ ] Le temps de la simulation, avant et après.

**Dépend de.** Rien. Nécessaire à V4-38 si la carte est générée (plus de population donnée par la carte).

**Ce qui a été fait** (à remplir à la clôture).
