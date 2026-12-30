# ☐ V4-291 — Concevoir les donjons profonds : étages, salles tirées à la demande, énigmes, trésors, réglables par monde · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Question de l'auteur (30 décembre) : simule-t-on bien les donjons, mécanique centrale de D&D ? Des lieux abandonnés, dangereux, à trésors cachés et à énigmes, avec des étages qu'on descend. Faut-il des réglages ? Contrôle fait : on a le **lieu d'aventure**, pas encore le **donjon**. Une fois le ticket fait, une spec dit comment un lieu devient profond, et comment on le règle.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). V4-43 (`history/lieuxAventure.ts`, `pagesDesLieux.ts`, spec §19) : neuf genres de lieux (ville morte, tombeau, forteresse, lazaret, mine, temple, village, camp, antre), un ou deux par région, chacun né d'un fait de l'histoire, avec bâtisseurs, inscriptions, restes, occupants, **une liste courte et fixe de pièces par genre**, un piège, des artefacts ; on en entend parler, on y va, on y entre, on fouille, on prend. Les menaces et repaires (V4-240), les puissances et leurs antres (V4-42), les artefacts situés (V4-51). Les pièges : remarquer, désamorcer, subir (V4-96). Les passages dissimulés et leur DD (V3.2-81). Le plan d'un espace à la demande, la lumière, les murs, le terrain (ADR 0130, V3.2-122 à 132, V4-208 à 210). Le combat, les rencontres à la mesure du personnage (V3.2-227), le budget de rencontre du SRD. Manquent : les **étages**, un lieu plus grand que quelques pièces, les **énigmes** (le seul fichier qui en parle est un générateur de taverne), le repeuplement, et le fait qu'une créature qu'on a fuie ne garde pas le lieu.

**À concevoir.**
- **La profondeur.** Un lieu a un à plusieurs niveaux selon son genre et son histoire (une mine exploitée trois siècles descend loin ; un camp n'a pas d'étage). Chaque niveau est un petit graphe de salles **tiré à graine fixe quand on y entre**, jamais avant ; seul ce que le personnage a changé est gardé (porte forcée, coffre vidé, occupant tué). C'est la règle des « marches » de la carte (audit de la carte, V5-10 : Lieu puis Pièce) : s'y accorder, pour que le donjon soit une marche comme les autres.
- **Bâtir une salle.** Des petits bâtisseurs par genre (la méthode de Caves of Qud et des roguelikes) : couloir, salle de garde, réserve, chapelle, puits, effondrement, galerie noyée. Ce qu'on y trouve se déduit de qui a bâti, de pourquoi le lieu est tombé, et de qui s'y est installé depuis.
- **Le danger suit la profondeur et l'histoire**, borné par le budget de rencontre des règles. Le premier niveau est ce qui s'y est installé ; le fond est ce pour quoi le lieu a été scellé. Les occupants forment une petite écologie : qui mange qui, qui sert qui, qui s'évite ; on peut parler, payer, tromper, pas seulement tuer.
- **Les énigmes, sans IA pour juge.** Un catalogue fermé de mécanismes que le moteur sait vérifier : clé et serrure, leviers dans un ordre, poids sur une dalle, symboles à assortir, reflets et lumières (la lumière est déjà simulée), eau à faire monter ou baisser, mot de passe. L'indice est un **fait du monde** : une inscription dans la langue des bâtisseurs, un récit de conteur, la date d'un sacre, le nom d'un mort. Qui connaît l'histoire du lieu résout l'énigme ; un jet d'Investigation ou d'Histoire donne un indice de plus, jamais la réponse d'office. Une porte a toujours un autre chemin, plus coûteux.
- **Les trésors.** Par les règles (tables de trésor du SRD par tranche), placés là où l'histoire les met : la paie d'une garnison, le mobilier d'un tombeau, la cache d'une bande. Les trésors cachés passent par les passages dissimulés ; les artefacts sont ceux de V4-51, pas d'autres.
- **Le temps.** Un lieu vidé se repeuple ou non selon ce qui rôde alentour (V4-240) ; un lieu scellé le reste ; d'autres compagnies y descendent (V4-290) et on trouve leurs traces, leurs morts, parfois leurs survivants. Une créature fuie garde le lieu et s'en souvient.
- **Descendre et remonter.** Le repos dans un lieu hostile, la lumière et les vivres qui s'épuisent, le poids du butin, la carte qu'on dessine (le brouillard de guerre existe), fuir, se perdre.
- **Le grand donjon.** Un lieu très profond, à dizaines d'étages, dont une ville entière vit (la guilde, les marchands, les rangs calés sur l'étage atteint) : possible comme **lieu rare né d'une cause** (une puissance, une source de magie, un dieu), jamais par défaut. Dire ce qui le rend plausible et ce qu'il coûte.
- **Les réglages du monde.** Recommandés : la **fréquence** des lieux profonds (rares, ordinaires, nombreux) ; la **profondeur** la plus grande ; le **grand donjon** (aucun, un par monde, plusieurs) ; la **létalité** (les rencontres restent à la mesure du personnage, ou le monde ne s'adapte pas et il faut savoir fuir) ; la part des **énigmes** ; le **repeuplement**. Chacun a une valeur par défaut qui donne le monde d'aujourd'hui.
- **Le poids.** Un niveau se tire en millisecondes et tient en quelques kilo-octets d'écarts ; rien n'existe tant qu'on n'y est pas entré.

**Jeux à lire.** Dwarf Fortress (forteresses tombées, leur histoire lisible sur les murs) et Caves of Qud (bâtisseurs de salles, ruines historiques) pour la méthode ; NetHack, Brogue et Caves of Qud pour l'écologie et les étages ; Darkest Dungeon pour la lumière et l'usure ; les « donjons à cinq salles » et l'école des vieux modules pour la structure ; Legend of Grimrock et The Witness pour des énigmes qu'une machine vérifie.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). L'inventaire d'abord. Tout naît de l'histoire du monde, avec une cause au journal. L'IA ne décide rien : quêtes, rangs, salles et énigmes sont des données que le moteur tire, vérifie et arbitre (règles 8 et 9, ADR 0148). Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; tout se tire à graine fixe à la découverte. Une mécanique à l'écran prend une forme de `specs/grammaire-des-mecaniques.md` ; un écran nouveau passe par des esquisses. On s'inspire d'un genre, pas d'une œuvre : aucun nom, personnage ni lieu repris d'un animé ou d'un jeu.

**À rendre.** Une section de spec, les catalogues fermés, les réglages de création du monde, les esquisses des écrans, et le découpage du code en tickets (numéros libres à ce moment-là ; ce qui change l'histoire simulée attend le banc V4-262).

**Critères d'acceptation**
- [x] Un lieu d'aventure de V4-43 gagne des niveaux sans changer ce qu'il est déjà : même naissance, mêmes causes, mêmes artefacts.
- [x] Un niveau se tire à graine fixe à l'entrée, et seuls les écarts sont gardés ; la règle est celle des marches de la carte.
- [x] Le catalogue des énigmes est fermé, chaque mécanisme se vérifie sans IA, et chaque indice est un fait du monde.
- [x] Les réglages du monde ont chacun une valeur par défaut qui reproduit le comportement d'aujourd'hui.
- [x] Pièges, passages cachés, plans, lumière et budget de rencontre existants sont repris, pas doublés.

**Dépend de.** V4-43, V4-240 (faits). À lire avec V4-290 et, en V5, V5-10 (les marches de la carte).

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/histoire-du-monde.md` §32 : la profondeur déduite du genre et de l'histoire (un à six niveaux) ; un niveau, graphe de cinq à neuf salles tiré à graine fixe à l'entrée, seuls les écarts gardés ; la règle des paliers de V5-10 (un niveau est un Lieu, ses salles des Pièces), notée dans le ticket V5-10.
- Vingt bâtisseurs de salle, le contenu d'après trois questions, cinq rôles par niveau.
- Le danger (`mesuree`, la règle d'aujourd'hui, ou `monde`, avec des signes) ; le fond par genre ; une écologie à cinq rapports ; parler, payer, tromper.
- Huit mécanismes d'énigme vérifiés par le moteur, six sources d'indice qui sont des faits du monde, le jet qui donne un indice et jamais la réponse, cinq autres chemins.
- Les trésors placés par l'histoire ; le repeuplement, les traces des autres compagnies, la créature fuie ; descendre et remonter avec les règles existantes.
- Le grand donjon, rare et tenu par une puissance active ; six réglages sous trois préréglages ; trois esquisses (A recommandée : une réglette des niveaux).
- ADR 0210 (proposée). Le code : V4-356 à V4-360.
- **Sources.** Règles : SRD 5.2.1. Jeux et méthode des cinq salles : de mémoire. Nombres de niveaux, de salles, délais : choix maison.
- **Limites dites.** Rien n'est codé ni mesuré (temps de tirage d'un niveau : critère de V4-356). La présence de tables de trésor dans le ruleset reste à vérifier (V4-357). Le stockage des écarts peut demander un changement de schéma.
