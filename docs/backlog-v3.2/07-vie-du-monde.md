# V3.2 — 7. La vie du monde

**Spécification :** [`specs/vie-du-monde.md`](../../specs/vie-du-monde.md) · **Décision :** [ADR 0115](../adr/0115-la-vie-du-monde-se-calcule.md)

Les gens ont une routine, des goûts et des façades ; la ville vit sans le personnage, selon sa taille et son régime. Tout se calcule à graine fixe, au moment d'une lecture que le jeu fait déjà : aucun tic de fond (`docs/QUOTAS.md`). Demandé le 26 novembre, après la séance où le hall de l'auberge restait le même après dix heures de sommeil.

**Ordre (décision de l'auteur) :** fusionner la PR #17 (ville en agrégat) ; puis V3.2-29 et 30 (noyau pur) ; puis V3.2-31 (la présence calculée dans le solo), V3.2-32 (l'agenda) ; puis la ville (V3.2-33, 34, 35, 39) et les absents (V3.2-38). En parallèle, à tout moment : V3.2-40 (franchise, intérêts, façades), V3.2-36 (le questionnaire), V3.2-37 (l'archétype sur la fiche).

## 1. Les gens

Spécification : `specs/vie-du-monde.md` §3 à §5, §9. Dépend de la PR #17.

### ☑ V3.2-29 — Archétypes de vie et `position()` · `M` · sans modèle IA — **fait le 26 novembre**

**Modèle conseillé : Opus** (noyau pur, tests d'abord).

- Format d'archétype (§4.1) en données, Zod ; liste de départ d'une quinzaine (§4.2) dans `src/core/worldgen/archetypes.ts`.
- `position(personne, jour, heure)` (§5) : mort, état, agenda, séjour, routine ; gigue et jours d'absence à graine fixe (`deriveSeed`) ; créneaux à l'heure (décision 2) ; jours de la semaine du calendrier du monde.
- Les pôles et les centres d'intérêt teintent les probabilités, bornés (§4.3) : branché quand V3.2-40 existe, neutre sinon.

**Critères d'acceptation**
- [x] Même graine, même jour, même heure : même position, toujours.
- [x] Un pilier de bar est à la taverne environ 8 soirs sur 10 sur un an simulé ; un garde suit ses tours ; un voyageur hors séjour n'est pas en ville.
- [x] Un agenda l'emporte sur la routine, un état sur l'agenda, la mort sur tout.

**Sous-tâches Haiku** : recenser les usages de `dayPeriod` (PR #17) à remplacer par l'heure. Fait : un seul usage, `materializeOccupants` (`src/core/worldgen/occupants.ts`), que V3.2-30 remplace.

**Réalisé** : `src/core/worldgen/archetypes.ts` (format Zod, seize archétypes) et `position.ts`. Un créneau peut passer minuit (la nuit de garde) ; ses jours sont `all`, `workdays`, `restday` (le dernier jour de la semaine du calendrier) ou un cycle propre à la personne (`{ cycle: 3, on: [0] }`) ; hors de tout créneau, on est chez soi. Le tirage d'un créneau se fait une fois par jour, pas par heure. La teinte de la psyché est un paramètre borné à ±0,2, neutre tant que V3.2-40 n'existe pas.

### ☑ V3.2-30 — Les gens attachés à un lieu · `M` · sans modèle IA — **fait le 26 novembre**

**Modèle conseillé : Opus.**

- Gabarits de peuplement par type de lieu et taille de ville (§3, décision 6) : de l'ermite seul à douze personnes attachées au plus.
- Quatre attaches : personnel, habitués, logés, de passage (arrivée et durée de séjour tirées par semaine).
- Étend `materializeOccupants` (PR #17) : les clients « par moment » deviennent des gens attachés à l'heure, plus les clients d'un soir.
- Une entité du wiki reliée au lieu par `works_at` remplace l'occupant de même rôle (décision 4) : migration qui ajoute `works_at` à la contrainte de `relations` et à `RELATION_TYPES`.

**Critères d'acceptation**
- [x] Revenir dans la même auberge redonne le même personnel et les mêmes habitués ; une personne de passage repart à la fin de son séjour.
- [x] Un PNJ relié par `works_at` apparaît à la place de l'occupant tiré (dans le noyau : le service qui lit la relation vient avec V3.2-31).
- [x] Migration appliquée sur une copie locale, `docs/SCHEMA.md` §8 à jour.

**Réalisé** : `src/core/worldgen/occupants.ts`. `attachedPeople(ville, lieu, jour, workers)` rend les gens attachés (responsable, personnel, habitués, logés, gens de passage) ; `materializeOccupants(ville, lieu, moment, workers)` garde ceux que `position()` place ici à cette heure, plus les clients d'un soir (arrivée et durée de une à trois heures tirées avec le jour). Sept gabarits : auberge, taverne, temple, marché, caserne, atelier, ermitage. Un séjour de logé ou de passage est tiré par semaine et ne déborde pas sur la suivante, pour qu'une chambre n'ait jamais deux occupants. Le plafond de douze s'applique aux gens tirés ; les PNJ du wiki passent au-dessus. `dayPeriod` disparaît. Migration `20261126160000_relation_works_at.sql`.

### ☑ V3.2-31 — La présence calculée dans le solo · `M` · sans modèle IA — **fait le 26 novembre**

**Modèle conseillé : Opus.**

- Le service de scène calcule les présents d'un lieu à l'heure courante (V3.2-30 + `position()`) au lieu de la liste posée à la main ; chacun dans sa pièce (V3.2-28 : le personnel au comptoir, les logés dans leur chambre la nuit).
- À chaque tour qui fait passer du temps : différence avant / après ; arrivées et départs envoyés à l'IA comme **faits établis** (§9).
- Le panneau de scène garde la main : ajouter quelqu'un à la main reste possible (une entrée d'agenda « ici jusqu'à… »).
- Lieux faits main sans bloc ville : population et richesse déduites de l'infobox (décision 2).

**Critères d'acceptation**
- [ ] Rejoué : dormir dix heures à l'auberge, le hall du matin n'a pas les mêmes gens que celui du soir. (Vérifié par les tests du noyau ; à rejouer dans l'app.)
- [x] Une ligne de tour dit « le sergent sort », et la narration le raconte sans l'inventer : les allées et venues partent dans les « faits établis de ce tour ».
- [x] Coût mesuré : aucune requête de plus par tour. Trois lectures en parallèle au changement de lieu ; une écriture de plus seulement quand une narration a reçu des allées et venues sans faire passer de temps ; une lecture de plus, rare, quand une entité du wiki partie n'est plus parmi les présents.

**Réalisé** : `src/core/worldgen/placePresence.ts` (type du lieu lu dans l'infobox ou le nom, ville déduite des infobox du lieu et de ses parents, pièce et libellé d'une personne calculée), `src/core/rules/sceneLife.ts` (la vie du lieu rangée dans la scène, recalculée par `advanceSceneTime`, nouvelles de ce que le personnage voit changer dans sa pièce), `src/server/services/sceneLife.ts` (lecture au changement de lieu). Les personnes calculées entrent comme esquisses `calc-<graine>` au libellé sans nom (« aubergiste, d'âge mûr »), les PNJ `works_at` comme présents ; le moteur ne fait sortir que ceux qu'il a fait entrer. Une scène posée avant ce ticket se peuple au prochain enregistrement du panneau de scène ou au prochain déplacement.

**Écarts** : l'ajout à la main reste celui du panneau (l'entrée d'agenda « ici jusqu'à… » vient avec V3.2-32) ; les jours de semaine ne sont pas encore passés à `position()` (tous les jours sont ouvrés) ; le nom au premier contact est V3.2-45.

### ☑ V3.2-32 — L'agenda : exceptions datées · `M` · avec modèle IA (pour vérifier) — **fait le 29 novembre**

**Modèle conseillé : Opus** (migration, RLS, sortie de l'IA).

- Table des exceptions datées et des états (§5.1, §11) : `who` (entité ou graine d'occupant), `from`, `to`, `where`, `reason`, `kind` (agenda ou état) ; RLS par monde, refus par défaut.
- L'IA propose un rendez-vous dans la narration (`schedule`) ; le moteur valide (personne et lieu existants, créneau futur et borné) et l'inscrit (règle absolue 9 : passe par `ai_proposals`).
- Saisie à la main par le MJ ; une exception passée s'efface.

**Critères d'acceptation**
- [x] « Mabelle ira au marché demain à l'aube » : le lendemain à 6 h, elle n'est pas au comptoir (`sceneLife.test.ts` ; à rejouer avec le modèle local).
- [x] Un rendez-vous proposé pour une personne ou un lieu inconnus est refusé et consigné (`agenda.test.ts` ; ligne `ai_proposals` `set_agenda` au statut `rejected`, avec la raison).
- [x] Liste de contrôle `docs/SECURITE.md` passée pour la table et la route (droit vérifié avant lecture, Zod, RLS MJ seulement, test d'intégration `lifeAgendaRls.integration.test.ts` à lancer une fois la migration appliquée).

**Réalisé** : migration `20261129170000_agenda_de_la_vie.sql` (table `life_agenda` par partie, heures absolues de l'horloge, `set_agenda` dans `ai_proposals.kind`). Noyau `src/core/worldgen/agenda.ts` : `validerRendezVous` (personne présente, lieu courant ou accessible, futur, deux semaines et une journée au plus), `agendaDe` (la forme que lit `position()`). `materializeOccupants` reçoit l'agenda ; un PNJ du wiki qui a rendez-vous dans le lieu y vient pour la durée. La scène garde l'agenda utile (`scene.life.agenda`), lu avec la vie du lieu au changement de lieu (quatrième lecture en parallèle) : aucune requête de plus par tour. Narration : champ `schedule` (forme seule dans Zod, une forme fausse est ignorée sans jeter la narration), jugé et inscrit avant l'horloge (`src/server/services/lifeAgenda.ts`). « Annuler ce tour » efface le rendez-vous. Le MJ lit, note et retire des lignes dans le panneau de scène (`AgendaMj.tsx`, route `/api/solo/agenda`, planche `Solo.dc.html`).

**Écarts** : une personne calculée qui a rendez-vous dans un autre lieu que le sien n'y apparaît pas (elle n'a que sa graine) : elle quitte seulement son lieu. La saisie à la main ne vise que des entités du wiki. La sortie `event` (arrestation) vient avec V3.2-34.

### ☑ V3.2-37 — L'archétype de vie sur la fiche, déduit du métier · `S` · sans modèle IA — **fait le 29 novembre**

**Modèle conseillé : Sonnet**, une fois V3.2-29 fait.

- L'archétype visuel actuel (`src/core/psyche/archetype.ts`, deux pôles dominants) est **remplacé** par l'archétype de vie, à la même place et avec la même structure (nom, couleur de jeton) (décision 3).
- Champ `routine` du bloc `personality` ; proposé depuis le métier, corrigeable à la main ; sans métier lisible : « reste sur place ».

**Critères d'acceptation**
- [x] Une fiche « aubergiste » montre « Personnel de lieu » ; le changer à la main est gardé (`lifeArchetype.test.ts` ; à revoir dans l'app).
- [x] Planche du catalogue à jour (`Fiche.dc.html`, section « Archétype de vie » ; le canevas publié est à republier).

**Réalisé** : `src/core/worldgen/lifeArchetype.ts` lit le métier dans l'infobox (entrée « Métier », « Profession », « Occupation », « Emploi », « Fonction », « Rôle ») et le range dans un archétype par racines de mots, du plus précis au plus vague (« marchand ambulant » avant « marchand »), féminin compris. Le champ `routine` du bloc `personality` (clé d'archétype, `null` = déduit) l'emporte. Sous le radar, le jeton prend la couleur de la famille de vie (sept jetons `--vie-*` dans les quatre thèmes) ; une liste juste dessous propose « Déduit du métier : … » et les seize archétypes. `src/core/psyche/archetype.ts` disparaît. Le vivier des intrigues lit `routine` quand aucun autre archétype n'est connu, et un notable d'intrigue qui devient une page garde son archétype dans ce champ.

**Écarts** : la vue publique du bloc n'a plus de jeton : l'archétype dit où trouver la personne et peut trahir une façade (« Malfrat » sous un aubergiste), le joueur l'apprend en observant (règle absolue 5). La présence calculée (V3.2-31) ne lit pas encore `routine` pour un PNJ du wiki : un PNJ `works_at` suit toujours l'archétype du rôle qu'il remplace ; la teinte de la routine par les pôles reste neutre jusqu'à V3.2-40.

### ☑ V3.2-38 — Les absents : témoignages et personnalités publiques · `M` · avec modèle IA — **fait le 5 décembre**

**Modèle conseillé : Opus.**

- Personnalités publiques (§3.1) : découverte `mentioned` d'avance pour quiconque vit dans leur domaine.
- Un PNJ qui parle d'un absent : le moteur le retrouve ou le matérialise par sa graine, crée sa page (`mentioned`) et y note un **témoignage attribué** (« selon Mabelle… »), jamais un fait. Un détail qui contredit la simulation est refusé, ou marqué rumeur fausse si l'informateur a une raison de mentir (franchise, V3.2-40).

**Critères d'acceptation**
- [ ] Demander « où trouver le forgeron ? » crée sa page avec le témoignage, et aller voir confirme ou dément. (Câblé et testé hors modèle ; à vérifier avec le modèle local, « À vérifier par l'auteur ».)
- [x] La vérité ne quitte jamais le serveur (règle absolue 5) : le bloc « Témoignages » ne porte que la phrase attribuée ; vrai nom, personnalité et routine restent dans les blocs réservés au MJ et la simulation.

**Réalisé** : `src/core/worldgen/testimony.ts`. Les personnalités publiques sont le noble et le prêtre de chaque ville (ses deux premiers notables, toujours tirés) : en arrivant dans la ville (`soloScene`), elles reçoivent leur page sous leur vrai nom, qui est public, et la découverte `mentioned`, une fois par ville (`scene.publicFiguresCities`). Les absents : quand le joueur pose une question à un présent, le contexte du tour liste les absents (`absents-de-la-ville`, vingt-quatre au plus) : les notables de la ville sous leur page s'ils en ont une, et les personnages du wiki (décision de l'auteur, 5 décembre), dans l'ordre personnalités publiques, personnages du wiki qui vivent ou travaillent dans la ville (`located_in` ou `works_at` vers elle ou un de ses lieux, `rattachesALaVille`), autres notables, autres personnages du wiki ; quatre lectures en parallèle, seulement sur une question, et la narration peut remplir `testimony` (informateur, absent, phrase). Le moteur juge l'informateur et l'absent (`validerTemoignage`), donne sa page au notable qui n'en a pas (`creerPageDeNotable`, extrait des intrigues), note « Selon Mabelle : « … » » dans le bloc public « Témoignages » par `ai_proposals` (ADR 0114 : « Changements » et « Annuler ce tour » le retrouvent), fait connaître la page (`mentioned`) et cite le témoignage dans la ligne du tour. La vie du lieu garde la page de sa ville (`life.cityId`).

**Écarts** : un détail qui contredit la simulation n'est pas encore refusé ni marqué rumeur fausse : la franchise (V3.2-40) vient d'arriver et dira si l'informateur a une raison de mentir, ce branchement reste à faire ; en attendant, tout reste un témoignage attribué, que la simulation confirme ou dément sur place. Une page de notable créée par une intrigue garde son libellé pour nom, même si c'est une personnalité publique.

## 2. La ville

Spécification : `specs/vie-du-monde.md` §6 à §8.

### ☑ V3.2-33 — Le régime d'une ville · `M` · sans modèle IA — **fait le 29 novembre**

**Modèle conseillé : Opus.**

- Agrégats du bloc `settlement` (§6, §6.1) : stabilité, emprise, légitimité, cohésion, prospérité, criminalité, corruption ; deux à quatre groupes d'intérêt tirés des métiers, avec leur satisfaction.
- Lien à la faction au pouvoir (`leads`) ; ses convictions donnent les normes (V3.2-40).
- Retour lent vers l'équilibre ; effets amortis (`applyDelta`).
- Réservé au MJ (décision 8) : les joueurs n'en voient que des signes.

**Critères d'acceptation**
- [x] Une ville sans événement revient vers son équilibre en quelques mois de jeu : demi-vie de six semaines, écart de 3 points au plus après six mois (`regime.test.ts`).
- [x] Aucun agrégat n'est envoyé à un client joueur : le bloc est forcé en visibilité MJ côté serveur, à la création comme à chaque enregistrement (`imposedVisibility`), puis filtré par la RLS comme tout bloc MJ.

**Réalisé** : `src/core/worldgen/regime.ts` (le bloc `regime` : équilibre réglé par le MJ, valeur du dernier choc datée à la semaine, deux à quatre groupes d'intérêt ; `regimeAt` calcule la valeur du jour, `applyRegimeEffect` applique un choc amorti par `applyDelta` sans toucher à l'équilibre ; `initialRegime` tire un équilibre de départ de la richesse et de la taille de la ville, à graine fixe). Le régime est un **bloc à part**, pas un champ du bloc `settlement`, parce que ce dernier s'affiche aux joueurs. `GM_ONLY_BLOCK_TYPES` et `imposedVisibility` (registre des blocs) appliqués dans `src/server/services/blocks.ts`. Éditeur (`RegimeBlockEditor`) et vue MJ (`RegimeView`), rangés dans la palette « outils » de la fiche. La satisfaction moyenne des groupes et l'emprise répressive pèsent sur la légitimité effective. Aucune migration : les types de bloc ne sont pas contraints en SQL. Catalogue : aucun élément nouveau, l'éditeur réutilise les recettes de champ et `BoutonPetit`.

**Écarts** : le lien à la faction au pouvoir reste la relation `leads` déjà en place, rien n'est stocké dans le bloc ; les normes viennent avec V3.2-40 ; la vue montre l'équilibre et la valeur du dernier choc, la valeur « du jour » s'affichera quand l'écran connaîtra la semaine du monde (V3.2-34/35) ; rien ne crée encore le bloc automatiquement sur une ville (le MJ l'ajoute, `initialRegime` servira à la génération).

### ☑ V3.2-34 — Les événements à l'heure autour du personnage · `L`, à découper · sans modèle IA — **première tranche faite le 29 novembre**

**Modèle conseillé : Opus.**

- Catalogue d'une trentaine de types en données (§7.1, décision 10), relu par l'auteur.
- Fréquence = taille × sensibilités aux agrégats (§7.2) ; visibilité visible / étouffé / caché selon l'emprise (§7.3) ; intrigues cachées à plusieurs étapes (§6.1).
- Effets logiques et bornés (§7.4, décision 11) : états avec une cause, pas de résurrection hors magie prévue par les règles ; changement durable d'un PNJ du wiki par l'onglet « Changements ».
- Tirage à chaque tour qui fait passer du temps ; un événement ne se montre que si le personnage s'en aperçoit (décision 13).

**Critères d'acceptation**
- [x] Sur un an simulé, un hameau paisible a peu d'incidents, un port agité plusieurs par jour (`events.test.ts`).
- [x] Une ville répressive a moins d'événements visibles et plus de cachés qu'une ville laxiste de même taille.
- [x] Une arrestation suppose un crime connu ; la peine finit.

**Réalisé** : `src/core/worldgen/events.ts`, trente et un types (vingt-deux à l'heure, dix à la semaine, plus l'arrestation qui ne se tire jamais seule). Taux = base × (population en milliers)^1,15 × exp(Σ sensibilité × agrégat / 100), borné ; tirage de Poisson à graine fixe (ville, type, jour, heure). L'emprise cache et étouffe, le laisser-faire montre ; les événements de la répression restent visibles et montent avec l'emprise. Un crime visible ou étouffé mène à une arrestation selon l'emprise et la corruption, avec une peine finie selon la gravité. Dans la scène (`vivreLesHeures`, appelée par `advanceSceneTime`), les heures passées se tirent et seul ce qui arrive dans le lieu du personnage, non caché, devient une nouvelle dite comme fait établi ; au-delà de deux heures d'un coup, seule la dernière se voit. Le coupable d'un crime vu est une personne calculée présente ; arrêtée, elle part en prison (agenda de la scène) jusqu'à la fin de sa peine. Le régime de la ville (bloc MJ) est lu avec l'infobox, sans requête de plus ; sans bloc, l'équilibre de départ de la ville (`initialRegime`). Aucune requête de plus par tour.

**Écarts (tranches suivantes)** : les effets des événements de la semaine sur le régime et les PNJ du wiki (« Changements ») arrivent avec le rattrapage (V3.2-35) ; un événement caché ne laisse pas encore d'indice (V3.2-81 à 87) ; le vol qui vise le personnage est V3.2-39 ; la prison d'une personne calculée vit dans la scène, pas en base. Le catalogue est à relire par l'auteur. La scène (avec l'agenda et le régime de la semaine) est lisible des membres du monde (`scene_states`) : dans une partie solo, qui a son propre monde (ADR 0126), c'est la seule personne qui joue, MJ de ce monde.

### ☑ V3.2-35 — Le rattrapage et les nouvelles qui voyagent · `M` · sans modèle IA — **fait le 5 décembre**

**Modèle conseillé : Opus.**

- À l'arrivée dans une ville : tirer les semaines écoulées depuis la dernière (§8), au mois au-delà d'un an (décision 14) ; date de la dernière semaine tirée dans le bloc `settlement`.
- Un événement de grande portée arrive comme rumeur ailleurs, avec un délai selon la distance.

**Critères d'acceptation**
- [x] Revenir après trois semaines tire trois semaines, une seule fois ; rejouer la même arrivée donne le même résultat. (`cityWeeks.test.ts`)
- [x] Le rattrapage d'un an se fait en moins d'une seconde. (`cityWeeks.test.ts`, dix ans aussi)

**Réalisé** : `src/core/worldgen/cityWeeks.ts` (pur). `tranchesARattraper` découpe l'absence : la dernière année à la semaine, au mois au-delà (`eventsOfWeek` prend une durée), rien au-delà de dix ans ; une première visite donne les huit dernières semaines. `rattraperLaVille` tire ces semaines dans l'ordre et applique leurs effets au régime (`effects` des événements de la semaine du catalogue, `applyRegimeEffect`) : une émeute rend la suivante plus probable. Le rattrapage s'accroche à celui des intrigues (`faireVivreLesIntrigues`, à l'arrivée et à chaque semaine qui passe), avec la même dernière semaine (`scene.intrigueWeeks`) ; le régime déplacé s'écrit avec ceux des intrigues, et la vie du lieu prend le régime du jour. Les grands événements de la ville même, la semaine passée ou celle-ci, se disent à l'arrivée (nouvelles du lieu). Les nouvelles voyagent : un événement de portée `region` (trois sauts au plus dans l'arbre des lieux) ou `loin` (partout) d'une des quarante villes les plus peuplées arrive comme rumeur, avec un délai d'une semaine par saut au-delà du voisinage (six au plus), une seule fois (`scene.rumourWeek`). Coût : deux lectures (blocs `settlement` et `regime` du monde) une fois par semaine de jeu.

**Écarts** : la dernière semaine tirée vit dans la scène (`intrigueWeeks`, déjà là pour les intrigues), pas dans le bloc `settlement` : chaque partie a son monde (ADR 0126), et la scène se restaure avec « Annuler ce tour ». Une rumeur se tire à l'équilibre du moment de la ville lointaine, sans ses semaines non rattrapées : le détail appris sur place peut différer (c'est un ouï-dire). Les effets des événements sur les PNJ du wiki (« Changements ») ne sont pas encore écrits ; le régime déplacé par un rattrapage n'est pas défait par « Annuler ce tour », comme les intrigues.

### ☑ V3.2-39 — Un événement non remarqué se découvre plus tard · `S` · sans modèle IA — **fait le 5 décembre**

**Modèle conseillé : Opus.**

- Un événement qui vise le personnage passe par un jet du moteur (décision 12), par exemple l'Escamotage du voleur contre la Perception passive (§7.5).
- Pas remarqué : l'effet s'applique, rien n'est dit ; une découverte différée annonce le manque à la prochaine utilisation de l'objet ou quelques heures après.
- Le voleur existe et a une routine : on peut le retrouver.

**Critères d'acceptation**
- [x] Un vol raté en Perception ne laisse aucune trace dans le fil avant la découverte. (`sceneLife.test.ts`)
- [x] La découverte arrive comme fait établi, et une seule fois. (`sceneLife.test.ts`)

**Réalisé** : `src/core/worldgen/pickpocket.ts` tire, pour chaque heure passée dans la foule (marché, taverne, auberge, de 7 h à 23 h), une tentative à graine fixe (lieu, heure) dont la chance suit le facteur de régime du vol à la tire du catalogue. Le voleur est l'une des personnes calculées que le personnage a près de lui : il a une graine, donc une routine, et revient dans ce lieu à ses heures. Le moteur lance son Escamotage (d20 + 2 à 6) contre la Perception passive de la fiche (égalité : remarqué). Remarqué : rien n'est pris, une phrase dans les faits du tour. Pas remarqué : 20 à 50 % de chaque pièce courante quittent la bourse (une révision du bloc `inventory`, par `changeCurrency`), rien n'est dit, et la scène garde une découverte différée (`deferredDiscoveries`, qui survit au changement de lieu). Elle se dit comme fait établi, sans nommer le voleur, au premier échange du personnage ou 2 à 5 heures après, puis disparaît. Branché dans la boucle du tour juste après l'horloge (`src/server/services/pickpocket.ts`) : aucune requête tant qu'aucun vol n'est tenté ; pas de vol pendant un sommeil, mais le manque se découvre au réveil. « Annuler ce tour » remet l'inventaire et la scène.

**Écarts** : seules les pièces se volent, pas les objets du sac ; la fiche montre la bourse allégée dès le vol (le fil, lui, ne dit rien) ; aucun outil d'enquête dédié : retrouver le voleur passe par la narration et les jets habituels.

## 3. La psyché

Spécification : `specs/vie-du-monde.md` §10. Ne dépend pas de la PR #17.

### ☑ V3.2-45 — Le nom d'une personne calculée, au premier contact · `S` · sans modèle IA — **fait le 26 novembre**

**Modèle conseillé : Opus.** Décision de l'auteur (26 novembre 2026).

- Une personne calculée n'a qu'un libellé (« aubergiste, d'âge mûr ») tant qu'on n'a pas interagi avec elle (V3.2-31).
- Quand elle s'ancre (`promoteSketch` : elle parle trois fois, le joueur la nomme, « garder cette fiche »), son nom officiel est tiré au générateur PNJ et gardé sur sa page.
- Tant que le personnage joué ne connaît pas ce nom, sa page et la narration l'appellent par le libellé : même mécanisme que pour les PNJ à table (nom officiel, et nom connu du joueur dans le journal du PNJ ou `known_as`).

**Critères d'acceptation**
- [x] Parler trois fois à « aubergiste, d'âge mûr » crée sa page sous un nom tiré ; le volet et la narration disent toujours « aubergiste, d'âge mûr ». (Tests du câblage ; à rejouer.)
- [x] Quand le personnage apprend le nom, il remplace le libellé partout pour ce joueur.

**Réalisé** : à l'ancrage d'une esquisse `calc-<graine>` (`promoteSketch`), la fiche prend le libellé comme nom pour la table et le nom tiré au générateur PNJ part dans `entity_true_names` (ADR 0105), si la personne qui joue est MJ du monde. Une personne du personnel reçoit un lien `works_at` avec sa graine (`relations.metadata`) ; dans la scène, `life.workers` la garde avec sa graine : elle reprend exactement sa place et son esquisse ne revient jamais (`attachedPeople`, `ancrerPersonneCalculee`). La narration reçoit le vrai nom en secret du MJ (ADR 0117), avec la consigne de ne l'écrire que si le PNJ se présente ; quand une narration l'écrit (nom entier, tête avant la virgule ou prénom de trois lettres et plus, `nomsDitsDans`), le moteur vide le nom pour la table (`revelerNomsDits` → `setTableName`), liens renommés compris.

**Écart** : un habitué ancré n'a pas de lien durable vers le lieu (pas de relation « fréquente ») ; il garde sa place tant que la scène reste dans ce lieu. À revoir avec V3.2-37 (l'archétype sur la fiche).

### ☑ V3.2-40 — Franchise, centres d'intérêt, normes et façades · `M` · sans modèle IA — **fait le 29 novembre**

**Modèle conseillé : Opus** (schéma du bloc, noyau).

- Septième pôle du bloc `personality` : `franchise ↔ dissimulation` (décision de l'auteur, 26 novembre) ; met à jour `specs/psyche-pnj.md` §2.
- Liste commune d'une trentaine de centres d'intérêt, jauge de −100 (dégoût) à +100 (passion), stockage des seules valeurs non nulles (§10.2). La sexualité est une entrée comme une autre, montrée seulement si les romances sont actives, le réglage « Récit » le permet et le personnage est adulte.
- Facette `intimacy` facultative : attirance (genres, aucun, neutre), situation (§10.1).
- Valeur montrée quand elle diffère de la vécue (§10.3), même mécanique que l'ADR 0111 ; normes par ville ; choix se conformer / cacher / assumer / militer, calculé ; le juste milieu calibré par des tests de répartition.
- L'IA reçoit les trois intérêts montrés les plus forts et le dégoût montré le plus fort de chaque présent.

**Critères d'acceptation**
- [x] Dans une ville tolérante, presque personne n'a de façade ; dans une ville pieuse et répressive, une minorité cache un goût condamné, quelques-uns militent. (`facade.test.ts` : tolérante 0,9 %, moyenne 5 %, pieuse et répressive 25 % de façades et 6 % de militants.)
- [x] La valeur vécue ne quitte jamais le serveur. (Vue publique, vue joueur, lecture des blocs hors MJ et hors auteur, ligne du PNJ dans le contexte du modèle.)
- [x] La fiche montre les quatre ou cinq intérêts les plus marqués, le reste se déroule.

**Sous-tâches Haiku** : libellés des intérêts et des bandes dans `messages/`, planche du catalogue.

**Réalisé** (ADR 0131). Septième pôle `frankness_concealment` (libellés ; un bloc ancien l'ajoute à son premier souvenir). Bloc `personality` : `interests` (trente clés, `src/core/psyche/interests.ts`, valeurs non nulles seulement) et facette `intimacy` (situation, pudeur ↔ liberté, engagement ↔ légèreté). Bloc « Régime » : `norms`, réglées par le MJ. À l'enregistrement d'un bloc `personality`, le serveur cherche la ville de la personne et écrit posture et valeur montrée (`facadeFor`, `withInterestFacades`). Hors MJ et hors auteur : valeurs montrées, sans sexualité ni intimité (`personalityForNonGm`). Le modèle reçoit dans la ligne du PNJ « aime : … ; déteste : … » (valeurs montrées) et, dans les secrets du MJ, ce qui est caché ou la posture prise ; la sexualité seulement si le réglage « Récit » permet les scènes intimes et que l'âge connu est d'au moins 18 ans. Écran : `CentresInteret` et `IntimiteChamps` dans l'éditeur, liste en lecture dans la vue publique, normes dans l'éditeur du Régime ; planche « Centres d'intérêt et intimité » (WikiVisuel).

**Écarts.** Les normes ne viennent pas encore de la faction au pouvoir (aucun lien ville → faction) : le MJ les règle. Changer les normes ne recalcule pas les habitants avant le prochain enregistrement de leur fiche. Pas encore codés : le goût qui baisse en se conformant, les créneaux clandestins et lieux cachés, les secrets servant de levier, les créneaux de routine ajoutés par une passion, l'attitude qui bouge quand une passion est partagée. L'orientation va dans `intimacy` avec V3.2-65. Planche du catalogue mise à jour dans le dépôt, pas encore republiée sur le canevas.

### ☑ V3.2-36 — Le questionnaire de psyché à la Ultima IV · `M` · sans modèle IA — **fait le 5 décembre (PR #119), banque validée par l'auteur**

**Modèle conseillé : Opus** pour la banque de dilemmes, **Sonnet** pour l'écran.

- Proposé au choix après la création d'un personnage joué ou d'un PNJ, et par un bouton « Passer le questionnaire » sur une fiche existante, avec aperçu avant d'écraser (décision 17).
- Une dizaine de dilemmes tirés d'une banque d'une trentaine (décision 18), chacun lié à deux pôles du tempérament ou des convictions (décision 15).
- Puis les aspirations (listes plus champ libre, décision 16), les centres d'intérêt, et une partie intimité facultative, affichée seulement si les romances sont actives.
- Le résultat se corrige à la main ; l'IA n'y répond jamais à la place de quelqu'un.

**Critères d'acceptation**
- [x] Un passage complet remplit les pôles, les convictions, trois aspirations et quelques intérêts. (`questionnaire.test.ts`)
- [x] La banque de dilemmes est relue par l'auteur avant fusion (5 décembre).
- [x] Planche du catalogue pour l'écran du questionnaire (Solo, « Questionnaire de psyché »).

**Sous-tâches Haiku** : libellés, planche du catalogue.

**Réalisé.** La banque de trente dilemmes et le calcul vivent dans `src/core/psyche/questionnaire.ts` : chaque réponse déplace deux pôles (tempérament ou convictions) d'un cran de 20, amorti comme un souvenir ; dix dilemmes tirés par le serveur à chaque passage, en couvrant le plus de pôles possible ; deux pôles prioritaires choisis d'après le résultat. Puis trois aspirations (propositions ou texte libre, une par horizon), trois passions et deux dégoûts au plus parmi les centres d'intérêt (la sexualité seulement avec les scènes intimes permises et un âge connu d'au moins 18 ans), l'intimité facultative (V3.2-40, V3.2-65), et un aperçu avant d'écraser. Écran `QuestionnairePsyche`, page `/m/[monde]/questionnaire/[fiche]` ; en solo, la création du personnage y mène avant l'ouverture (`?suite=ouverture`), et le bouton « Passer le questionnaire » du bloc Personnalité y mène pour une fiche existante. L'application (`applyQuestionnaire`) passe les pôles par le journal (un souvenir « Questionnaire de psyché », delta calculé pour atteindre la valeur malgré l'amortissement, `deltaToward`) et le reste par l'écriture du bloc ; un bloc absent est créé. L'IA n'y intervient jamais.

**Écarts.** L'archétype de routine n'est pas proposé à la fin pour un PNJ (V3.2-37 le déduit déjà du métier, et il se change sous le radar). La correction à la main se fait ensuite sur la fiche, pas dans l'aperçu.

### ☑ V3.2-133 — Le questionnaire à la création, dans tous les modes · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

**Modèle conseillé : Sonnet.** Demande de l'auteur (5 décembre) : le questionnaire de psyché est proposé à la création d'un personnage dans tous les modes (solo, MJ humain), passable par un bouton « Passer le questionnaire ».

**Critères d'acceptation**
- [x] La création d'un PJ (solo ou non) et la création par l'assistant du MJ mènent au questionnaire, puis à la suite propre à chaque mode (ouverture, onglet joueur, fiche). (`lib/questionnaire/suite.test.ts`)
- [x] « Passer le questionnaire » est un bouton visible à chaque étape et n'écrit rien.

**Réalisé.** Suite en liste fermée (`ouverture`, `joueur`, `fiche`, `lib/questionnaire/suite.ts`), jamais une adresse reçue telle quelle. Le bouton de la fiche qui lance le questionnaire devient « Faire le questionnaire » (« Passer » voulant dire sauter).

**Écarts.** Un PJ préparé par le MJ et réclamé dans le carrousel (V3.1-83) ne passe pas par le questionnaire : sa psyché vient du MJ et serait écrasée.

### ☑ V3.2-134 — La synthèse de la psyché et du caractère · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

**Modèle conseillé : Sonnet.** Demande de l'auteur : à la fin du questionnaire, un écran qui rassemble les blocs de psyché et de caractère pour une vue d'ensemble.

**Critères d'acceptation**
- [x] Après « Appliquer », un écran montre l'identité (espèce, classes, historique, pronoms), le tempérament et les convictions (radars et bandes nommées), les prioritaires, les aspirations, les centres d'intérêt et l'intimité, puis « Continuer » vers la suite. (`lib/ui/synthesePsyche.test.ts`)
- [x] Réservé à qui peut modifier la fiche (règle 5). Planche du catalogue (Solo, « Questionnaire de psyché »).

**Réalisé.** Page `/m/[monde]/questionnaire/[fiche]/synthese`, composant `SynthesePsyche` sans état, rendu côté serveur.

### ☑ V3.2-135 — Les questions d'intimité · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

**Modèle conseillé : Opus** pour la banque. Demande de l'auteur : des questions sur l'intimité pour l'orientation relationnelle, la libido, l'orientation sexuelle.

**Critères d'acceptation**
- [x] L'orientation (attirance, sentiments, façon de vivre le couple) et la situation se demandent directement ; pudeur, engagement et nudité vue (surprise ↔ habitude) en dilemmes à trois réponses, deux par axe tirés parmi trois ; la nudité personnelle (gêne ↔ aisance) en une paire toujours posée, nu·e parmi des personnes nues puis seule personne nue dans un espace mixte ; le désir en un dilemme tiré parmi deux, puis le manque de tendresse et de sexualité sur une échelle de 1 à 10. Les dilemmes portent sur des normes et la conduite d'autrui, pour qu'une réponse ait le même sens quel que soit le genre. (`intimacyQuestionnaire.test.ts`)
- [x] Le désir devient l'intérêt « sexualité » (pas de champ nouveau) ; ses questions ne sont posées que si la sexualité a lieu d'être.
- [x] La banque est relue par l'auteur avant fusion (5 décembre).

**Réalisé.** `src/core/psyche/intimacyQuestionnaire.ts` (cran de 35, amorti), écran `IntimiteQuestions`. Deux champs nouveaux dans la facette `intimacy` : `nudity_self` et `nudity_seen` (JSON, 0 par défaut, aucune migration), réglables à la main dans l'éditeur.

### ☑ V3.2-136 — Une réponse de compromis à chaque dilemme · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

**Modèle conseillé : Opus.** Choix de l'auteur (5 décembre) : trois réponses par dilemme, la troisième étant un compromis écrit qui marque d'autres traits, plutôt qu'une réponse neutre qui aplatirait les personnages.

**Critères d'acceptation**
- [x] Chaque dilemme a un compromis qui déplace deux pôles d'un cran, dont au moins un que les deux valeurs opposées ne touchent pas. (`questionnaire.test.ts`)
- [x] Le compromis s'affiche entre les deux valeurs.
- [x] Les trente compromis sont relus par l'auteur avant fusion (5 décembre).

### ☐ V3.2-137 — Le récit tient compte de l'intimité du personnage · `S` · sans modèle IA pour coder, avec pour vérifier

**Modèle conseillé : Opus** (contexte du narrateur). Idée de l'auteur (5 décembre) : la nudité vue (`nudity_seen`, surprise ↔ habitude) oriente le récit ; une personne habituée décrit sans s'arrêter, une personne surprise se trouble. De même pour la pudeur et la nudité personnelle.

- Le narrateur reçoit, pour le personnage joué, une ligne de consigne tirée des bandes nommées de la facette `intimacy` (jamais les nombres), seulement si le réglage « Récit » permet le contenu concerné.
- Pour les PNJ présents, la même chose dans les secrets du MJ (ADR 0117), comme l'orientation.

**Critères d'acceptation**
- [ ] La consigne apparaît dans le contexte du tour quand la facette est remplie, et pas autrement (test de `turnContext`).
- [ ] Vérifié à l'usage avec le modèle local.
