# ☑ V3.2-168 — Un PNJ rencontré a peut-être entendu parler de toi · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Le même PNJ a toujours entendu, ou non, la même rumeur (graine fixe).
- [x] Un prêtre attaché à la miséricorde et un mercenaire attaché à la force jugent le même meurtre en sens contraire.
- [x] Un PNJ qui n'a rien entendu ne réagit à rien.
- [x] Entrer dans une ville où une rumeur forte est arrivée fait parfois dire dès l'arrivée que ta réputation t'a précédé ; une ville où rien n'est arrivé n'en dit rien ; la même graine donne la même arrivée.

**Dépend de.** V3.2-167.

**Ce qui a été fait.**
- `src/core/reputation/rencontre.ts` (tests) : `bavardageDe` (archétype de vie), `aEntendu` (graine fixe PNJ × haut fait contre portée × bavardage), `jugementDuHautFait` (valeurs de la nature contre les pôles `worldview`), `souvenirDuOuiDire` (« A entendu dire : … », ampleur par gravité racontée, plafond 25, rien si la rumeur ne relie pas l'acte au personnage), `reputationQuiPrecede` (portée ≥ 0,3, une chance sur trois environ, une seule par arrivée).
- `entendreParlerDuPersonnage`, appelé par la route du tour juste après `observePcAtSight` : pour chaque PNJ de la pièce, les rumeurs de sa ville et de ses factions ; une rumeur entendue entre dans `npc_knowledge` (source `rumour`, facette `rumour:<id>`, « par ouï-dire : … », vraie seulement si fidèle à un fait vrai) et devient un souvenir (origine `system`). Un témoin ne l'apprend pas par ouï-dire, ni la victime. La narration la reçoit par `knowledgeSecrets` (« sait » ou « croit à tort »), déjà encadré.
- `laReputationQuiPrecede`, appelé par `setScene` à l'arrivée quand le personnage est connu (déplacement proposé par la narration) : seulement en venant d'une autre ville, une fois par jour d'arrivée ; la phrase entre dans les nouvelles du lieu, faits établis du tour suivant.
- Tests du câblage : `src/server/services/reputation.test.ts`.

**Écarts.**
- Le tirage se refait à chaque tour, pas seulement à la première rencontre : la portée monte avec le temps, un PNJ revu plus tard peut l'avoir entendue entre-temps. Coût : une lecture de `pc_deeds` par tour (indexée, vide tant que le personnage n'a rien fait de notable), le reste seulement quand il y a des hauts faits.
- Une rumeur entendue n'est pas liée au tour (pas d'événement source) : elle vient du temps qui passe ; annuler le tour ne la fait pas oublier (le même tirage la redonnerait), effacer son haut fait si.
- `known_as` n'est pas posé : « relier l'acte au personnage » dépend de la déformation (`mauvais_coupable` ne le relie pas), pas encore du champ `named` ni de l'apparence vue. Le surnom vient avec V3.2-170.
- Les normes de la ville ne servent pas encore de convictions par défaut : sans `worldview`, le PNJ juge en auditeur neutre.
- Poser la scène à la main (panneau du MJ) ne fait pas précéder la réputation : seul le déplacement en jeu connaît le personnage.
