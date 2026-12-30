# ☑ V4-195 — Les briques qui manquent aux sorts de classe des niveaux 0 à 3 · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Déjà fait dans la PR de V4-194** (« Compléter d'abord ») : dé retiré du jet (Imprécation, Rapetissement, Rayon affaiblissant), voir l'invisible (Détection de l'invisibilité), Vitesse doublée (Hâte), une seule attaque (Lenteur), Modification d'apparence, Thaumaturgie ; puis dégâts réduits d'un dé (Résistance) et Souffle du dragon pour le lanceur ; puis Crosse des druides ; puis Stabilisation (effet `stabilize`) et Image miroir (répliques contre les attaques des PNJ en solo) ; puis Clignotement et Coup au but en solo ; puis Sanctuaire (JS du PNJ qui vise le personnage) et Lenteur sur la multiattaque d'un PNJ, en solo ; puis Lueur d'espoir (le personnage qui se soigne lui-même en solo), Éruption ensorcelée (dés qui explosent), Couteau de glace (voisines en solo) et Résistance une fois par tour à la table ; puis Image miroir contre les sorts d'attaque des PNJ, Clignotement contre leurs zones, et Fou rire (JS aux dégâts, se relever refusé) en solo ; puis Lenteur (25 % d'échec des sorts somatiques en solo) et la léthargie de Hâte ; puis Lien de protection (dégâts reportés sur le lanceur, en solo et pour le MJ), la Pointe de Repli expéditif et Couteau de glace lancé par un PNJ (voisines en solo) ; puis Couteau de glace d'un monstre à la table, la fin des effets à 0 PV (Lien de protection) et la Malédiction selon l'emplacement ; puis l'action en plus de Hâte (solo) et le Désavantage de Malédiction contre le lanceur ; puis Hâte sur un PNJ et Apaisement des émotions sur un PNJ (solo) ; puis Murmures dissonants (la cible qui rate fuit par sa Réaction, en solo) et Sanctuaire à la table (JS du monstre qui attaque ou vise de son sort nuisible).

**Objectif.** Suite de V4-194, qui a écrit en données tout ce que les briques existantes savaient dire. Ce qui reste des sorts des niveaux 0 à 3 demande du moteur : finir ces listes, sorts non écrits et sorts partiels.

**À faire.**
- **Sort non écrit** : Glyphe de garde (rune explosive ou sort stocké, posé comme un piège sur un lieu : il faut une fiche de piège qui prenne le DD du lanceur et un déclencheur choisi).
- **Clignotement** et **Coup au but** à la table (le d6 et le passage, l'attaque par la caractéristique d'incantation, à la main) ; en solo, la reprise après une réaction perd le passage. Crosse des druides : choix des dégâts de force et fin du sort quand l'arme est lâchée, à la main.
- **Image miroir** : les répliques à la table (le d6 se lance à la main) ; en solo, un sort d'attaque de PNJ repris après un Contresort raté ne les lance pas. **Stabilisation** : hors combat (les PV d'un compagnon ne sont lus que sur sa ligne de combat) ; un joueur à la table qui stabilise un autre PJ laisse le MJ écrire ses jets contre la mort.
- **Résistance** : la sauvegarde à laquelle la personne qui joue répond elle-même à la table ne voit pas le compte de tour.
- **Souffle du dragon** donné à une autre créature que le lanceur (l'exhalaison n'est offerte qu'à qui connaît le sort).
- **Modification d'apparence** : les armes naturelles (1d6 à mains nues par la caractéristique d'incantation).
- **Lumière portée** par une créature ou un objet qui bouge : Lumière, Flamme éternelle, Lumière du jour sur un objet.
- **Autres manques nommés dans `coverage.gaps`** : dégâts écrits par une personne qui joue à la table (Lien de protection), soins au maximum de Lueur d'espoir hors du personnage qui se soigne lui-même en solo, sauvegarde de l'assaillant pour un compagnon en solo et d'un PJ à la table (Sanctuaire), réaction forcée à la table et sur un PJ (Murmures dissonants), Fou rire à la table (dégâts écrits par une personne qui joue, se relever), voisines de la cible quand une personne lance Couteau de glace à la table, sauvegarde des non-consentants (Agrandissement/Rapetissement), réussite automatique des adversaires (Discours captivant), suivi de la cible (Épine mentale), dégâts de l'illusion (Force fantasmagorique), suppression et indifférence (Apaisement des émotions), sauvegarde de Détection des pensées, Lévitation, les manques de Malédiction (sauvegarde au début de chaque tour, dés en plus d'un sort à sauvegarde, niveau 9), ceux de Terreur (la sauvegarde hors de vue attend un modèle de la vue : le lien « en vue » vaut toujours vrai), l'action en plus de Hâte pour Utiliser et à la table, Motif hypnotique (zone, secouer), Tempête de neige (Concentration), Lenteur à la table (multiattaque d'un PNJ, 25 % d'échec des sorts), Apaisement des émotions (état déjà posé sur un monstre à la table), Animation des morts (contrôle de 24 heures).
- **Restes partiels du paladin et du rôdeur** : Invocation d'animaux (Avantage du lanceur près de la meute), Lumière du jour (Ténèbres dissipées), Passage sans trace (pistage), Croissance d'épines (reconnaître le sol piégé) ; et les partiels plus anciens Ténèbres, Toile d'araignée, Forme gazeuse, Esprits gardiens.
- **En solo** : choisir la variante d'un sort de sauvegarde (Cécité/Surdité) ou de compétence (Assistance) d'après l'intention, au lieu de la première.
- Noyau d'abord, tests en premier, en réutilisant les briques ; une interface nouvelle passe d'abord par des esquisses. Après fusion : import des sorts, relevé régénéré, Project status republié.

**Critères d'acceptation**
- [ ] Les sorts de classe des niveaux 0 à 3 sont jouables au relevé de couverture, sauf ce que les Limites nomment avec son ticket.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-194.

## Fait, premier lot (19 décembre)

- **La variante nommée par la phrase**, en solo (`varianteDansLaPhrase`, noyau) : un sort de sauvegarde ou qui pose un effet prend la variante que la phrase nomme, par son nom, son identifiant ou le nom de l'effet qu'elle pose (« je l'assourdis », « une surdité ») ; les mots que toutes partagent ne comptent pas (« Malédiction »). Cécité/Surdité, Assistance, Amélioration de caractéristique, Agrandissement/rapetissement, Malédiction, Modification d'apparence. Aucune nommée : l'effet de base, comme avant.
- **Discours captivant** : le nœud `saving_throw` porte `success_if_fighting` ; l'issue `success` de l'exécuteur réussit d'office, sans dé. En solo (le personnage et un PNJ qui lance), à la table (le personnage qui lance : rien à demander ; un monstre qui lance : le PJ qu'il combat n'est pas sollicité quand une réussite ne coûte rien).
- **Agrandissement/rapetissement sur une cible non consentante** : `apply_effect` porte `unwilling_save` ; l'appelant dit qui ne consent pas (`unwilling`), l'exécuteur lance le JS avant de poser l'effet, réussi : rien. En combat, une cible de l'autre camp ne consent pas (solo et table). Hors combat, personne ne sauvegarde : le récit dit qui accepte.
- **Modification d'apparence, Armes naturelles** : quatre variantes (griffes tranchantes, crocs et cornes perforants, sabots contondants ; « armes naturelles » sans plus : les griffes), modificateur `natural_weapon.<type>` (le dé), `armeNaturelle` de la fiche ; la frappe à mains nues devient une arme (`frappeAvecArmeNaturelle`, `mainsNuesEnArme`) : 1d6 du type, par la caractéristique d'incantation quand elle vaut mieux que la Force, en solo, à la table et en attaque d'opportunité.
- **Fou rire à la table** : non fait. La table n'a pas de geste « se relever » (le MJ retire l'état À terre à la main) ; le refus reste celui du solo.

## Fait, deuxième lot (« Compléter d'abord », 19 décembre)

- **Tempête de neige** : le coup de zone porte `breaks_concentration` (`rompConcentration` de l'issue) ; raté, la créature perd sa Concentration. À la table et pour le personnage en solo (`zonesALaTable` : un PJ par `breakConcentration`, une créature par sa ligne, le MJ directement, une joueuse par l'écriture signée des usages) ; un PNJ en solo qui débute son tour dans la tempête aussi. Les flammes nues éteintes restent à la main.
- **Lueur d'espoir** : en solo, un sort de soin du personnage donne le maximum à toute cible sous l'effet (un compagnon, un PNJ), lu sur ses effets qui durent (`soigneeAuMax`). Le soin d'un PNJ, d'une potion, et la table restent à la main.

## Fait, troisième lot (« Compléter d'abord », 19 décembre)

- **Malédiction, variante nécrotique, sur un sort** : modificateur `damage.spell_target` (lu par `desSurLaCibleDuSort`, cible par cible, jamais par le jet commun du sort) ; en solo, un sort à sauvegarde ou sans jet (Projectile magique) qui blesse la victime du lanceur lui ajoute 1d8 nécrotiques, lancés à part. Maléfice et la Marque du chasseur, qui ne valent que par un jet d'attaque, ne s'y ajoutent pas. À la table, ce dé reste à la main.
- **Lumière du jour et Ténèbres** : la zone porte `dispels` (`magical_darkness` jusqu'au niveau 3, `magical_light` jusqu'au niveau 2) et fige son niveau d'emplacement (`level`) ; posée sur le plan (solo et table, `apparitionDesZonesDeLObjet`), elle dissipe les zones qu'elle chevauche (`zonesDissipees`). La zone rangée garde aussi `breaks_concentration` (Tempête de neige), qui se perdait au rangement.
- **Motif hypnotique** : non fait. Secouer une créature hébétée demande un geste « réveiller » ; celui de l'assommé arrive avec V4-189 (PR 411), à reprendre une fois fusionné.

## Fait, quatrième lot (« Compléter d'abord », 19 décembre)

- **Image miroir à la table** : une touche sur le porteur de doubles (coup d'arme, attaque de monstre, sort d'attaque d'un personnage) lance un d6 par double ; un 3 ou plus, un double prend le coup, ni dégâts ni effet pour le porteur (`coupSurLesDoublesALaTable`). Le compte restant s'écrit sur la ligne de l'effet (le MJ directement, une joueuse par l'écriture signée : l'effet retiré puis reposé) ; le dernier parti, l'effet tombe. Un sort d'attaque lancé par un monstre du MJ garde son d6 à la main.
- **Clignotement à la table** : à la bascule, le sortant qui porte le sort lance le d6 du serveur, écrit au Journal ; rien n'empêche encore de viser la créature éthérée, ni ne place son retour.
- **Motif hypnotique** : fin d'effet `shaken` (une action d'une créature à son contact) ; le geste « je secoue X » du solo (V4-184) et le PNJ qui secoue son allié tirent la créature de son hébétude. À la table, le MJ retire l'effet à la main.

## Fait, cinquième lot (« Compléter d'abord », 19 décembre)

- **Image miroir contre un sort de monstre à la table** : le sort d'attaque qu'un monstre du MJ lance (`lancerPourUnMonstre`) passe par le même d6 par double ; un double qui le prend retire la cible des dégâts et de l'état. La fiche du lanceur lit ses sens (vision aveugle, vision véritable).
- **Clignotement hors d'atteinte à la table** : le d6 réussi pose sur la ligne la marque `ethere` (« Sur le Plan Éthéré »), levée au début de son tour suivant avec la phrase du retour. Tant qu'elle tient, un jet ciblé (attaque, sort) d'une autre ligne ne part pas, et un sort de monstre la retire de ses cibles. Le retour à 3 m au plus de l'espace quitté se place à la main.

## Fait, sixième lot (« Compléter d'abord », 19 décembre)

- **Secouer à la table** — Forme : rangée d'action (`specs/grammaire-des-mecaniques.md` §2.2), à côté de « Libérer un allié » dans `SeLibererDeZone`, sans esquisse. « Secouer Brann », un bouton par allié du même camp à 1,50 m (sans positions : toujours), endormi par un sommeil qu'une action secoue ou hébété par Motif hypnotique (`reveilsDesLignes`, lu dans la même réponse que les autres secours). Route `shake-awake` (Zod, MJ ou son seul PJ, revérifié par `secouerUnAllie`) : l'action se paie, les effets tombent avec leurs états (écriture signée pour une joueuse), la phrase va au Journal.

## Fait, septième lot (« Compléter d'abord », 19 décembre)

- **Lenteur à la table** : le sort à composante somatique d'un monstre ralenti échoue sur le d100 du serveur (25 %, lu sur les effets de sa ligne déjà chargés pour Voleur de sorts) ; l'usage part, rien ne s'applique. Le sort d'un PJ à la table et la multiattaque d'un monstre ralenti restent à la main.
- **Image miroir après un Contresort** (solo) : le sort d'attaque suspendu garde `attaqueSurLePj` ; s'il part (Contresort raté, ou réaction laissée sans réponse), les répliques jouent leur d6.
- **Apaisement des émotions à la table** : l'immunité qu'un effet donne à un monstre qui attaque réprime aussi son Charmé ou son Effrayé déjà posé (ses effets sont déjà lus) ; ses tests et sauvegardes gardent l'état.

## Fait, huitième lot (nouvelle PR, 19 décembre)

- **Flou** : le jet subi porte `unless_attacker_senses` ; un assaillant doté de vision aveugle ou de vision véritable (fiche du monstre, sens de la fiche du PJ) n'a pas le Désavantage, en solo comme à la table (`situationDAttaque`, `sensDeLAssaillant`). Le sort est jouable.
- **Lien de protection** : effet qui dure `ends_beyond_m` (18) ; à la bascule de la table et au tour des PNJ en solo, porteur et source à plus de 18 m sur le plan font tomber l'effet (`effetsRompusParLaDistance`), sans positions il tient. Le dégât qu'une personne qui joue écrit à la table se reporte aussi sur le lanceur (lecture signée des effets du combat, report par le même changement signé). Le sort est jouable.

## Fait, neuvième lot (nouvelle PR, 19 décembre)

- **Invocation d'animaux** : brique de zone `source_modifiers {within_m, modifiers}`, ce que la zone donne à son seul lanceur tant qu'il se tient près de son centre. La meute (taille G) donne l'Avantage aux sauvegardes de Force à 3 m au plus de son centre (1,50 m de son bord), lu par le même chemin que les modificateurs de zone (sauvegardes en solo, demandes de sauvegarde et jets ciblés à la table). Le sort est jouable.
- **Image miroir** : le manque relevé (un assaillant qui perçoit les vibrations) ne tient pas, le SRD 5.2.1 ne nomme que l'Aveuglé, la Vision aveugle et la Vision lucide, ce que le moteur joue déjà. Le sort est jouable.

## Fait, dixième lot (« Compléter d'abord » sur la PR 417, 20 décembre)

- **Crosse des druides** : deux variantes au lancement, « Dégâts de force » et « Dégâts de l'arme » (choisies sur la carte à la table, nommées dans la phrase en solo). La force pose la cible `spell_weapon.force` ; la fiche la porte dans `armeDeSort.damageType` et `sousLaCrosse` donne ce type au gourdin ou au bâton. Reste à la main : changer de type d'un coup à l'autre, et la fin du sort quand l'arme est lâchée.
- Non fait : Terreur (lâcher ce qu'elle tient : le moteur ne pose rien des objets tenus d'un PNJ ; le JS hors de vue attend un modèle de vue), Souffle du dragon donné à une autre créature (l'exhalaison est une activation du lanceur), Fou rire à la table (pas de geste « se relever » à la table).

## Fait, onzième lot (nouvelle PR, 20 décembre)

- **Épine mentale** : fiche en charge v2 (JS de Sagesse, 3d8 psychiques plus 1d8 par niveau au-delà du 2e, moitié sur une réussite). Sur un échec, l'effet `mind-spike` (concentration, 1 heure) porte le lien à la source `revealed_to_source` : `etatsVusPar` (`src/core/rules/reveleALaSource.ts`) retire Invisible et Caché de la cible pour sa seule source. Lu en solo quand le personnage attaque la cible (une lecture des effets de la cible, seulement si elle est Invisible ou Cachée) et à la table pour la perception et l'attaque contre une cible sans fiche de PJ (effets déjà lus). Reste à la main : un PNJ lanceur en solo, un PJ visé à la table.

## Fait, douzième lot (nouvelle PR, 20 décembre)

- **Épine mentale, les deux limites** : à la table, un PJ visé par le monstre qui l'a révélé n'est pour lui ni Invisible ni Caché (les effets du PJ visé, déjà lus pour Témérité, sont lus plus tôt) ; en solo, le PNJ qui a révélé le personnage le vise sans le chercher et l'attaque sans le désavantage de l'Invisibilité (`etatsDuPjVusPar` dans `soloNpcTurns`). Le sort est jouable.

## Fait, treizième lot (nouvelle PR, 20 décembre)

- **Résistance** : la sauvegarde à laquelle une joueuse répond elle-même à la table lit et note l'usage « une fois par tour » de sa ligne (`reductionsALaTable` avec `joueur` : lecture et écriture signées `turn_usage`). Le sort est jouable.
- **Lueur d'espoir** : l'exécuteur donne le maximum d'un effet `heal` à la cible qui porte `heal.received_max` dans ses nombres (`actorNumbersFor` pour soi ; `featureActivation` pour les lignes du combat, une lecture des effets seulement pour une activation qui soigne) ; à la table, le sort de soin d'un PJ lit la cible (sa fiche, ou les effets du combat). Les PNJ ne soignent pas encore par le moteur : rien à jouer. Le sort est jouable.

## Fait, quatorzième lot (nouvelle PR, 20 décembre)

- **Sanctuaire, toutes les cibles** : en solo, le PNJ qui vise un compagnon protégé par le personnage fait le JS de la garde (raté, il ne le vise pas ; les effets du combat sont lus une fois par round) ; le sort d'attaque ou de dégâts du personnage sur un PNJ protégé (marque posée par un PNJ lanceur) passe par le même JS que son arme (raté, le sort part et se paie sans l'atteindre). À la table, le PJ qui vise d'une attaque le porteur d'une garde (effets de la cible déjà lus), et son activation d'attaque ou de dégâts qui le vise (une lecture des effets du combat, hors zone), font le JS de Sagesse avec la fiche et un d20 du serveur : raté, l'attaque ne part pas, la cible sort de l'activation. La garde tombe aussi quand le porteur inflige des dégâts (`ends_on damage_dealt`). Le sort est jouable.
- **Apaisement des émotions** : à la table, l'immunité qu'un effet donne au monstre réprime aussi l'état déjà posé quand il teste pour se dégager d'une empoignade (une lecture de ses effets, seulement s'il porte un autre état) ou pour se libérer d'une zone (effets déjà lus).
- Non fait : Couteau de glace lancé par une personne à la table (l'exécuteur joue une même liste pour toutes les cibles : les voisines n'auraient que la sauvegarde qu'avec une brique par cible), la multiattaque réduite d'un monstre ralenti à la table, l'action en plus de Hâte à la table (la table ne compte pas les actions).

## Fait, quinzième lot (nouvelle PR, 20 décembre, à la demande de l'auteur)

- **Couteau de glace lancé par une personne à la table** : l'exécuteur (`runEffectList`) joue une liste qui explose (`splash_m`) en entier sur la première cible, et seulement la sauvegarde de l'explosion sur les suivantes (ses voisines). Les dés de l'explosion se lancent une fois. Sanctuaire ne protège que la première cible (l'explosion est une zone) ; si elle est retenue, rien ne part. Le sort est jouable.
- **Lenteur, monstre à la table** : son attaque se paie sur une action Attaque d'un seul coup (ses effets, déjà lus) ; la deuxième attaque de sa multiattaque est signalée hors budget, le MJ tranche (ADR 0029).
- **Hâte à la table** : une fois l'action dépensée, l'action en plus limitée paie une seule attaque, Foncer, Se désengager, Se cacher ou Utiliser un objet, une fois par tour (datée `action:limitee`, comme en solo). Lue sur la fiche d'un PJ, sur les effets d'un monstre (une lecture, pour le MJ). Le sort est jouable.
- Sanctuaire : toutes les cibles d'une activation retenues, elle est refusée sans rien dépenser (`target_warded`) : la règle laisse choisir une autre cible.
- **Lenteur, sort d'un PJ à la table** : la table compte bien les actions (`turn_usage.budget`) ; un sort à composante somatique d'un lanceur ralenti échoue sur un d100 du serveur : son coût du tour est dépensé, pas l'emplacement, et rien d'autre ne se joue. Reste : un sort de réaction joué par sa fenêtre (son coût est compté à part).

## Fait, seizième lot (nouvelle PR, 20 décembre)

- **Murmures dissonants à la table** : chaque cible qui rate, debout et en état d'agir, dépense sa Réaction ; sa fuite (sa Vitesse, loin du lanceur) est annoncée dans la fenêtre « la cible bouge », comme tout déplacement forcé de la table.
- **Fou rire** : un monstre de la table qui se relèverait par sa réaction reste À terre tant qu'il porte la restriction `no_stand_up` ; le JS refait aux dégâts, à l'Avantage, joue aussi quand une personne qui joue écrit elle-même les dégâts (`jetsRepetesAuxDegatsSignes`, lecture et retrait par la voie signée).
- **Lenteur** : le d100 se lance aussi sur un sort de réaction d'un PJ joué par sa fenêtre (Bouclier) ; sur un échec, la réaction est comptée et les opérations du sort ne jouent pas (`sortEchoue`).
- Reste, sans choix de l'auteur : la sauvegarde de Malédiction au début de chaque tour (variante « action perdue », brique à poser), Terreur (lâcher ce qu'on tient, JS hors de vue), Lévitation, Détection des pensées, Motif hypnotique (cube), retour de Clignotement, Glyphe de garde.

## Fait, dix-septième lot (nouvelle PR, 20 décembre)

- **Malédiction, variante « Action perdue »** : `repeat_save.hold_on_fail {restrictions}` ; le JS de Sagesse du début de chaque tour ne finit jamais l'effet ; raté, une retenue `no_action` tient jusqu'à la fin du tour en cours (`retenueDuJetRate`, datée par la ligne à la table, par la clé du porteur en solo). Le PNJ du solo perd son action ce tour ; à la table, la bascule lit aussi ces JS sans zone ni effet de chaque tour.
- **Terreur** : `repeat_save.only_if_source_unseen` ; à la fin d'un tour où le porteur ne voit plus le lanceur (vue du moteur : lumière, sens, états, zones de vue), il refait le JS et une réussite y met fin. Un mur d'un plan de table n'est pas lu.
- Reste, sans choix de l'auteur : Terreur (lâcher ce qu'on tient : aucun modèle des objets tenus d'un PNJ), Lévitation, Détection des pensées, Motif hypnotique (cube), retour de Clignotement, Glyphe de garde.

## Fait, dix-huitième lot (nouvelle PR, 20 décembre)

- **Clignotement** : au retour du Plan Éthéré, à la table, si une autre créature occupe sa place, le jeton passe à l'espace libre le plus proche (`placeDuRetour`, case par case de 1,5 m) ; choisir une autre place à 3 m reste au geste de la table.
- **Motif hypnotique** : le Cube de 9 m, absent de la source du SRD, est posé sur `spell_casting` à l'import (clé `area` de `spell-effects-2024.json`, lue par `mergeSpellEffects`).
- **Lévitation** : charge jouable : une cible non consentante fait d'abord un JS de Constitution (`unwilling_save`) ; l'effet « Lévitation » suit la concentration, 10 minutes. L'altitude reste hors du plan.
- Reste, sans choix de l'auteur : Détection des pensées (sonder l'esprit), Glyphe de garde (un sort rangé qui se déclenche), Terreur (lâcher ce qu'on tient), Motif hypnotique (qui ne voit pas le motif).

## Fait, dix-neuvième lot : Glyphe de garde (nouvelle PR, 20 décembre, Gab « Oui, une par lot »)

- **Fiche de piège** `glyph-of-warding` (`pieges-2024.json`) : glyphe à remarquer par Sagesse (Perception), dissipé par Dissipation de la magie, sphère de 6 m, Dextérité, la moitié sur une réussite ; paliers pour le glyphe posé par le MJ (DD 13 à 18, 5d8 à 9d8 de feu).
- **Les chiffres du lanceur sur l'instance** : `TrapInstance.sort {dd, type, des}` ; `piegeDeLInstance` les applique (DD de chaque détection et de chaque sauvegarde, `<des>d8` du type choisi) partout où une instance lit sa fiche.
- **Effet `set_trap`** (genre `world`) : DD des sorts et `slot.level + 2` d8 résolus par l'exécuteur ; une variante par type (acide, froid, feu, foudre, tonnerre). En solo, `leMondeRepondEnSolo` pose le glyphe dans les pièges du lieu, sur l'objet que la phrase nomme ; à la table, le MJ qui lance le sort le pose dans les pièges du lieu de la scène. `poserLePiegeDuSort` révèle au lanceur ses facettes : il ne déclenche pas son propre glyphe.
- Reste : le glyphe à sort rangé ; lancé par une personne qui joue à la table, le MJ pose le glyphe à la main et son interface ne reprend pas le DD ni le type du lanceur.

## Fait, vingtième lot : Détection des pensées (nouvelle PR, 20 décembre)

- La charge passe de `spell-effects-2024.json` (effet décrit) à `playable-2024.json` (comme Souffle du dragon) : lancer le sort pose l'effet « Détection des pensées » (concentration, 1 minute) qui accorde l'action Magie « Sonder un esprit » (`token.unlimited`).
- Sonder : JS de Sagesse de la créature visée ; ratée, une indication au récit (son raisonnement, ce qui l'anime) ; réussie, `end_effect` sur le lanceur par la nouvelle étiquette `thought_reading` : le sort prend fin.
- Reste : la cible qui y met fin par un test d'Intelligence (Arcanes) ; percevoir les esprits et lire les pensées de surface restent au récit.

## Fait, vingt et unième lot : Motif hypnotique, qui ne voit pas le motif (nouvelle PR, 20 décembre)

- Le filtre de cible commun gagne `exclude_conditions` : qui porte l'un de ces états n'est pas pris (refus `condition_excluded`, `filtreDeCible`), et `exclueParSesEtats` pour l'appelant qui n'a que les états d'une ligne.
- Motif hypnotique porte `filter.exclude_conditions: ["blinded"]`. En solo, le sort du personnage écarte de sa zone le lanceur ou les lignes de combat aveuglés, et le dit ; un PNJ ne lance pas le sort sur une cible aveuglée et n'en prend aucune dans sa zone ; à la table, la cible aveuglée est refusée, la phrase le dit, les autres cibles jouent.
- L'écart de couverture du Motif hypnotique est retiré.

## Fait, vingt-deuxième lot : Terreur, ce qu'elle lâche (nouvelle PR, 21 décembre)

- Terreur reprend la brique du Désarmement (V4-197) : sur l'échec, la marque `desarme` est posée. Le cœur commun la tranche. Un PNJ perd l'attaque de son arme jusqu'à la ramasser d'une action. Une créature aux seules attaques naturelles n'a rien à lâcher. Un PJ voit son arme tenue déséquipée.
- `etatsTenusParLeSort` : la concentration ne tient jamais la marque (en solo pour le sort du personnage, et pour l'effet d'un sort de PNJ). L'arme reste au sol quand le sort finit.
- L'écart « sous peine de lâcher ce qu'elle tient » est retiré. Ce qui reste hors modèle : un objet tenu qui n'est pas une arme (une torche, un bouclier).

## Fait, vingt-troisième lot : Détection des pensées, la cible chasse l'intrus (nouvelle PR, 21 décembre)

- La libération d'un effet (`escape`, V4-193) gagne `ends_source_tags` : réussie, elle met aussi fin aux effets de la source qui portent ces étiquettes (`Liberation.finALaSource`, `liberationsDesEffets`).
- Détection des pensées : un sondage raté pose « Esprit sondé » sur la cible, une seule à la fois par lanceur. Par son action, la cible fait un test d'Intelligence (Arcanes) contre le DD du sort, et une réussite met fin au sort (`finirLeSortDeLaSource`, par `finDEffetsSolo`).
- Ce test se joue à la table par la rangée « Se libérer » et en solo par la phrase du personnage. Un PNJ sondé le tente en combat quand il n'a personne à frapper ce tour-là.
- L'écart de couverture de Détection des pensées est retiré.

## Fait, vingt-quatrième lot : Identification et Malédiction au niveau 9 (nouvelle PR, 21 décembre)

- Identification reçoit son effet décrit (genre `described`). Le moteur la jouait déjà (V4-95 : la ligne du sac nommée, sinon la première inconnue), mais la couverture la disait « non évaluée ».
- La durée timée gagne `permanent_from_slot`. Lancé à ce niveau ou plus haut, l'effet dure jusqu'à dissipation, sans compte à rebours. Malédiction s'en sert au niveau 9, et l'écart de couverture correspondant est retiré.

## Fait, vingt-cinquième lot : Souffle du dragon donné à une autre créature (nouvelle PR, 21 décembre)

- Les cibles d'une activation gagnent `self_if_none`. L'activation vise une créature, et le lanceur lui-même quand personne n'est visé, en combat aussi. La règle vit dans le noyau (`viseSoiFauteDeCible`, testé) et `featureActivation` l'emploie.
- Souffle du dragon se donne à la créature touchée. Le DD du lanceur est figé avec les dés dans les valeurs du jeton (`token.dc`), et la créature qui porte le souffle l'exhale avec ce DD.
- Il reste une limite : une créature menée par le moteur (un compagnon, un monstre) n'exhale pas d'elle-même.

## Fait, vingt-sixième lot : Animation des morts, 24 heures d'emprise (nouvelle PR, 21 décembre, Gab « Pages du wiki qui suivent le PJ »)

- En solo, chaque squelette ou zombi animé a sa page du wiki, avec la fiche de sa sorte. La phrase choisit la sorte : « cadavre », « corps » ou « zombi » donnent un zombi, sinon c'est un squelette. Le service est `soloMortsAnimes.ts`, et ses règles pures sont dans `mortsAnimes.ts` (testé).
- Le mort-vivant entre dans la scène et suit le personnage d'un lieu à l'autre et d'une pièce à l'autre, comme le familier. Au combat, il se range dans le camp de son maître. S'il est animé en plein combat, il agit à l'initiative du personnage. Dans les deux cas, il reçoit ses ordres comme une créature convoquée.
- Le mort-vivant obéit 24 heures (`scene.mortsAnimes`, l'échéance en minutes du monde). Une phrase qui dit « je réaffirme », « reprendre » ou « prolonger » relance le sort sur ceux qui obéissent encore : quatre d'entre eux (deux de plus par niveau au-delà du 3e), les plus proches de l'échéance d'abord, gagnent 24 heures.
- À l'échéance, le mort-vivant quitte la suite du personnage et devient hostile envers lui (attitude -100). En combat, sa ligne change de camp et ne reçoit plus d'ordre. Le patch d'une ligne de combat gagne pour cela `isAlly`.
- Un mort-vivant animé tombé à 0 PV est détruit : sa ligne reste à terre, au lieu de disparaître comme une créature convoquée, et il quitte la suite.
- Il reste une limite : à la table, le MJ suit les 24 heures à la main.

## Fait, vingt-septième lot : Crosse des druides, la fin quand l'arme tombe (nouvelle PR, 21 décembre)

- Un effet qui dure gagne `held_weapon`, la liste des armes auxquelles il se lie à la pose. La règle vit dans le noyau (`armeALier`, testé) : le moteur prend l'arme tenue parmi celles-là, et sans l'une d'elles en main, le sort ne se lance pas et rien n'est dépensé. Le solo (`soloSpells`) et la table (`featureActivation`) emploient cette même règle, qui reprend aussi le cas d'Arme magique.
- Lié à l'arme, l'effet tombe quand elle quitte la main : lâchée, arrachée par un Désarmement ou rangée dans le sac. C'est le mécanisme de l'Arme sacrée (V4-146, `deleteEffectsBoundToItems` à l'écriture du sac).
- Les deux effets de Crosse des druides (dégâts de l'arme et dégâts de force) se lient ainsi au gourdin ou au bâton de combat tenu.

## Fait, vingt-huitième lot : la Toile qui brûle (nouvelle PR, 21 décembre)

- Une zone gagne `flammable {cell_m, damage}`. La zone carrée se découpe en cases de 1,50 m. Une case exposée au feu brûle un round, et la marque `brule:<i>:<j>:<qui>` se pose sur l'objet du sort. Pendant ce round, le feu frappe qui y commence son tour : c'est un coup formé par `coupsActifs`, `where: "burning"`, avec 2d4 de feu et sans sauvegarde. Le feu s'éteint au début du tour suivant de qui l'a allumé, et la case reste brûlée. Une case brûlée n'est plus de la toile pour `dansLaZone` : elle n'entrave plus, ni ne ralentit, ni ne cache. Une toile entièrement brûlée prend fin. Le calcul pur est dans `toileQuiBrule.ts` (testé) et le serveur dans `toileEnFeu.ts`.
- Plusieurs sources mettent le feu aux cases qu'elles atteignent :
  - le sort de feu d'un PJ, à la table (`featureActivation` : son aire, ou la case de chaque cible) comme en solo (`soloSpells`) ;
  - le sort de feu d'un PNJ en solo (`soloNpcTurns`, la mémoire du tour reprend les marques) ;
  - le sort de feu d'un monstre à la table (la case de chaque cible cochée) ;
  - une flamme nue en main : en solo par la phrase « je mets le feu à la toile », à la table par la rangée « Mettre le feu à Toile d'araignée (action) ». Les deux coûtent l'action et prennent la case la plus proche à portée de main.
- Les extinctions se jouent à la bascule de tour (`debutDeTour`) et, en solo, au début du tour de chaque PNJ et du personnage. Au début du tour du personnage en solo, une case qui brûle encore le frappe.
- Il reste des limites :
  - sur le plan, les cases brûlées ne se dessinent pas : la forme de la toile reste entière, il faudrait une esquisse ;
  - à la table, le sort de zone d'un monstre n'enflamme que les cases de ses cibles cochées, car le MJ ne pose pas son point.

## Fait, vingt-neuvième lot : les quatre limites que l'auteur a demandé de combler (nouvelle PR, 21 décembre)

- **Force fantasmagorique** : deux variantes, « dangereuse » (par défaut) et « inoffensive ». L'illusion dangereuse inflige 2d8 psychiques à la fin de chaque tour de la cible (`periodic.when: turn_end`) ; la cible est toujours tenue pour être dans l'illusion ou à 1,50 m. En solo, la fin du tour joue désormais ces effets, pour le personnage (`periodiquesDeFinDeTourSolo`, une lecture de ses effets par tour de combat) comme pour les PNJ (`finDuRoundSolo`). La table les jouait déjà (`zonesALaBascule`).
- **Cible non consentante hors combat** (choix de l'auteur) : seule une créature Amicale envers le lanceur consent ; une Indifférente ou une Hostile fait sa sauvegarde (`consentAuSort` dans `influence.ts`, l'axe amitié des attitudes). Cela vaut en solo, pour Agrandissement/rapetissement et Lévitation.
- **Coup au but à la table**, sous forme d'option au jet (grammaire §2.5, donc sans esquisse) : les pastilles « Coup au but » et « Dégâts radiants » apparaissent dans l'outil de dés d'une attaque d'arme quand la fiche connaît le sort.
  - Le serveur vérifie que le sort est connu.
  - L'attaque et les dégâts se fondent sur la caractéristique d'incantation (`caracImposee`).
  - Le sort se paie par l'action Magie : pas d'attaque en plus d'une arme Légère, pas de Briseur de hordes.
  - Les dés radiants du niveau s'ajoutent à la touche, doublés au critique.
- **Cases de toile brûlées sur le plan**, sur le modèle d'une brèche de mur, donc sans esquisse : la zone du plan porte `toile {cases, brulees}`. Une case brûlée se dessine comme le fond du plan, bordée de pointillés ; une case qui brûle encore est teintée de danger.
- Dernière limite comblée ensuite (demande de l'auteur) : à la table, le sort de zone d'un monstre enflamme toute son aire, posée au centre des cibles cochées, ou partant du monstre vers ce centre pour un cône ou une ligne (`auFeuDesCiblesCochees`).

## Fait, trentième lot : les sorts du domaine de la Ruse (nouvelle PR, 27 décembre)

Sur les sorts de domaine des niveaux 0 à 3 (Charme-personne, Déguisement, Invisibilité, Passage sans trace, Motif hypnotique, Antidétection), deux lacunes restaient :
- **Passage sans trace** : « ne laisse aucune trace ». En solo, un PNJ qui piste le personnage portant le sort échoue sans dé (`sansTraces`, `passageSansTrace.ts`, lu dans `jouerJetDePnj`).
- **Charmé** (Charme-personne) : la source a l'Avantage aux tests sociaux contre le porteur. En solo, le test de Tromperie, Intimidation, Représentation ou Persuasion du personnage sur la créature qu'il a charmée prend l'Avantage (`charmeeParLaSource`). À la table, le test social n'a pas de cible : l'Avantage se coche à la main dans l'outil de dés.
- **Charmé à la table** (Gab, « Compléter d'abord », esquisse A) : pendant un combat, l'outil de dés d'un test social montre « Sous ton charme » et une pastille « Charmé par toi : <nom> » par créature que le personnage a charmée (route `combats/active/charmes`, `creaturesCharmeesALaTable`, `lignesCharmeesPar`). Cochée, elle part comme `cible` du jet, et le serveur revérifie le charme avant de donner l'Avantage (`charmeeParLePersonnage` dans `rollSkillCheck`). Hors combat (second « Compléter d'abord »), la pastille liste les entités qui portent encore son charme dans la campagne (`listCharmesHorsCombatDeLaSource`, cible `entity:<id>`) : le charme dit lui-même qui elles sont, sans liste des présents. L'état Charmé est joué en entier (États 10/15).

## Fait, trente et unième lot : Crosse des druides à chaque coup, notes de couverture périmées (27 décembre)

- **Crosse des druides** : « des dégâts de force ou les dégâts normaux de l'arme, à votre convenance » se choisit à chaque coup. À la table, l'outil d'attaque d'une personne qui connaît le sort offre la pastille « Dégâts de force » (forme §2.5, `shillelaghForce`) ; le serveur vérifie que l'arme frappe sous le sort (`frappeSousLaCrosse`). En solo, la phrase le dit (« en dégâts de force », `choisitLaForce`). La variante « Dégâts de force » au lancement reste, pour qui veut la force à tous les coups.
- **Notes périmées** : Fou rire, Lenteur et Murmures dissonants n'avaient plus de lacune (jouées aux lots précédents) ; leurs entrées de couverture partent, comme celle de la Crosse des druides.

## Fait, trente-deuxième lot : Malédiction et Terreur à la table (28 décembre)

- **Malédiction** : à la table, un sort sans jet d'attaque (à sauvegarde, ou qui blesse d'office) du personnage ajoute les 1d8 nécrotiques à chaque cible qu'il blesse et qu'il a maudite, lancés par le serveur cible par cible (`desSurLaCibleDuSort` dans `featureActivation`). L'entrée de couverture part.
- **Terreur** : à la table, un mur peint sur le plan (abri total) entre la créature effrayée et le lanceur la met hors de vue, et le JS se refait à la fin de son tour (`sansLesSourcesEnVue`, cases lues sur le combat déjà chargé, sans lecture de plus). L'entrée de couverture part.

## Fait, trente-troisième lot : Apaisement des émotions et Esprits gardiens (28 décembre)

- **Apaisement des émotions** : les deux options du sort sont des variantes, « Immunité contre Charmé et Effrayé » et « Indifférence ». L'indifférence pose `calm-emotions-indifferent` : la créature n'attaque pas (`no_attack`), son attitude Hostile se lit Indifférente quand le personnage l'influence en solo (`attitudeApaisee`, `influenceALaPose`), et l'effet prend fin si le camp du lanceur la blesse. Le moteur choisit pour « créatures de votre choix » le lanceur et ses alliés. L'entrée de couverture part.
- **Esprits gardiens** : la zone ne se compte plus comme un terrain difficile mais comme une Vitesse réduite de moitié (`scene.half_speed`), qui s'ajoute au terrain difficile : un mètre de terrain difficile y coûte quatre (`coutDuPas`, `facteurDesZonesEn`). L'entrée de couverture part.

## Fait, trente-quatrième lot : Tempête de neige éteint les flammes (28 décembre)

- **Tempête de neige** : la zone porte `scene.douses_flames`. Au début de son tour, une créature qui s'y trouve perd l'effet En feu (feu grégeois) avant qu'il ne brûle, et sa flamme nue allumée s'éteint (torche, bougie, lampe : `open_flame`). C'est joué à la table et en solo, pour les PNJ comme pour le personnage posé sur le plan (`feuxEteintsParLesZones`). Les lanternes, qui ne sont pas des flammes nues, restent allumées. L'entrée de couverture part.

## Fait, trente-cinquième lot : Souffle du dragon d'une créature menée par le moteur (30 décembre)

- **Souffle du dragon** : en solo, un compagnon ou un PNJ que le moteur mène et qui porte le souffle du sort l'exhale de lui-même. Le jeton du sort (DD et dés figés à la pose) se lit comme une capacité à sauvegarde : Cône de 4,50 m, JS de Dextérité, moitié sur une réussite, du type choisi au lancement (`souffleDuDragonPorte`). Son tour le joue comme un souffle de monstre : quand il vaut mieux que ses attaques, visé pour prendre le plus d'ennemis et le moins d'alliés, sans borne d'usages tant que le sort dure. L'entrée de couverture part.

## Fait, trente-sixième lot : Clignotement, la place au retour choisie à la table (30 décembre)

- **Clignotement** : « vous réapparaissez dans un espace inoccupé de votre choix situé dans un rayon de 3 m ». À la table, au retour du Plan Éthéré, le tour s'inscrit (`offrirLaReapparition`, clé `retour-ethere`) : le premier glissé du jeton, s'il ne dépasse pas 3 m à vol d'oiseau et précède tout mouvement, est la réapparition. Il ne coûte pas de mouvement et n'ouvre aucune attaque d'opportunité (`retourLibre` dans `spendMovementFor`). Tout autre pas d'abord fait passer l'offre. Le journal le dit au retour. Sans esquisse : c'est le geste sur le plan déjà connu. L'entrée de couverture part.

## Fait, trente-septième lot : Ténèbres et Lumière du jour sur un objet (30 décembre)

- **L'objet recouvert** : « si vous recouvrez entièrement l'objet d'un objet opaque, comme un bol ou un heaume, l'effet est bloqué ». L'objet des Ténèbres ou de la Lumière du jour est leur objet de sort, posé sur le plan. Au contact, pendant son tour, la rangée d'action « Couvrir l'objet de Ténèbres » (puce « Interaction » : la gratuite du tour, puis l'action) pose la marque `couvert` sur l'objet du sort ; sa zone n'est alors plus nulle part (`zonesDesLignes`) jusqu'à « Découvrir l'objet de… » (route `cover-object`, `couvrirLObjetDuSort`). En solo, la phrase le dit (« je couvre la pierre des Ténèbres de mon heaume », `couvertureSolo`). Sans esquisse : c'est la rangée d'action des autres gestes de secours.
- **La Lumière portée dissipée** : posées sur le plan, les Ténèbres dissipent aussi la Lumière et la Flamme éternelle (niveau 2 au plus) d'une créature dont l'éclat touche leur sphère (`lumieresPorteesDissipees`, à l'apparition de la zone). Une lumière couverte n'éclaire rien et reste.
- Sans plan, une zone posée sur un objet de sort n'est nulle part, pour tous les sorts de ce genre (V4-108) : ce n'est pas une lacune propre à ces deux sorts. Leurs entrées de couverture partent.

## Fait, trente-huitième lot : Lumière et Flamme éternelle, l'objet tenu recouvert (30 décembre)

- **L'objet tenu recouvert** : la lumière du sort est un effet sur la créature qui tient l'objet. Recouvert, il n'éclaire plus (l'effet perd ses `light.*`) ; découvert, ses 6 m de Lumière vive et 6 m de faible au-delà reviennent (`couvrirLaLumiereDuSort`). À la table, la même rangée « Couvrir l'objet de Lumière » s'offre à la créature qui la porte (puce « Interaction ») ; en solo, la phrase le dit (« je couvre ma pierre de ma cape »), en combat comme hors combat (`lumiereDeSortSolo`, lu avec les lumières du sac). Une lumière recouverte n'est pas dissipée par les Ténèbres : elle n'éclaire rien.
- Reste : l'objet posé, tenu par personne (lot suivant).

## Fait, trente-neuvième lot : Lumière et Flamme éternelle sur un objet posé (30 décembre)

- **L'objet posé** : posé sur un objet que personne ne tient, le sort est l'objet du sort sur le plan, comme les Ténèbres : une Sphère de 6 m de Lumière vive, puis 6 m de faible (activation « Lumière (objet posé) », effet `light-object`, `continual-flame-object`). Il se recouvre par la même rangée « Couvrir l'objet de… », et les Ténèbres d'un sort de niveau 2 au plus le dissipent comme toute lumière de sort qu'elles chevauchent. Relancer la Lumière remplace l'objet posé d'avant.
- À la table, la carte « Lumière (objet posé) » s'ajoute aux sorts à activation ; le lancer ordinaire reste celui de l'objet tenu. En solo, la phrase le dit (« sur une pierre que je pose au sol », `poseLObjetDuSort`) : en combat, l'objet du sort se pose aux pieds du personnage (`poserLaZoneEnSolo`, qui choisit l'activation qui pose l'objet) ; hors du plan d'un combat, le récit garde la lumière là où l'objet est posé, comme pour toute zone posée sur un objet de sort (V4-108).
- Les entrées de couverture de Lumière et Flamme éternelle partent.

## Fait, quarantième lot : la Toile d'araignée sans appui (30 décembre)

- **L'appui** : la zone le déclare (`needs_support`, sur l'objet d'un sort seulement). Le plan du combat est vu de dessus : une case sans obstacle peint est un sol. La toile tient dès qu'une case sous le cube est un sol, ou qu'un mur, une paroi ou un obstacle haut est dans le cube ou contre lui (`zoneAppuyee`, `toileSansAppui.ts`). Sinon, au-dessus du vide ou de l'eau seulement, elle s'effondre.
- **L'effondrement** : à la pose ou au déplacement de l'objet du sort (`apparitionDesZonesDeLObjet`, à la table comme en solo), la marque `effondree:<lanceur>` se pose sur l'objet et le journal le dit ; reposée sur un appui, la marque part. Au début du prochain tour du lanceur, le sort prend fin, la concentration aussi, et l'objet quitte le plan (`effondrerLesZonesDe` : `debutDeTour` à la table, `feuxAuDebutDuTourDuPj` en solo).
- L'entrée de couverture de la Toile part.

## Fait, quarante et unième lot : Croissance d'épines, le sol piégé à reconnaître (30 décembre)

- **Le camouflage** : la zone le déclare (`camouflaged` : le DD, figé à la pose, et les compétences qui le percent, ici Perception et Survie ; sur l'objet d'un sort seulement). Ce que chaque créature sait vit en marques `reconnu:<ligne>` sur l'objet du sort (`solPiege.ts`, `solPiegeTable.ts`).
- **Qui la sait** : à la pose, le lanceur et toute créature du combat qui n'est ni aveuglée ni inconsciente (une fois : l'objet déplacé ne refait pas les marques). Une créature que la zone frappe la sait ensuite. Une autre doit **Chercher**.
- **Chercher à la table** : l'action de base « Chercher » joue enfin : elle déplie les cinq compétences de Sagesse du SRD, paie l'action, et le serveur lance le dé (le jet se range sans DD ni verdict). Le total se dit ; un sol piégé du plan que le test perce (bonne compétence, DD atteint) est reconnu, sinon « Le MJ dit ce qu'on trouve ».
- **L'écran des personnes qui jouent** (règle 5, filtré avant l'envoi) : une zone camouflée que son personnage n'a pas reconnue ne part pas (`zonesCacheesA` dans `lireZonesDuPlan`), et son objet arrive masqué comme un adversaire caché (« Quelqu'un », sans position ni états, `playerCombatView`). Le MJ voit tout.
- En solo, la personne qui joue est le MJ de sa partie et voit le plan entier ; seul le personnage pose ces zones, et il les connaît.
- L'entrée de couverture de Croissance d'épines part.

## Fait, quarante-deuxième lot : Lévitation, la hauteur sur le plan (30 décembre)

- **L'effet** porte deux modificateurs : `levitation.max_m` (6 m, lu par la fiche : `levitationMaxM`) et `fly.hover` (vol stationnaire : ni chute À terre, ni Neutralisée).
- **À la table**, les flèches de hauteur de la capsule (V4-182) portent la créature sans vitesse de vol, jusqu'à 6 m. La marque `suspendu` s'ajoute à `en_vol:<m>` (`enVol.ts`) :
  - elle ne tombe pas (`chuteALaTable`) ;
  - elle avance comme si elle grimpait, en prenant appui (un mètre de plus par mètre sans vitesse d'escalade) ;
  - elle passe au-dessus du vide et de l'eau peints.
  - Sa propre Lévitation se paie sur son déplacement. Celle d'un autre lanceur se change par le MJ, sur l'action de ce lanceur ; la personne qui joue la cible ne la change pas.
  - Le sort fini, au début du tour suivant, elle redescend doucement au sol, sans chute (`descentesDouces`, dans `debutDeTour`). À la fin du combat, la marque part avec la hauteur.
- **En solo**, la phrase (« je m'élève de 4 m ») l'élève sans vitesse de vol, à 6 m au plus (`etatDeVolApres`, `levitation`). La hauteur porte la marque `levitation` dans la scène : la créature ne tombe pas, et le sort fini, elle redescend doucement (`finDeLaLevitation`).
- L'entrée de couverture de Lévitation part.

## Fait, quarante-troisième lot : Forme gazeuse, les ouvertures et les liquides (30 décembre)

- **Les ouvertures les plus étroites** : une porte fermée, même à clé ou sous Verrou magique, n'arrête pas le nuage de brume. En solo, le DD fin d'une serrure ou d'une chose à forcer tombe au plus bas (« par les interstices (Forme gazeuse) », `fineDc`) : la porte ne s'ouvre pas, il la traverse. Le plan de combat ne peint pas d'interstices : un mur peint reste un mur.
- **Les liquides, des surfaces solides** : en solo, le nuage n'entre pas dans l'eau (ni nage, ni noyade, `dansLEauApres`) et la glace fine ne cède pas sous lui. Sur le plan, l'eau peinte se traverse sans nager (`combatPositions`).
- L'état se lit `forme_gazeuse` (`sousFormeGazeuse`, `formeGazeuse.ts`). L'entrée de couverture de Forme gazeuse part.

## Fait, quarante-quatrième lot : le glyphe à sort (30 décembre)

- **Glyphe de garde, variante « Glyphe à sort »** (`stores_spell` sur l'effet `set_trap`) : la phrase du lancer nomme un sort connu ou préparé du 3e niveau au plus, pas au-dessus de l'emplacement du glyphe, dont la charge vise une créature ou une zone (`sortRangeDansLaPhrase`, `sortRangeAdmis`, noyau `glypheASort.ts`). Le sort rangé se lance avec le glyphe : son emplacement est dépensé (`rangerLeSortDuGlyphe`, service `glypheASort.ts`). Le piège garde `sort.range` (clé, nom, niveau, bonus d'attaque des sorts du lanceur).
- **Au déclenchement** (`frapperAvecLePiege`, donc en solo, au pas sur le plan et pour le MJ) : la charge du sort rangé, lue sur sa fiche résolue dans le ruleset de la campagne, joue à la place de l'explosion sur la seule créature qui déclenche, avec le DD, le bonus d'attaque et le niveau figés à la pose, sans Concentration (`chargeDuSortRange`). Choix : un sort de zone ne touche que cette créature (le glyphe se déclenche sur elle). Une fiche introuvable : le MJ tranche.
- **Où** : en solo (`mondeRepondAuxSortsSolo`) et quand le MJ lance le sort à la table (`featureActivation`, la phrase du lancer).
- **Reste** : le glyphe tracé par une personne qui joue à la table (le bloc « Pièges » est réservé au MJ ; il faut une écriture signée, donc une migration) : lot suivant.

## Fait, quarante-cinquième lot : le glyphe d'une personne qui joue (30 décembre)

- **À la table, une personne qui joue trace son glyphe** comme le MJ : il va dans les pièges du lieu de la scène, sur l'objet que la phrase du lancer nomme, explosif ou à sort. Le bloc « Pièges » lui restant fermé (ni lecture ni écriture), le moteur signe le piège (genre `glyphe`, `zEngineSpellTrapPlace`) et la base l'ajoute (`engine_place_spell_trap`, migration `20261230140000`) : seulement un piège posé par un sort, avec le premier identifiant libre ; le bloc est créé s'il n'existe pas ; le lanceur connaît ses détections (`poserLePiegeDuSortSigne`).
- L'entrée de couverture de Glyphe de garde part : le sort est entièrement joué.

## Fait, quarante-sixième et dernier lot : Animation des morts à la table (30 décembre)

- **L'emprise de 24 heures suivie par le moteur à la table**, sans page : chaque mort-vivant animé est noté sur l'état de jeu de son lanceur (`morts_animes`, champ jsonb facultatif, sans migration) avec son nom (« Squelette 2 », la numérotation continue), sa sorte et la minute du monde de la scène où l'emprise finit (`animesALaTable`, `echeanceEnClair`, `animerDesMortsALaTable`). Le lancer dit l'échéance en clair. En combat, les lignes viennent toujours de la convocation.
- **Réaffirmer l'emprise** : une variante de la fiche jouable (« Réaffirmer l'emprise ») reprend ceux qui obéissent encore, les plus proches de l'échéance d'abord, quatre au 3e niveau et deux de plus par niveau, sans en animer de nouveau.
- **L'échéance** (`echeancesALaTable`) se lit quand le MJ fait passer un jour (« Un jour passe »), après un repos court ou long, et à chaque nouveau lancer : les morts-vivants échus quittent la liste et cessent d'obéir (la phrase va au journal par la note de l'état de jeu). En combat, le MJ voit leurs lignes changer de camp ; une personne qui joue ne réécrit pas les lignes, la phrase le dit au MJ. Coût (QUOTAS) : « Un jour passe » lit en plus l'état de jeu de chaque PJ, un repos celui du personnage.
- Choix : à la table, les morts-vivants n'ont pas de page du wiki (le MJ garde la main sur ce qui vit hors combat) ; en solo, ils gardent la leur.
- **Ticket terminé** : tous les sorts des niveaux 0 à 3 du SRD sont jouables (`docs/couverture-srd.md`).
