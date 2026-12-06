# ☑ V3.2-35 — Le rattrapage et les nouvelles qui voyagent · `M` · sans modèle IA — **fait le 5 décembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- À l'arrivée dans une ville : tirer les semaines écoulées depuis la dernière (§8), au mois au-delà d'un an (décision 14) ; date de la dernière semaine tirée dans le bloc `settlement`.
- Un événement de grande portée arrive comme rumeur ailleurs, avec un délai selon la distance.

**Critères d'acceptation**
- [x] Revenir après trois semaines tire trois semaines, une seule fois ; rejouer la même arrivée donne le même résultat. (`cityWeeks.test.ts`)
- [x] Le rattrapage d'un an se fait en moins d'une seconde. (`cityWeeks.test.ts`, dix ans aussi)

**Réalisé** : `src/core/worldgen/cityWeeks.ts` (pur). `tranchesARattraper` découpe l'absence : la dernière année à la semaine, au mois au-delà (`eventsOfWeek` prend une durée), rien au-delà de dix ans ; une première visite donne les huit dernières semaines. `rattraperLaVille` tire ces semaines dans l'ordre et applique leurs effets au régime (`effects` des événements de la semaine du catalogue, `applyRegimeEffect`) : une émeute rend la suivante plus probable. Le rattrapage s'accroche à celui des intrigues (`faireVivreLesIntrigues`, à l'arrivée et à chaque semaine qui passe), avec la même dernière semaine (`scene.intrigueWeeks`) ; le régime déplacé s'écrit avec ceux des intrigues, et la vie du lieu prend le régime du jour. Les grands événements de la ville même, la semaine passée ou celle-ci, se disent à l'arrivée (nouvelles du lieu). Les nouvelles voyagent : un événement de portée `region` (trois sauts au plus dans l'arbre des lieux) ou `loin` (partout) d'une des quarante villes les plus peuplées arrive comme rumeur, avec un délai d'une semaine par saut au-delà du voisinage (six au plus), une seule fois (`scene.rumourWeek`). Coût : deux lectures (blocs `settlement` et `regime` du monde) une fois par semaine de jeu.

**Écarts** : la dernière semaine tirée vit dans la scène (`intrigueWeeks`, déjà là pour les intrigues), pas dans le bloc `settlement` : chaque partie a son monde (ADR 0126), et la scène se restaure avec « Annuler ce tour ». Une rumeur se tire à l'équilibre du moment de la ville lointaine, sans ses semaines non rattrapées : le détail appris sur place peut différer (c'est un ouï-dire). Les effets des événements sur les PNJ du wiki (« Changements ») ne sont pas encore écrits ; le régime déplacé par un rattrapage n'est pas défait par « Annuler ce tour », comme les intrigues.
