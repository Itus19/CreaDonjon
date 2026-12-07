# ☐ V3.2-168 — Un PNJ rencontré a peut-être entendu parler de toi · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le cœur de l'esprit *Fable* : arriver quelque part et être reconnu, craint ou acclamé. Mais seulement par qui l'a entendu dire, et jugé selon ses propres valeurs.

**À faire.**
- À la première rencontre d'un PNJ (ou à son arrivée dans la scène), tirer à graine fixe (PNJ, rumeur) s'il a entendu chaque rumeur de sa ville et de ses factions : la portée, son métier (un aubergiste entend tout), sa sociabilité.
- Ce qu'il a entendu entre dans `npc_knowledge` (source `rumour`, véracité gardée) : la narration le reçoit dans les secrets du MJ (ADR 0117), encadré (règle 10).
- Il **juge** : ses convictions (`worldview`) et les normes de la ville donnent le sens et l'ampleur d'un souvenir (`attitude_events`, origine `system`, « A entendu dire que… »), amorti comme les autres.
- Le reconnaître : `known_as` (« celui qui a tué le garde ») quand il sait qui est le personnage, selon son apparence décrite.
- **La réputation qui précède** (demande de l'auteur, 7 décembre) : en entrant dans une ville nouvelle, le moteur regarde quelles rumeurs y sont déjà arrivées (le voyage de V3.2-167). Si l'une a une portée suffisante, il tire à graine fixe (ville, rumeur) qu'elle se manifeste dès l'arrivée : un garde qui te dévisage, un aubergiste qui sait déjà ton nom, des murmures sur ton passage. Parfois seulement, jamais à chaque ville. La narration le reçoit comme un fait établi de l'arrivée.
- Une lecture de plus par rencontre au plus (les rumeurs de la ville), jamais par tour.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le même PNJ a toujours entendu, ou non, la même rumeur (graine fixe).
- [ ] Un prêtre attaché à la miséricorde et un mercenaire attaché à la force jugent le même meurtre en sens contraire.
- [ ] Un PNJ qui n'a rien entendu ne réagit à rien.
- [ ] Entrer dans une ville où une rumeur forte est arrivée fait parfois dire dès l'arrivée que ta réputation t'a précédé ; une ville où rien n'est arrivé n'en dit rien ; la même graine donne la même arrivée.

**Dépend de.** V3.2-167.

**Ce qui a été fait** (à remplir à la clôture).
