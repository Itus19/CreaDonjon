# ☐ V4-184 — Les actions de monstres à déclencheur, suite 2 : regards, réactions et actions bonus particulières, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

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
