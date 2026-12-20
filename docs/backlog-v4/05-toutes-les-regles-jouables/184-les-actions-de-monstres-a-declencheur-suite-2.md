# ☑ V4-184 — Les actions de monstres à déclencheur, suite 2 : regards, réactions et actions bonus particulières, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-176 (13 décembre 2026), qui a joué le Moulinet du gnoll et de la hyène géante et Détourner l'attaque du chef gobelin. Reste ce que la couverture affiche encore « décrite » parmi les actions à déclencheur (`docs/couverture-srd.md`, brique `monster_action`).

**À faire.**
- **Lire d'abord** : `docs/adr/0171-engloutir-et-se-fractionner.md` (et son amendement V4-176), `src/core/rules/declencheursDeMonstre.ts`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/reactionsAuxEvenements.ts`.
- **Regards et cris à déclencheur** : Regard troublant (diable des chaînes), Cri (criard, `no_combat_effect`), Nuage d'encre (pieuvres), Regard effroyable (momie).
- **Réactions particulières** : Protection (gardien protecteur), Dévier le projectile (géant de pierre), Antennes réflexes (oxydeur), Poursuite (nalfeshnee).
- **Actions bonus particulières** : Piqué (rukh), Ramener (ettercap, enlaceur), Marche des arbres, Saut éthéré, Bulles, Disparition, Consumer la vie, Cri de guerre (géant du givre) ; les sauvegardes en action bonus (Gémissement, Regard pétrifiant, Cauchemar) au tour solo.
- **Sorts de renfort, la suite** (Bénédiction et Sanctuaire sont joués en solo depuis V4-176) : Invisibilité, Arme spirituelle, Restauration partielle, Dissipation de la magie ; Sanctuaire contre un sort du personnage, et sa durée d'une minute (la marque tient jusqu'à ce que le protégé attaque) ; la Bénédiction d'un PNJ sur le personnage (sa fiche ne lit pas la marque) ; ces renforts à la table.
- **Engloutir, la suite** : la grenouille et le crapaud géants (une action, sans sauvegarde), le kraken (des dégâts d'abord) ; un PNJ englouti qui fait régurgiter ; l'abri de l'engloutissement contre un sort du personnage en solo.
- **Le trajet d'un téléport** (il suit aujourd'hui le chemin à pied) ; **la taille d'une forme** (l'hybride de taille G d'un lycanthrope, les formes du vampire).
- **Les états à durée en tours** (« until the end of the cloaker's next turn ») : Gémissement, Regard effroyable ; l'immunité de 24 h après une réussite ; Effroi et Visage troublant à la table (en solo depuis V4-176), et leur fin d'office après 1 minute.
- **Limites de V4-176** : Détourner l'attaque à la table, contre un sort à jet d'attaque, contre l'attaque d'un allié du personnage, et quand le coup aurait raté (le moteur ne le joue que s'il touche, comme la Parade) ; l'abri de l'allié qui prend la place.

**Critères d'acceptation**
- [x] En solo, une pieuvre géante lâche son Nuage d'encre et s'éloigne, et un fanatique de secte fait paraître son Arme spirituelle.
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte (103 → 104, puis 105 sur 334 ; les deux pieuvres restent « décrites » par leurs traits Respiration aquatique et Compression).
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-176.

**Ce qui a été fait (13 décembre 2026, dans la PR 381 de V4-176).**
- **Nuage d'encre** (`nuageDEncreDe`, `nuageDEncreDeclenche`, `zoneDEncre` dans `declencheursDeMonstre.ts`) : au début du passage des PNJ, juste après le tour du personnage, la pieuvre géante blessée depuis son dernier tour (marque `subi:`), ou la pieuvre que le personnage serre de près, lâche son encre si elle est sous l'eau. « Sous l'eau » : le personnage y est (son souffle suivi, V4-110), ou la créature ne fait que ramper hors de l'eau (3 m au plus à pied, et nage). Sa réaction et son usage du jour sont dépensés. Sur le plan, un objet de sort « Nuage d'encre » posé à sa place porte la zone (Cube à Visibilité nulle, 10 rounds, clé `ink-cloud`), qu'elle quitte en nageant au plus loin du personnage (`stepAway`, `vitesseDeNage` dans `npcPlanMoves.ts`) ; sans plan, elle passe « loin ».
- **Arme spirituelle** (`renfortsPnj.ts` : `marqueDArmeSpirituelle`, `attaqueDArmeSpirituelle`, `cibleDArmeSpirituelle`) : en action bonus, le fanatique la lance (marque `arme_spirituelle:<lanceur>` sur sa ligne, tenue par sa concentration, un usage du jour) et elle frappe aussitôt (attaque de sort au corps à corps, 1d8 + son modificateur, force) ; tant qu'elle flotte, il la fait refrapper. Elle n'a pas de jeton : elle frappe l'ennemi debout le plus proche à 18 m du lanceur, le personnage d'abord. Concentré sur un sort lancé ce tour, il n'en lance pas un second.
- **Limites** : le Nuage d'encre ne provoque pas d'attaque d'opportunité en partant, et sans plan l'encre ne change rien à la vue ; l'arme spirituelle n'a pas de place sur le plan (ni abri depuis elle) et sa frappe n'ouvre pas de fenêtre de réaction au personnage.

**Ce qui a été fait, suite (13 décembre 2026, 4e tour de la PR 381).**
- **Les états « jusqu'au prochain tour » de la créature** : `npcSaveActionFromText` lit, avec l'option `tours`, un état « until the end (ou the start) of the <créature>'s next turn » (`jusquAuProchainTour`) et l'immunité d'une réussite (`immunite`). En solo, l'état est tenu par un effet dont `untilTurnEnd` suit le tour du PNJ (posé pendant son tour, il tombe à la fin du suivant) ; `finDuRoundSolo` envoie la fin du tour de chaque PNJ concerné. La réussite pose la marque `immunise:<capacité>:<créature>` sur la ligne de la cible, qui n'est plus visée de tout le combat.
- **Qui les joue** : la capacité bornée que le PNJ choisit comme action (Souffle aveuglant du méphite poussiéreux, Crachat aveuglant du babélien, Cri étourdissant du vrock) ; celle que sa multiattaque utilise en plus de ses attaques (`actionsUtiliseesParLaMultiattaque` : Regard effroyable de la momie et de la momie auguste) ; celle d'une action bonus sans borne (Gémissement du manteleur). Le relevé les compte (`capaciteJusquAuProchainTourJouee`). Monstres jouables : 105 sur 334.
- **Au passage** : les effets à durée en rounds qu'un PNJ a posés (le Nuage d'encre) se décomptent à chaque fin de round solo.
- **Reste** : ces états à la table.

**Ce qui a été fait, suite (13 décembre 2026, 5e tour de la PR 381).**
- **Regard troublant** du diable des chaînes (`regardDeDebutDeTourDe`) : juste avant le tour du personnage, à 9 m, sa réaction ; une sauvegarde de Sagesse sans fenêtre de réaction ; ratée, Effrayé jusqu'à la fin de son tour (l'effet tombe avec la fin du round qui suit) ; réussie, l'immunité.
- **Ramener** (`ramenerDe`) : l'ettercap, en action bonus au début de son tour, tire vers lui un ennemi entravé à 9 m (le moteur ne garde pas la source d'une entrave : il prend un ennemi entravé à portée, le personnage d'abord) ; l'enlaceur, dans sa multiattaque, tire tout ce qu'il empoigne (avant ses attaques s'il empoigne déjà, sinon après). Le déplacement forcé est celui de V4-147 (`pousseeDuPnj`, sens « attirer »).
- Le relevé ne compte plus ces trois actions « décrites » ; les monstres restent à 105 sur 334 (leurs traits manquent encore).
- **Limites** : la réaction du diable est datée du round en cours (elle paraît libre au tour suivant du personnage) ; l'entrave de l'ettercap n'a pas de source.

**Ce qui a été fait, suite (13 décembre 2026, 6e tour de la PR 381).**
- **Cri de guerre** du géant du givre (`criDeGuerreDe`, `cibleDuCri`) : en action bonus au début de son tour, sa recharge prête, des PV temporaires (dés du serveur) et l'avantage aux attaques (marque `cri_de_guerre:<géant>`, lue par `frapper`) sur lui, ou, s'il en a déjà, sur l'allié au contact qui n'en a pas ; la marque tombe au début de son tour suivant.
- **Nuage fétide** du dretch : « until the end of its next turn » se lit comme un état jusqu'au prochain tour (même tenue que le Regard effroyable). Sa clause « une action ou une action bonus, pas les deux, ni réaction » n'est pas jouée.
- Monstres jouables : 107 sur 334.

**Ce qui a été fait, suite (14 décembre 2026, 7e tour de la PR 381).**
- **Poursuite** du nalfeshnie (`poursuiteDe`, `poursuiteDeclenchee` ; `poursuitesContreLePj` dans `opportunite.ts`, appelée par le pas du personnage sur le plan dans `scenePlan.ts`) : le personnage finit son pas à 36 m au plus d'un nalfeshnie qui le voit, sa réaction libre, et pas déjà à 3 m de lui ; le nalfeshnie se téléporte (portée de son Téléport) sur une place libre qu'il voit, à 3 m au plus du personnage. Sa réaction est dépensée, les zones recalculées.
- **Ruée de bulles** de l'hippocampe et de l'hippocampe géant : le déplacement d'une action se lit aussi « While underwater, » (`underwater`), sur la Vitesse de nage (`swim`), « without provoking Opportunity Attacks » (`no_opportunity`) (`zCreatureMove`). En solo, sous l'eau seulement (même jugement que le Nuage d'encre, `milieuDe`), elle le mène au contact en action bonus, ou le désengage quand il fuit (`desengagementBonus`).
- **Après fusion** : réimporter les monstres (`npx tsx scripts/ingest-srd.ts --only=Monsters`) : le solo lit les briques écrites à l'import.
- **Limites** : la Poursuite ne suit que les pas du personnage sur le plan (pas ceux de ses alliés, ni sans plan) ; un PNJ nageur se déplace encore à sa Vitesse au sol dans son tour (seule la Ruée de bulles lit la nage). Dévier le projectile : voir le tour suivant.

**Ce qui a été fait, suite (14 décembre 2026, 8e tour de la PR 381).**
- **Dévier le projectile** du géant de pierre (`deviationDe`, `deviationDeclenchee` ; `devierLeProjectile` dans `opportunite.ts`, appelée par le jet de dégâts d'arme du personnage dans `turnIntent.ts`) : touché par un tir de son arme à distance dans un type dévié (contondant, perforant, tranchant), le géant, sa réaction libre et sa recharge prête, réduit les dégâts de 1d10 + 6 (dés du serveur) avant qu'ils s'appliquent. Réduits à 0, il renvoie la force du coup au tireur : sauvegarde de Dextérité DD 17 au d20 du serveur, ratée 1d10 + 6 force.
- **Les réactions bornées se rechargent** en solo : les usages d'un PNJ se lisent sur ses actions et ses réactions (`creatureResourcesFrom`) ; le d6 de la recharge se lance au début de son tour, et le Nuage d'encre compte enfin son « 1/jour ».
- **Les PNJ nageurs sous l'eau** se déplacent à leur Vitesse de nage quand elle passe leur Vitesse au sol (`vitesseDuMilieu` : approche, fuite, déplacements des actions légendaires, Renvoi).
- Monstres jouables : 108 sur 334.
- **Limites** : une arme de lancer (dague lancée) ne compte pas comme un tir (le moteur ne sait pas qu'elle a été lancée) ; seuls les dégâts de l'arme sont réduits, pas les dés ajoutés à part dans un autre type ; le renvoi vise toujours le tireur ; « sous l'eau » reste jugé comme pour le Nuage d'encre (le personnage sous l'eau met tout le monde sous l'eau).

**Ce qui a été fait, suite (14 décembre 2026, 9e tour de la PR 381).**
- **Arme de lancer** : un tir lu à la pose (`tirALaPose`, arme lancée comprise) marque la demande (`ranged_shot`, gardé par les dégâts chaînés) ; Dévier le projectile la lit, aussi sur le chemin du jet direct (dés du serveur d'un trait).
- **Sorts lancés « using the same spellcasting ability as Spellcasting »** : l'import passe l'incantation de la fiche aux actions bonus et aux réactions (`actionEntries`), le relevé aussi (`jeuDe`). Foulée brumeuse du mage, de l'archimage et du géant des nuages (action bonus de déplacement, V4-139) et Magie protectrice du mage, de l'archimage et de la liche (Bouclier en réaction, `reactionDeCa`) se jouent en solo. Un sort lancé sous une condition (« While on the Ethereal Plane ») ne se lit pas. Monstres jouables : 110 sur 334.
- **Après fusion** : `npx tsx scripts/ingest-srd.ts --only=Monsters` (les briques de l'import ; le solo les lit).
- **Limites** : Magie protectrice ne joue que Bouclier (pas Contresort) ; l'Invisibilité de l'oni est comptée comme celle du diablotin.

**Ce qui a été fait, suite (14 décembre 2026, 10e tour de la PR 381).**
- **Souffle répulsif** des dragons de bronze (`souffleRepulsifDe` ; `npcSaveActionFromText` lit, avec l'option `poussee`, « is pushed up to N feet straight away from … and has the Prone condition » en `pousse`) : en solo, quand le cône prend plus d'ennemis que d'alliés et qu'un ennemi pris est encore debout, le dragon le souffle à la place de sa dernière attaque (jeune, adulte, vénérable), ou de toute son action s'il prend au moins deux ennemis (dragonnet). Qui rate est À terre et repoussé (`pousseeDuPnj`). Sans l'option, la sauvegarde ne se lit toujours pas (la table n'a pas la poussée).
- **Limites** : si le personnage ouvre une réaction sur sa sauvegarde ratée, la poussée ne se joue pas à la reprise ; une pause pendant les attaques perd le souffle qui suit. Les autres souffles secondaires des dragons métalliques (Sommeil, Lenteur, Affaiblissement, Paralysie) attendent une brique d'état qui s'aggrave à la seconde sauvegarde ratée, et des restrictions (pas de réaction, Vitesse divisée, action ou action bonus) posées pour un tour.

**Ce qui a été fait, suite (14 décembre 2026, 11e tour de la PR 381).**
- **L'état qui s'aggrave** (`RepeatSave.escalate`, `aggraverLEffet` dans `durableEffects.ts`) : une sauvegarde refaite ratée change les états de l'effet (`conditions`) au lieu de le laisser durer ; il se secoue encore à chaque fin de tour (`repeat`) ou dure `rounds` rounds, et peut tomber aux dégâts subis (`endsOnDamage`). `rollRepeatSavesAtTurnEnd` (solo et table) réécrit l'effet et les états de la ligne ; le journal dit « raté, l'effet s'aggrave ». Les lignes d'avant se relisent sans changement.
- **Souffles de Sommeil** (dragons d'airain : Neutralisé, puis Inconscient 1 minute, réveillé par des dégâts) **et de Paralysie** (dragons d'argent : Neutralisé, puis Paralysé, sauvegarde refaite chaque tour, 1 minute au plus) : `souffleEnDeuxTempsDe`, joués comme le Souffle répulsif (à la place d'une attaque de la multiattaque, ou de l'action du dragonnet). La reprise d'une réaction du personnage garde l'aggravation (`sauvegardeDuPj.aggrave`). Monstres jouables : 114 sur 334.
- **Limites** : « une créature à 1,5 m le réveille par une action » n'est pas jouée ; Souffle de lenteur (cuivre) et Souffle affaiblissant (or) attendent des restrictions posées pour un tour (pas de réaction, Vitesse divisée, action ou action bonus) et un malus aux dégâts.

**Ce qui a été fait, suite (15 décembre 2026, 12e tour de la PR 381).**
- **Souffle de lenteur** (dragons de cuivre) **et Souffle affaiblissant** (dragons d'or) : `souffleQuiGeneDe` lit le cône, la sauvegarde et l'effet (`effetDeSouffleDuTexte`). Qui rate porte une marque (`ralenti_par_souffle`, `affaibli_par_souffle` : le dragon ne reprend pas qui l'a déjà) tenue par un effet qui dure (`effetDEtatsDuSort` accepte des modificateurs, des restrictions, une fin au prochain tour du porteur et un nombre de rounds). Lenteur : Vitesse divisée par deux, pas de réaction, action ou action bonus mais pas les deux, jusqu'à la fin de son prochain tour (la fin de round solo compte aussi ce que le personnage porte). Affaiblissement : désavantage aux sauvegardes et tests de Force, malus fixe aux dégâts, sauvegarde refaite à chaque fin de tour, 1 minute au plus. Joués comme les autres souffles secondaires (à la place d'une attaque, ou de l'action du dragonnet). Monstres jouables : 116 sur 334.
- **Limites** : les PNJ qui portent ces effets ne lisent ni la Vitesse divisée ni les restrictions (le personnage, si) ; le malus aux dégâts est la valeur fixe de la fiche (pas de dé négatif) ; le désavantage aux attaques de Force n'est pas posé ; la Lenteur portée par le personnage tombe à la fin du round suivant, après le passage des PNJ, non pile à la fin de son tour.

**Ce qui a été fait, suite (15 décembre 2026, 13e tour de la PR 381).**
- **PNJ ralentis** par un Souffle de lenteur (marque `ralenti_par_souffle`, `estRalentiParSouffle`) : Vitesse divisée par deux à tous leurs pas (`vitesseDuPnj`), pas d'action bonus ce tour-là (ils gardent leur action), et pas de réaction (`peutReagir`, solo comme table).
- **Réveil au contact** : un sommeil qu'une action secoue (`reveilleParUneAction` : Inconscient tenu par un effet que des dégâts font tomber, Souffle de sommeil) ; en solo, un PNJ à portée d'un allié endormi le secoue de son action au lieu de se battre (l'effet prend fin, Inconscient avec lui). Un PNJ réveillé plus tôt dans le même passage joue son tour.
- **Limites** : le personnage ne peut pas encore secouer un compagnon endormi (pas de geste dans son tour solo) ; sans plan, un allié endormi est toujours tenu pour à portée ; l'Affaiblissement n'est pas lu sur les PNJ (malus aux dégâts et désavantage en Force).

**Ce qui a été fait, suite (15 décembre 2026, 14e tour de la PR 381).**
- **Le personnage secoue un compagnon endormi** (`reveilSolo`, lexique `REVEILLER_FR` : « je secoue Brann », « je réveille… ») : l'allié nommé, ou le seul endormi d'un sommeil qu'une action secoue ; à son contact sur le plan (sans plan, toujours). L'action se paie (refusée si ses états l'interdisent) ; l'effet prend fin, Inconscient avec lui.
- **PNJ affaiblis** par un Souffle affaiblissant (marque `affaibli_par_souffle`, `affaiblissementDuSouffle`) : désavantage à leurs attaques au corps à corps et à leurs sauvegardes de Force (capacités à sauvegarde : `resoudreSauvegardePnj` accepte `desavantage` ; touches à sauvegarde), malus aux dégâts de leur première ligne de dégâts (celui du souffle d'un dragon du combat, sinon 2).
- **Limites** : les tests de Force hors sauvegarde d'un PNJ (s'échapper d'une prise) et les attaques de Force du personnage ne prennent pas le désavantage ; le malus reste la valeur fixe de la fiche.

**Ce qui a été fait, suite (15 décembre 2026, 15e tour de la PR 381).**
- **Désavantage en Force de l'Affaiblissement, partout en solo** : `issueEnForceAffaiblie` (un test ou une sauvegarde de Force d'une ligne qui porte `affaibli_par_souffle`) dans le dégagement d'un PNJ empoigné (Athlétisme), la sauvegarde de la cible qu'un PNJ empoigne ou jette à terre, et celle du PNJ que le personnage empoigne (`lutteSolo`). Le personnage affaibli fait ses attaques d'arme basées sur la Force au désavantage (modificateur `attack.weapon.str` de l'effet, lu par `rollBonus` comme la Témérité), pas celles en Dextérité.
- **Limites** : la table ne joue pas ces souffles (la marque n'y est jamais posée) ; un test de Force d'un PNJ hors combat (`npcChecks`) ne lit pas la marque, qui n'existe qu'en combat.

**Ce qui a été fait, suite (15 décembre 2026, 16e tour de la PR 381).**
- **Engloutir de la grenouille et du crapaud géants** (`engloutissementDe` lit aussi l'action sans sauvegarde : `parAction`) : en solo, de son action, il engloutit ce qu'il empoigne, assez petit (P pour la grenouille, M pour le crapaud), sans sauvegarde. Ventre plein, il ne mord plus. Ses sucs rongent à la fin de son tour (à la fin du passage des PNJ, `sucsEnFinDeTour`) : le crapaud à chacun de ses tours ; la grenouille une seule fois, au tour d'après, puis recrache, À terre, ce qui a survécu. Mort, il libère ce qu'il avait englouti (comme le ver pourpre). Le relevé ne les comptait déjà pas « décrits » (leurs traits Amphibie et Bond sans élan restent).
- **Limites** : les sucs tombent à la fin du passage des PNJ, pas pile à la fin du tour de la créature ; un crapaud ventre plein qui n'a rien d'autre à faire prend l'action Esquiver.

**Ce qui a été fait, suite (16 décembre 2026, 17e tour de la PR 381).**
- **Engloutir du kraken** (`engloutissementDe` → `parLaMultiattaque` : l'action que sa multiattaque utilise, « uses Fling, Lightning Strike, or Swallow ») : en solo, après ses deux Tentacules (qui empoignent et entravent), s'il tient une proie, la sauvegarde de Dextérité ; ratée, il mord d'abord (dés du serveur), puis engloutit si elle est de taille G ou moins et encore en vie, quatre au plus. L'engloutie est Entravée, pas Aveuglée (`etatsDeLEngloutie(source, aveugle)`). Les sucs, la régurgitation sur 50 dégâts portés de l'intérieur et la sortie du cadavre suivent le chemin du ver pourpre.
- **Limites** : les sucs rongent au début du tour du kraken, non à celui de l'engloutie ; quand il engloutit, il ne joue ni Projection ni Frappe de foudre (la multiattaque n'en utilise qu'une) ; Projection reste non jouée.

**Ce qui a été fait, suite (16 décembre 2026, 18e tour de la PR 381).**
- **Projection du kraken** (`projectionDe`, une capacité que sa multiattaque utilise) : en solo, quand il n'engloutit pas (ventre plein, ou fiche sans Engloutir), il lance une proie qu'il empoigne, de taille G au plus, le personnage d'abord. La prise prend fin (`lacherLaPrise`, partagée avec l'engloutissement), la proie vole droit loin de lui (18 m, `pousseeDuPnj`), puis fait sa sauvegarde de Dextérité : ratée, les dégâts de la chute et À terre ; réussie, la moitié.
- **Limites** : la place d'arrivée est droit derrière la proie, pas choisie ; les créatures à l'arrivée ne font pas la sauvegarde.

**Ce qui a été fait, suite (16 décembre 2026, 19e tour de la PR 381).**
- **Antennes de l'oxydeur** (`antennesDe`, `objetVisParLesAntennes`, `corrosionApres`) : en solo, après sa Morsure, sa multiattaque les utilise deux fois sur le personnage à son contact. L'objet visé est de métal et non magique, porté ou tenu : l'armure d'abord, sinon une arme. La table du métal est un choix d'auteur, dans `data/srd/armes-et-armures-2024.json` (`enMetal`) ; le bouclier n'y est pas. Sur une sauvegarde de Dextérité ratée, la rouille s'écrit sur la ligne du sac (champ `corrosion`, un fait de jeu). La fiche la relit : −n à la CA de l'armure (`characterActions.ts`) et −n aux jets d'attaque de l'arme (`modificateurDeRouille`, « avec cette arme », sans la rendre magique). L'armure ramenée à CA 10 et l'arme à −5 quittent le sac. La CA de la ligne de combat est relue (`rouilleSolo.ts`).
- **Antennes réflexes** (`antennesReflexesDe`, `protectionEtAntennes.ts`) : quand le coup du personnage touche l'oxydeur au contact, celui-ci ronge l'arme qui l'a frappé (sinon l'armure) et sa réaction est dépensée. Le coup porte quand même.
- **Protection du gardien protecteur** (`protectionDe`, `porteurDeLAmulette`) : à l'entrée en combat, le porteur de l'amulette est l'allié que le wiki dit la posséder (« possède » vers le gardien), sinon l'allié le plus dangereux qui n'est pas une créature artificielle (choix d'auteur). Il reçoit la marque `amulette:<gardien>`. Quand le coup du personnage le touche à 1,5 m du gardien, le gardien réagit si le +5 fait rater le coup (comme la Parade). La marque `protege_par:` tient ensuite jusqu'au début de son tour.
- **Limites** :
  - Réparation ne retire pas encore la rouille.
  - Les Antennes ne visent que le personnage (le moteur ne tient pas l'équipement des PNJ). Détruire le métal n'est pas joué.
  - La Protection ne joue pas contre les coups d'un compagnon du personnage. Le personnage ne porte jamais l'amulette.
  - Le partage des dégâts de l'amulette (trait « Lié ») n'est pas joué.

**Ce qui a été fait, suite (16 décembre 2026, 20e tour de la PR 381).**
- **Piqué du rukh** (`piqueDe`, `vitesseDeVol`) : en solo, ses attaques faites, quand sa recharge est prête et qu'il empoigne une proie (le personnage d'abord), il s'élève avec elle en action bonus et la lâche. La prise prend fin. La proie tombe de la moitié de son vol, soit 18 m : il monte droit, choix d'auteur. Elle subit 1d6 par 3 m et tombe à terre (`degatsDeChute`). Le personnage qui tombe lentement (Feuille morte) n'a rien.
- **Saut éthéré de l'araignée de phase** (`sautEthereDe`, `sautEthere`, marque `sur_le_plan_ethere`) : une tactique fixe, choix d'auteur. Sur le plan matériel, elle mord puis s'efface dans le plan éthéré avec son action bonus encore libre. Au début de son tour suivant, elle reparaît pour mordre. Là-bas, ni elle ni ceux du plan matériel ne s'atteignent : l'abri total de l'engloutissement lit la marque, sur le plan du PNJ comme pour l'attaque du personnage. Monstres jouables : 117 sur 334.
- **Limites** :
  - Le rukh ne redescend pas (sa hauteur n'est pas tenue en solo).
  - La Chute ralentie du moine ne joue pas contre le Piqué.
  - L'araignée revient là où elle est partie, puis marche ; elle ne se déplace pas dans l'éther.

**Ce qui a été fait, suite (17 décembre 2026, 21e tour de la PR 381).**
- **Consumer la vie du feu follet** (`consumerLaVieDe`) : en solo, son action bonus vise le personnage tombé à 0 PV, encore en vie, à son contact. Elle joue au début de son tour s'il est déjà tombé, sinon après ses attaques. Sur une sauvegarde de Constitution ratée, le personnage meurt : trois échecs aux jets contre la mort sont écrits sur son état de jeu. Le feu follet regagne alors 3d6 PV.
- **Disparition** (`disparitionDe`, marque `disparu`) : ses attaques faites, son action bonus encore libre, le feu follet devient Invisible. Sa prochaine attaque a l'avantage et le fait reparaître ; Consumer la vie aussi.
- **Foulée éthérée de l'horriflamme** (`fouleeEthereeDe`) : quand son moral lâche, il s'efface dans le plan éthéré au lieu de courir. C'est un téléport : pas d'attaque d'opportunité, et une prise sur lui ne le retient pas. Il quitte le combat.
- **Limites** :
  - Consumer la vie ne vise que le personnage : le moteur ne distingue pas un PNJ mort d'un PNJ tombé.
  - La Disparition n'est pas tenue par une concentration, donc les coups ne la rompent pas.
  - L'horriflamme part seule, sans les trois créatures consentantes (son cavalier), et ne revient pas.

**Ce qui a été fait, suite (17 décembre 2026, 22e tour de la PR 381).**
- **Cri du criard** (`criDe`, marque `hurle:<round>`) : au début du passage des PNJ, si le personnage s'est approché à 9 m (sur le plan ; sans plan, s'il n'est pas « loin »), le criard hurle avec sa réaction. Le cri s'entend à 90 m pendant une minute (10 rounds) ; le criard ne recommence qu'une fois la minute passée.
- **Marche des arbres de la dryade** (`marcheDesArbresDe`, `arbresDuPlan`, `marcheVersLaCible`) : en solo sur le plan, au début de son tour, la dryade passe d'un arbre à un autre en action bonus quand elle est au contact d'un arbre et pas au contact du personnage. Elle ressort à la place libre la plus proche de lui. C'est un téléport : pas d'attaque d'opportunité, pas de zone traversée. Choix d'auteur : tout arbre posé (« un arbre ») compte pour un grand arbre.
- **Limites** :
  - Le cri ne fait venir personne ; seul le récit l'entend. Le criard ne réagit pas à une source de lumière vive, seulement au personnage.
  - Sans plan, la dryade ne marche pas d'arbre en arbre.

**Ce qui a été fait, suite (17 décembre 2026, 23e tour de la PR 381).**
- **La pétrification en deux temps** (`npcSaveActionFromText` avec l'option `repetee`) : le Regard pétrifiant du basilic et de la méduse, le Souffle pétrifiant de la gorgone. Au premier échec, la cible est Entravée ; un effet qui dure refait la sauvegarde à la fin de son prochain tour. Réussie, l'effet tombe ; ratée, la cible est Pétrifiée à la place, sans plus de sauvegarde (`escalate`, comme les souffles de Sommeil et de Paralysie).
- **Le Regard en action bonus bornée** : une action bonus à Recharge qui tient un état entre dans les capacités d'action bonus (`capacitesBonus`). Elle n'est jouée que si sa recharge est prête, et son usage est dépensé. Elle ne remplace plus les attaques. Le basilic regarde, puis mord.
- **Le Souffle de la gorgone** passe par les capacités bornées, à la place de ses attaques. Ni le Souffle ni le Regard ne visent une créature déjà Entravée ou Pétrifiée par eux.
- **Limites** :
  - La méduse n'a pas de regard passif : seul son Regard en action bonus joue.

**Ce qui a été fait, suite (17 décembre 2026, 24e tour de la PR 381).**
- **Morsure pétrifiante de la cocatrice** (`petrificationALaTouche`) : quand la morsure touche une créature, la cible fait la sauvegarde de Constitution. Ratée, elle est Entravée ; l'effet refait la sauvegarde à la fin de son prochain tour. Ratée encore, elle est Pétrifiée pour 24 heures (14 400 rounds). Une cible déjà Entravée ou Pétrifiée, ou immunisée, ne refait pas de sauvegarde.
- **Le reflet** (champ `reflet` lu dans le Regard pétrifiant) : le basilic ou la méduse qui se voit dans un miroir de sa zone fait aussi la sauvegarde. Le miroir est soit posé sur le plan (meuble « miroir », pas brisé, son centre dans le cône ; `miroirsDuPlan`), soit tenu par le personnage pris dans le cône (un miroir équipé de son sac). Choix d'auteur : tenir le miroir, c'est le brandir.
- **Limites** :
  - Un PNJ allié qui porte un miroir ne le renvoie pas : seul le sac du personnage est lu.
  - Le personnage ne peut pas détourner le regard pour l'éviter (le SRD 2024 n'a pas cette règle).

**Ce qui a été fait, suite (17 décembre 2026, 25e tour de la PR 381).**
- **Tentacules paralysants du chtuul** : dans sa multiattaque, après ses Pinces, il vise seulement la créature qu'il empoigne (`surSaProie`). Sur une sauvegarde de Constitution ratée, elle est Empoisonnée et Paralysée (`etatsLies`, « While Poisoned, the target has the Paralyzed condition »). L'effet refait la sauvegarde à la fin de chacun de ses tours et tombe au plus tard après une minute (`rounds` : 10, lu dans « After 1 minute, it succeeds automatically »). L'Effroi du quasit gagne aussi cette minute.
- **Chant envoûtant de la harpie** (`chantEnvoutantDe`, marque `attire_par:<harpie>`) : c'est son action tant qu'elle ne se concentre pas déjà dessus. Il prend les Humanoïdes et les Géants ennemis dans 90 m ; le personnage compte pour un Humanoïde, comme toutes les espèces du SRD 2024. Le Chant ne prend ni les immunisés ni ceux qu'une autre harpie envoûte déjà. Ratée, la cible est Charmée et Neutralisée ; l'effet tient par la concentration de la harpie et refait la sauvegarde à la fin de chacun de ses tours. Réussie, la cible est immunisée pour 24 heures.
- **L'envoûté marche vers elle**, de toute sa Vitesse, jusqu'à son contact. Choix d'auteur : ce pas est joué au début du tour de la harpie, puisque le personnage Neutralisé ne joue pas son tour.
- **Limites** :
  - L'envoûté ne refait pas la sauvegarde quand une autre source le blesse, ni avant d'entrer dans un terrain qui blesse.
  - Le pas vers la harpie ne provoque pas d'attaques d'opportunité.

**Ce qui a été fait, suite (17 décembre 2026, 26e tour de la PR 381).**
- **Aura de ténèbres de la mante obscure** (`auraDeTenebresDe`, `zoneDAuraDeTenebres`) : c'est son action (1/jour) quand un ennemi debout est à 4,5 m d'elle et qu'elle ne se concentre sur rien. Une zone qui dure, ancrée sur elle, la suit avec des Ténèbres magiques (`scene.darkness: magical`). La perception par les zones la lit déjà : la vision dans le noir n'y perce pas. L'aura est tenue par sa concentration, 100 rounds au plus.
- **Rugissements du sphinx valeureux** (`rugissementsDe`) : chaque usage de « Roar (3/Day) » joue le rugissement suivant ; le nombre d'usages dépensés dit lequel.
  - Le premier effraie pendant une minute, sans sauvegarde refaite : l'effet tient 10 rounds (`rounds` sans `repetee`).
  - Le deuxième paralyse, avec une sauvegarde refaite, une minute au plus.
  - Le troisième inflige des dégâts de tonnerre et fait tomber à terre.
- **« each enemy »** (`ennemisSeulement`) : les alliés pris dans la zone ne sont plus visés.
- **Limites** :
  - Sans plan, l'émanation de 150 m ne prend que la cible et les ennemis au contact, comme toute zone sans positions.
  - La mante obscure ne se laisse pas tomber du plafond (Faux-semblant) avant son aura.

**Ce qui a été fait, suite (17 décembre 2026, 27e tour de la PR 381).**
- **Origine draconique du demi-dragon** (`typeDOrigineDraconique`, `avecOrigineDraconique`) : le type de dégâts est celui que ses résistances nomment sur la fiche du wiki (acide, froid, feu, foudre ou poison). À défaut, c'est le feu (choix d'auteur). En solo, « damage of the type chosen for the Draconic Origin trait » se relit en dégâts de ce type : sa Griffe porte ses dégâts en plus, et son Souffle (Recharge 5-6) passe par les capacités bornées.
- **Vue du cœur de l'esprit follet** (`vueDuCoeurDe`, marque `coeur_lu:<esprit>`) : c'est son action, une fois par cœur, sur un ennemi debout à son contact (le personnage d'abord). La cible fait une sauvegarde de Charisme ; les Célestes, Fiélons et Morts-vivants la ratent d'office. Ratée, le journal dit que l'esprit follet connaît désormais ses émotions et son alignement.
- **Limites** :
  - À la table, le texte « du type choisi » reste au MJ.
  - Ce que l'esprit follet apprend n'entre pas dans ce que les PNJ savent du personnage ; seul le récit le porte.

**Ce qui a été fait, suite (17 décembre 2026, 28e tour de la PR 381).**
- **Animation des arbres du sylvanien** (`animationDesArbresDe`, `arbresAAnimer`, marque `arbre_anime:<sylvanien>`) : c'est son action (1/jour), sur le plan. Jusqu'à deux arbres posés à 18 m, les plus proches de ses ennemis, deviennent des lignes de combat de sa fiche : mêmes PV maximum, même CA, même camp. Chacun entre à une place libre au pied de son arbre, au même rang d'initiative, et joue juste après lui dès ce round. Un arbre animé n'anime pas d'arbres.
- **Limites** :
  - Sans plan, le sylvanien n'anime rien.
  - Les arbres ne s'arrêtent pas quand le sylvanien meurt ou s'éloigne de plus de 36 m. Ils gardent son Intelligence et son Charisme. Le meuble « arbre » reste sur le plan.
  - **Création de spectre (âme-en-peine), non faite** : un spectre n'est pas une ligne de la même fiche. Il faudrait une ligne de combat tirée d'une fiche du SRD sans entité du wiki, que le tour solo ne sait pas encore jouer. C'est à ouvrir en ticket à part, avec les autres créatures qui en appellent d'autres.

**Ce qui a été fait, suite (17 décembre 2026, 29e tour de la PR 381).**
- **Cauchemar de l'incube** (`cauchemarDe`, `issueDuCauchemar`) : c'est son action bonus (Recharge 6), sur un ennemi debout et éveillé à 18 m (sans plan, toujours à portée). Il vise d'abord celui qui a 20 PV ou moins, puis le personnage. La cible fait une sauvegarde de Sagesse. Ratée :
  - à 20 PV ou moins, elle s'endort une heure : Inconscient, tenu par un effet de 600 rounds qui tombe aux premiers dégâts (`finSurDegats` dans `effetDEtatsDuSort`). Une créature à son contact peut la secouer par une action, comme pour le Souffle de sommeil (`reveilleParUneAction`) ;
  - au-delà, elle subit 4d8 dégâts psychiques (le personnage peut y réagir).
- **Élan d'ingéniosité du sphinx merveilleux** (`elanDIngeniositeDe`, service `elanDIngeniosite.ts`) : c'est sa réaction (2/jour). Contre un sort du personnage, il ajoute 2 à la sauvegarde ratée d'une créature de son camp à 9 m, ou à la sienne. L'exécuteur des effets le décide (`ingenuity` sur l'acteur, comme la Résistance légendaire) ; sa réaction et un usage sont alors dépensés.
  - Choix d'auteur : il ne le souffle que si les 2 points changent l'issue, et une fois par round (sa seule réaction).
- **Limites** :
  - L'Élan ne joue pas encore sur les sauvegardes refaites en fin de tour, sur les sauvegardes contre les capacités des compagnons, ni sur les tests de caractéristique (s'échapper d'une empoignade, etc.).
  - À la table, l'Élan reste au MJ.
  - Le Cauchemar ne tient pas compte de la vue (« can see ») : une cible invisible peut être visée.

**Ce qui a été fait, suite (17 décembre 2026, 30e tour de la PR 381).**
- **Genre de la monture d'outre-monde** (`genreDeMonture`) : la phrase du lancer d'Appel de destrier le nomme (« monture fiélonne », « féerique », « céleste ») ; aucun nommé, elle est céleste (choix d'auteur, le fait le dit). Seules les actions bonus de son genre sont gardées (`actionsBonusDeMonture`), chiffrées au lancer et rangées sur la scène (`ConvoqueEnScene.bonus`).
- **Au tour de la monture**, avant son action, une action bonus, une fois jusqu'à un Repos long (son usage sur sa ligne) :
  - **Contact guérisseur** (céleste) : sur l'allié à son contact tombé à la moitié de ses PV ou moins, son maître d'abord ; il récupère 2d8 + le niveau du sort.
  - **Regard fiélon** (fiélon) : sur sa cible ordonnée, sinon l'ennemi le plus proche, à 18 m et pas encore effrayé. La cible fait une sauvegarde de Sagesse contre le DD des sorts du maître ; ratée, elle est Effrayée jusqu'à la fin du prochain tour du maître (`finDuProchainTourDe` dans `effetDEtatsDuSort`).
- **Limites** :
  - Le type de dégâts du Coup d'outre-monde ne suit pas encore le genre.
  - Le Lien vital (les soins partagés avec la monture) n'est pas joué.
  - À la table, ces actions restent au MJ.

**Ce qui a été fait, suite (17 décembre 2026, 31e tour de la PR 381).**
- **Destruction de métal de l'oxydeur** (`destructionDeMetalDe`, `metauxDuPlan`, `metalARonger`) : c'est son action, sur le plan, quand aucun ennemi n'est à son contact. Il ronge le meuble de métal à sa portée qui le sépare de l'ennemi le plus proche (une grille, une herse, des barreaux, une cage, ce qui est « en fer » ou « de métal »). Le meuble devient brisé par une retouche `break` du plan de la pièce : un passage, à double coût. Choix d'auteur : le nom du meuble dit s'il est de métal, et un cube de 30 cm suffit à ouvrir le passage.
- **Coup d'outre-monde selon le genre** (`typeDeDegatsDuGenre`) : la monture céleste frappe radiant, la fée psychique, la fiélonne nécrotique.
- **Limites** :
  - Sans plan, l'oxydeur ne ronge rien.
  - Les objets posés au sol (une arme lâchée, des chausse-trappes) ne sont pas rongés.

**Ce qui a été fait, suite (17 décembre 2026, 32e tour de la PR 381).**
- **Domination de l'esprit de l'aboleth** (`dominationDeLEspritDe`, `effetDeDomination`) : sa multiattaque l'utilise après ses Tentacules tant qu'un usage reste (2/jour). Elle vise un ennemi debout à 9 m, pas encore Charmé ni sous un ordre imposé : sa cible du tour d'abord, puis le personnage. La cible fait une sauvegarde de Sagesse DD 16. Ratée, un seul effet la tient :
  - Charmée, elle suit l'ordre « Sers » : elle se bat pour le camp de l'aboleth (le personnage voit le bandeau de conduite, comme sous Domination de personne) ;
  - elle refait la sauvegarde chaque fois qu'elle subit des dégâts ;
  - l'effet finit quand l'aboleth tombe (`endsOn: dies` de la source). Au passage des PNJ qui suit, une source à 0 PV ou sortie du combat fait tomber ces effets (`finissentALaMortDe`).
- **Limites** :
  - Pas de fenêtre de réaction du personnage sur cette sauvegarde (Contre-charme, Indomptable).
  - Le contrôle n'a pas de limite de 18 m, et la sauvegarde ne se refait pas toutes les 24 heures loin de l'aboleth.
  - Dévorer les souvenirs n'est pas encore cité par cette multiattaque (« uses either … or … if available »).

**Ce qui a été fait, suite (18 décembre 2026, 33e tour de la PR 381).**
- **Dévorer les souvenirs de l'aboleth** : la multiattaque qui cite « either … or … » garde les deux noms (`actionsUtiliseesParLaMultiattaque`). Quand la Domination n'a plus d'usage, l'aboleth dévore les souvenirs. La cible est une créature à 9 m qu'il tient Charmée ou Empoignée (`proies` de l'action de sauvegarde, lu dans « one creature within N feet that is Charmed or Grappled by the X »), de n'importe quel camp, le personnage d'abord.
- **Réaction du personnage sur la sauvegarde de Domination** : quand le personnage est visé, la fenêtre de sauvegarde s'ouvre comme pour les autres sauvegardes (Indomptable, Élan, etc.). Le passage se met en pause (`sauvegardeDuPj.domination`). À la reprise, une sauvegarde réussie laisse l'esprit libre ; ratée, la Domination est posée (`poserLaDomination`).
- **Limites** :
  - Le contrôle n'a pas de limite de 18 m, et la sauvegarde ne se refait pas toutes les 24 heures loin de l'aboleth.

**Ce qui a été fait, suite (18 décembre 2026, 34e tour de la PR 381).**
- **Métamorphose des fiélons** (`metamorphoseDe`, `formeDEnvol`, `vitessesDeLaForme`) : formes animales avec leurs vitesses (diablotin : rat, corbeau, araignée ; quasit : chauve-souris, mille-pattes, crapaud), forme humanoïde (succube, guenaude nocturne, oni). En solo, quand son moral lâche, le fiélon fuit dans la forme qui vole le mieux : le diablotin en corbeau (vol 18 m), le quasit en chauve-souris. La succube déguisée reprend sa vraie forme et ses ailes. Cela coûte son action, ou son action bonus si la fiche le dit. La forme tenue est une marque `forme:<nom>` sur sa ligne.
- **Hantise cauchemardesque de la guenaude nocturne** (`hantiseDe`, `issueDeLaHantise`, service `hantiseCauchemardesque.ts`) : une guenaude ennemie qui fuit un combat vivante s'inscrit dans la scène (`hantises`, par personnage). Tombée plus tard, elle en sort.
  - Au repos long entier du personnage, elle lance Rêve, une fois par jour. Sous Protection contre le mal et le bien, le sort échoue.
  - Sinon, le personnage fait une sauvegarde de Sagesse contre le DD de ses sorts (dés du serveur). Ratée, le repos ne donne aucun bénéfice et il subit 3d6 dégâts psychiques au réveil.
- **Limites** :
  - Le déguisement hors combat n'est pas joué : un fiélon qui se fait passer pour un humanoïde dans le wiki et les Présents, et la façon dont le personnage le perce, demandent une décision de l'auteur (modèle de connaissance).
  - En combat, la forme ne change que la fuite : pas de vitesse de forme dans les autres pas, pas de retour à la vraie forme au contact.
  - La baisse du maximum de points de vie (Hantise, Baiser drainant) n'est pas modélisée : il n'existe pas de réduction durable du maximum dans le moteur.
  - Une victime tuée par la Hantise ne voit pas son âme enfermée dans le sac (pas de blocage de la résurrection). Le sac à âmes n'est pas un objet qu'on peut détruire. Le Cercle magique n'arrête pas encore la Hantise.

**Ce qui a été fait, suite (20 décembre 2026, nouvelle PR après la 381).**
- **Formes des lycanthropes et du vampire** (`formesDeMonstre.ts`) : les noms « (Hybrid Form Only) », « (Bat or Vampire Form Only) » se lisent (`nomSansForme`, `utilisableDansLaForme`), si bien que leurs multiattaques se jouent. Un lycanthrope (`lycanthropieDe`) prend sa forme hybride à son premier tour (action bonus), avec sa taille (marques `forme:hybrid` et `taille:large`) ; seules les attaques de la forme tenue se jouent. Le vampire fuit en chauve-souris ou en brume (`metamorphoseDe` lit les tailles, « cloud of », « Fly Speed », « [hover] »).
- **Hydre** (`tetesMultiples.ts`) : la marque `tetes:<vivantes>:<mortes>:<repère>` ; une tête meurt quand elle perd 25 PV ou plus en un tour, deux repoussent à la fin de son tour (sauf dégâts de feu), avec 10 PV chacune ; sa multiattaque fait une Morsure par tête vivante.
- **Esprit draconique** : la multiattaque « equal to half the spell's level » est lue (le relevé ne la compte plus « décrite »).
- **Baisse du maximum de PV** (`drainDuMaximum.ts`) : Drain de vie (âme-en-peine, spectre, nécrophage), Morsure du vampire (part nécrotique, il regagne autant), Baiser drainant, Coup du golem d'argile, Hantise cauchemardesque. Sur le personnage, un effet qui dure (`hp.max`, jusqu'au repos long) ; sur un PNJ, sa ligne. Un maximum à 0 tue.
- **Création de spectre** (`creationDeSpectre.ts`) : l'âme-en-peine lève l'esprit d'un humanoïde mort depuis au plus 1 minute, à 3 m (fiche « specter » du ruleset de la partie), qui joue juste après elle, ses attaques drainant aussi ; 7 au plus.
- **À la table**, les états qui durent d'une capacité de monstre (`tenueDeSauvegarde.ts`, `monstresALaTable.ts`) : Effroi et Visage troublant (sauvegarde refaite en fin de tour, une minute au plus), Regard effroyable et Gémissement (jusqu'à la fin du prochain tour du monstre), tenus par un effet qui dure, aussi sur la demande faite au PJ joué par une personne (`hold`). Une réussite immunise (`immunise:<capacité>:<ligne>`), et la cible immunisée n'est plus visée. Les deux dégâts typés (Morsure du vampire) se partagent chacun contre sa défense.
- **Sanctuaire d'un PNJ** : un sort de dégâts du personnage qui vise le protégé (pas une zone) demande d'abord la sauvegarde de Sagesse ; ratée, le sort est perdu, son emplacement avec. La marque porte son round de pose et tombe au bout d'une minute.
- **Engloutissement** : une créature engloutie (ou sur le plan éthéré) ne se vise pas d'un sort du personnage (`murQuiArreteLeSortSolo`) ; un PNJ englouti (allié du personnage) qui blesse de 30 ou plus pendant son tour fait régurgiter.
- **Fuite brumeuse du vampire** : tombé à 0 PV, il se fait brume et quitte le combat.
- Monstres jouables : 128 sur 334 ; les actions « décrites » passent de 11 à 1 (la Métamorphose du mimique).
- **Après fusion** : `npx tsx scripts/ingest-srd.ts --only=Monsters`.
- **Limites qui demandent l'auteur** :
  - Le déguisement hors combat (mimique, fiélons) : ce que le personnage voit d'une créature déguisée, et comment il la perce (modèle de connaissance).
  - La malédiction du lycanthrope sur une Morsure : ce que devient un personnage maudit.
  - Détourner l'attaque à la table : une fenêtre à dessiner.
- **Comblé ensuite, le même jour** :
  - **Têtes réactives** de l'hydre (`reactionDOpportunite`, clé `tetes_reactives` de `turn_usage.once`) : une attaque d'opportunité de plus par tête vivante au-delà de la première, chaque round.
  - **Renforts des PNJ** : Restauration partielle (l'état le plus grave d'un allié au contact : Paralysé, Aveuglé, Empoisonné, Assourdi) et Dissipation de la magie (les effets de sorts du camp adverse sur l'allié le plus gêné, à 36 m). L'Invisibilité sur soi était déjà jouée.
  - **Bénédiction d'un PNJ allié sur le personnage** : des modificateurs de fiche (+1d4 aux attaques et sauvegardes), tenus par la concentration du lanceur.
  - **Trajet du téléport** : un PNJ qui se téléporte en action bonus marche sa Vitesse, puis saute en ligne droite vers une place libre qu'il voit (`arriveeDansLaPiece`), par-dessus ce qu'on ne traverse pas à pied.
  - **Détourner l'attaque contre un sort à jet d'attaque** du personnage : l'allié prend la place, le jet est relu contre sa CA, les dégâts vont à lui.
- **Reste, une brique à part** : les réactions d'un PNJ contre l'attaque d'un autre PNJ (Parade, Détourner l'attaque contre un allié du personnage) ; le tour solo ne joue aujourd'hui ces réactions que contre le personnage. Le chef gobelin ne détourne pas un coup qui le manque : c'est voulu, il n'exposerait pas un allié pour rien.
- Dissipation de la magie traite chaque effet comme un sort de niveau 3 ou moins (pas de test de caractéristique au-delà). Le vampire n'est pas empêché de fuir en brume au soleil ou sur l'eau courante.

**Les trois limites tranchées** (Gab, « Compléter d'abord », 20 décembre 2026 ; ses trois choix sur cartes, tous recommandés) :
- **Malédiction du lycanthrope** (`maledictionDuLycanthrope.ts`) : la Morsure (ours-garou, sanglier-garou, rat-garou, tigre-garou, loup-garou) impose au personnage sa sauvegarde de Constitution ; ratée, un effet qui dure sans fin, étiqueté `curse` (Délivrance des malédictions le lève) ; réussie, une immunité contre ce lycanthrope (marque `immunise:lycanthropie:<sorte>:<ligne>`). Maudit et tombé à 0 PV pendant le tour des PNJ, il devient lycanthrope à 10 PV sous la coupe du MJ : en solo, sa partie s'arrête comme après une mort (trois échecs, ADR 0123), la relève peut suivre (ADR 0130).
- **Déguisement hors combat** (`deguisements.ts`, choix : le déguisement vu, les passifs le percent) : la mimique de la pièce (V4-196) est percée sans chercher par la Perception passive contre son DD ; un métamorphe en forme humanoïde (doppelganger, guenaude nocturne, oni, succube, incube), tenu hors combat sous sa forme d'emprunt, est percé par l'Intuition passive contre 10 + sa Tromperie (le SRD ne donne pas de DD, choix du moteur), une fois par pièce, sinon par un test d'Intuition sur lui. La facette `nature` garde ce qui est percé.
- **Détourner l'attaque à la table** (esquisse A, `/mnt/project-files/detourner-l-attaque/esquisses.html`) : touché par l'attaque d'un PJ, le chef gobelin ajoute à la fenêtre de réaction une ligne par allié qui peut prendre sa place (`lignesDeDetour`, sans CA ni PV) ; le MJ en choisit une (sa réaction et les places sont jouées à sa réponse, `echangerPourLeDetournement`), et la reprise vise l'allié, le jet relu contre sa CA.
- Restent : la malédiction à la table (la sauvegarde y passe par la demande au PJ, sans effet posé) et un lycanthrope qui maudit un PNJ.

**Fait** : PR 427 fusionnée le 20 décembre 2026 sur la carte de Gab ; Monstres réimportés. La suite va dans [V4-224](224-les-reactions-de-pnj-entre-eux.md).
