# Couverture des règles générales du SRD 5.2.1

**Relevé du 9 décembre 2026**, à la main, tenu à jour par les tickets qu'il cite. Demande de l'auteur : la fabrication d'objets n'avait aucun ticket, d'autres règles pouvaient être dans le même cas.

`docs/couverture-srd.md` (engendré par `scripts/couverture-srd.ts`) ne compte que les **fiches** : aptitudes, dons, sorts, objets, armes, armures, classes, espèces, monstres, états. Les **règles générales**, celles des chapitres « Jouer une partie », « Équipement », « Boîte à outils » et du glossaire, n'y figurent pas. Ce document les suit, chapitre par chapitre.

**Méthode et limite.** Le texte du SRD (`data/srd/en-source/srd-5.2.1-en.txt`, `data/srd/fr-source/srd-5.2.1-fr.txt`) a été parcouru en entier ; chaque règle a été cherchée dans `src/core` et `src/server` par ses mots, et dans tous les backlogs, PR 265 comprise (V4-71 à V4-88). L'état vient de cette recherche et de l'inventaire V4-30 (`docs/audit/2026-12-09-inventaire-regles-jouables.md` §3 et §4), pas d'un essai en jeu : **chaque ticket commence par vérifier l'état de ses règles** et corrige sa ligne ici.

**Les états.** *Jouée* : le moteur l'applique. *En partie* : un morceau manque, dit dans la ligne. *Rien* : aucun code. La dernière colonne dit qui s'en charge ; « — » : rien à faire.

Le SRD 5.2.1 ne contient ni bastions ni activités de temps mort autres que la fabrication.

## 1. Jouer une partie

| Règle | État | Ce qui existe ou manque | Ticket |
|---|---|---|---|
| Tests de d20, avantage, maîtrise, expertise | Jouée | `action.ts`, `sheet.ts` | — |
| DD choisi par le moteur, réussite automatique | Jouée | `fineDc.ts`, `checkDifficulty.ts` (ADR 0104) | — |
| Perception passive | Jouée | `perception.ts`, `sheet.ts` | — |
| Inspiration héroïque | Jouée | gain et relance (`restEffects.ts`, `checkRolls.ts`) | — |
| Initiative, surprise | Jouée | ADR 0121 | — |
| Action, action bonus, déplacement, Attaque supplémentaire | En partie | en solo un tour n'est qu'un geste | V4-64 |
| Réactions, attaques d'opportunité | Jouée | solo : les PNJ frappent le personnage qui sort de leur allonge (tout le pas compte), Parade et les réactions « +N à la CA » jouées par le serveur, Bouclier contre une attaque d'opportunité, concentration d'un PNJ touché (`opportunite.ts`), attaque d'opportunité du personnage sur un PNJ qui fuit ou sort de son allonge (carte du fil) ; table : la question sous la ligne de qui peut frapper (`opportunitesTable.ts`) ; une annulation rend la réaction | V4-65 |
| Esquiver, Se désengager, Foncer, Aider | Jouée | solo : les quatre phrases reconnues sans modèle en combat, payées sur le tour (action, ou action bonus par la Ruse) ; Esquiver = marque `dodging` (désavantage aux attaques, avantage aux sauvegardes de Dextérité, jusqu'au début de son tour), aussi pour les PNJ ; un allié aidé attaque avec l'avantage, un PNJ allié sans attaque aide le personnage (`actionsCommunes.ts`) ; table : boutons de la joueuse et menu du MJ, Aider = marque `aide:<aidant>` sur l'allié | V4-66 |
| Se tenir prêt | Jouée | solo : « je me tiens prêt à… » lu sans modèle en combat (déclencheur en liste fermée : approche, attaque, sort, sortie ; action : attaque, recul, sort), l'action payée, un sort préparé dépense son emplacement et tient par la concentration ; le tour des PNJ surveille et joue la réaction ; perdue au début du tour suivant ; un garde qui défend se tient prêt et frappe le personnage qui entre dans son allonge (`actionPreparee.ts`) ; table : bouton « Se tenir prêt… » et rappel au MJ « frapper / pas encore » (`sePreparerTable.ts`) | V4-67 |
| Lutte, bousculade, attaque à mains nues | Jouée | solo : « je l'empoigne », « je le pousse (à terre) », « je me dégage », « je me relève », « je le lâche », reconnus sans modèle en combat ; sauvegarde de Force ou de Dextérité (la meilleure) contre 8 + Force + maîtrise, dés du serveur ; Empoigné garde sa source ; traîner sa prise à demi-vitesse, ramper à terre ; un garde qui veut arrêter empoigne puis jette à terre, un PNJ empoigné se dégage, un PNJ à terre se relève (`lutte.ts`, `lutteSolo.ts`) ; table : états posés à la main par le MJ | V4-68 |
| Attaquer, Magie, Chercher | Jouée | | — |
| Se cacher | Jouée | solo et table : refusé en mots quand aucun ennemi n'est privé de la vue par un abri aux trois quarts ou total ou par l'obscurité (`cache.ts` `conditionPourSeCacher`), sinon Discrétion contre DD 15 (`data/srd/actions-2024.json`) ; l'action payée (l'action bonus par la Ruse), un refus à découvert ne coûte rien | V4-90, V4-183 |
| Influencer | Jouée | solo : la demande lue en liste fermée (`DEMANDES_FR`) × l'attitude (amitié ressentie, camp) × le but et l'état de combat (`influence.ts`) : accordée ou refusée sans test, sinon DD 15 ou l'Intelligence, avantage si amicale, désavantage si hostile ; Dressage sur Bête ou Monstruosité. Table : bouton « Influencer… », attitude d'après le camp, le MJ accorde ou refuse sans test. Tromper ou persuader demande une créature qui comprend (ligne « Langues »). Un échec fait attendre la même demande de la même manière : 24 heures de jeu en solo, le reste du combat à la table | V4-90, V4-183, V4-185 |
| Étudier | Jouée | la compétence de savoir suit le type de la créature (`etudier.ts`, table des domaines dans les données) ; un test réussi découvre ses traits, actions puis CA et PV dans la fiche découverte ; table : bouton « Étudier… » (DD moyen) | V4-90 |
| Utilisation, interaction gratuite avec un objet | Jouée | l'interaction gratuite est comptée dans le budget du tour (clé `interaction`), la seconde paie l'action ; solo : phrases en liste fermée (`INTERACTIONS_FR`) ; table : case « Interaction » de la capsule du tour et menu « Utiliser… ». équiper ou ranger une arme depuis la fiche pendant son tour la coche aussi ; un bouclier prend l'action Utiliser, une armure des minutes (données du SRD) | V4-90, V4-183, V4-185 |
| Effets simultanés (qui choisit l'ordre) | Jouée | chaque personnage pose d'avance sa préférence (soins d'abord, dégâts d'abord, ordre d'arrivée : `ordre_des_effets`, pastilles sous la capsule du tour et sous l'en-tête solo), lue par les effets de chaque tour quand deux tombent ensemble ; le MJ pose celle d'un monstre sur sa ligne | V4-90, V4-183, V4-185 |
| Lumière vive, faible, ténèbres ; visibilité réduite ou nulle | Jouée | `perception.ts`, `planView.ts` (V3.2-139) | — |
| Vision dans le noir, vision aveugle, perception des vibrations, vision véritable | Jouée | `perception.ts` | — |
| Abri | Jouée en solo | calculé quand les positions sont posées sur le plan ; sans positions, le mobilier de la pièce (ses éléments, son nom, le nom du lieu : comptoir, tonneaux, caisses ; meurtrières pour trois quarts, mots dans `armes-et-armures-2024.json`) abrite une cible qui n'est pas au contact de l'attaquant, pour le personnage comme pour les PNJ (`abriSansPlan`, `abriDuLieuSansPlan`) | V4-93, V4-188 |
| Attaquant ou cible qu'on ne voit pas | Jouée | états Aveuglé et Invisible (`coverage.ts`) | — |
| Coup critique, types de dégâts, résistance, vulnérabilité, immunité | Jouée | `action.ts`, `adjustDamage` | — |
| Points de vie temporaires | Jouée | `tempHp.ts` | — |
| 0 PV, jets contre la mort, stabilisation, mort directe | Jouée | `deathSaves.ts` | — |
| Assommer une créature | Jouée en solo | « je l'assomme » sur un coup de corps à corps qui mettrait à 0 PV : 1 PV et Inconscient (`knock_out` de `deal_damage`, `turn.ts`) ; un ennemi assommé ne compte plus au combat. Restent : la table, le réveil par des soins ou après un repos court | V4-93, **V4-189** |
| Repos court, repos long, dés de vie | Jouée | `shortRest.ts`, `sleepRest.ts`, `sleepInterrupt.ts` | — |
| Portée normale et longue, attaque à distance au contact | Jouée en solo | désavantage au-delà de la portée normale, refus au-delà de la longue, désavantage avec un ennemi debout au contact (`armesEtArmures.ts`, `tirDuPj.ts`) ; distance du plan, sinon de la zone. Reste la table | V4-93, **V4-189** |
| Munitions, chargement, lancer, allonge | En partie | solo : une munition par tir retirée du sac, refus sans munition, la moitié rendue à la fin du combat ; Chargement : une attaque par action (sauf Expert en arbalète) ; Lancer : « je lance ma dague » prend la portée de lancer ; arme lourde : désavantage sous 13 (fiche, partout). Restent la table, l'arme lancée qui reste au sol, l'allonge du personnage pour l'attaque d'opportunité | V4-93, **V4-189** |
| Arme improvisée | Dans le noyau | 1d4, sans maîtrise, portée de lancer 6/18 m (`ARME_IMPROVISEE`, chiffres dans les données) ; aucune phrase ne la joue encore | V4-93, **V4-189** |
| Combat monté, combat sous l'eau | Jouée | sous l'eau, en solo : corps à corps sans vitesse de nage ni arme perforante au désavantage, tir raté d'office au-delà de la portée normale, désavantage en deçà ; Résistance au feu pour le personnage plongé et quiconque se bat au contact avec lui, et pour toute ligne marquée `sous_l_eau` (`cleesSousLEau`, lue par `applyResolvedEffects`). Combat monté en solo, par la phrase : monter et mettre pied à terre pour la moitié de la vitesse (monture à 1,5 m, d'une taille de plus), monture contrôlée (dressée, même camp) sans tour à elle, qui porte le cavalier à sa vitesse et ne prend que Foncer, Se désengager ou Esquiver ; monture libre qui garde son tour ; chute DD 10 de Dextérité (monture poussée, l'un des deux À terre) (`combatsParticuliers.ts`, `selleSolo.ts`, ADR 0175). À la table (esquisses 1A, 3A) : « Monter… » dans les actions de la ligne, monture contrôlée sautée au tour et en retrait sous son cavalier, ordres Foncer / Se désengager / Esquiver, bascule Contrôlée / Libre du MJ, jetons liés sur le plan, chute DD 10 dans la fenêtre de sauvegarde (PNJ jetée au serveur), marque « Sous l'eau » posée par le MJ (`selleALaTable.ts`) ; le cavalier qui quitte la selle retombe à 1,5 m ; en solo, le PNJ monte de lui-même | V4-93, **V4-188** |
| Briser un objet (CA, PV, seuil de dégâts) | Dans le noyau | CA selon la matière, PV selon la taille et la solidité, immunités, seuil de dégâts, même forme que les pans de mur (`profilDObjet`, `frapperUnObjet`) ; forcer reste un test (`fineDc.ts`). Reste à viser un objet en jeu | V4-93, **V4-189** |
| Sauter, grimper, nager, ramper, terrain difficile | Jouée | coût par mètre cumulé (`deplacement.ts`, chiffres dans `data/srd/deplacement-2024.json`) ; solo sur le plan : « je grimpe / nage / saute par-dessus… », plus court chemin au coût (zones, sol du lieu, tas et débris), saut d'après la fiche avec ou sans élan, Acrobaties DD 10 à l'atterrissage en terrain difficile ; table : ramper et terrain difficile comptés au pas, l'allure choisie sous la capsule du tour (Marcher, Grimper, Nager, Voler) et « Sauter… » (longueur ou hauteur, élan, portée vérifiée par le serveur).; en solo un meuble bas (hauteur connue) demande Athlétisme DD 10, trop haut refuse le saut, l'élan veut 3 m libres derrière ; à la table, pinceaux eau (nage), paroi (escalade) et vide (refusé à pied), Acrobaties DD 10 à l'atterrissage par la fenêtre des sauvegardes. à la table aussi, obstacle bas (Athlétisme DD 10, raté : revient devant) et haut (pas de saut), trace d'élan de 3 m. Reste le Mur d'épines en solo | V4-91, V4-182, **V4-186** |
| Voler, vol stationnaire, chuter en vol | Jouée | solo : « je m'envole (à 6 m) », « je vole vers… », « je me pose » ; à terre ou neutralisé en l'air, la chute (1d6 par 3 m) ; table : « Voler » sous la capsule du tour, hauteur ▲▼ payée en mètres de vol, badge sur le jeton, fenêtre de chute des deux côtés (dés de l'app, vrais dés ; posé sans dommage pour un vol stationnaire, par le MJ). Reste le Mur de vent qui laisse passer qui vole | V4-91, V4-182, **V4-186** |
| Se relever, espace occupé, traverser l'espace d'une créature | Jouée | se relever et ramper (V4-68) ; traverser : un ennemi de sa taille barre le passage du personnage en solo, une créature non alliée est un terrain difficile (solo et table) ; on ne s'arrête pas sur une place occupée (`freePlaces`) ; les PNJ du solo lisent aussi les zones de terrain difficile et l'espace des autres | V4-91, V4-182 |
| Les quinze états | En briques (V4-105) | Empoigné et À terre joués en entier (V4-68) | V4-56 |
| Épuisement | Jouée | le niveau se compte (faim, route, repos, maladie) ; la fiche du PJ retranche 2 par niveau à chaque test d20 (attaque, sauvegarde, test, initiative, jet contre la mort) et 5 pieds par niveau à la Vitesse (`appliquerLEpuisement`) ; un PNJ porte la marque `epuisement:<n>` sur sa ligne, lue par tous ses jets d20 (`resoudreJetPnj`, sauvegardes, attaques) et sa Vitesse | V4-56, V4-94 |
| Concentration | Jouée pour le personnage | absente pour les PNJ lanceurs | V4-60 |
| Sorts : emplacements, composantes, rituels, zones, durée | En partie | | V4-55 |
| Téléportation, télépathie, métamorphose, illusions, possession | Selon l'effet | ce sont des effets de fiches | V4-54, V4-55, V4-60 |
| Expérience, montée de niveau, multiclassage | Jouée | `experience.ts`, `sheet.ts` | les classes : V4-70 et suivants |
| Alignement, langues | Sans règle chiffrée | notés sur la fiche | — |

## 2. Équipement

| Règle | État | Ce qui existe ou manque | Ticket |
|---|---|---|---|
| Pièces et monnaie | Jouée | `currency.ts` | — |
| Acheter, vendre, revendre à moitié prix | Jouée | `trade.ts` (ADR 0110) | prix selon le lieu : V4-83 à V4-88 |
| Armes et bottes d'arme | Jouée | `weaponMastery.ts` | — |
| Armure : sans formation, Force minimale, désavantage en Discrétion, temps pour l'enfiler | Jouée | la fiche dérivée les lit (`effetsDeLArmure`) : vitesse réduite de 3 m, désavantage en Discrétion, sans formation désavantage à tout d20 de Force et de Dextérité et aucun sort, bouclier sans formation sans CA ; rien n'est stocké. Le temps d'enfiler : V4-185. Reste l'armure de mithral, qui lève Force et Discrétion | V4-93, V4-185, **V4-189** |
| Outils : test avec un outil, maîtrise, avantage si la compétence est maîtrisée, DD de l'entrée « Utilisation » | Jouée | `outils.ts` : maîtrise de l'outil (fiche dérivée `toolProficiencies`) ajoute le bonus, avantage si la compétence l'est aussi ; les 36 outils et leurs DD d'utilisation dans `data/srd/actions-2024.json` ; solo : les outils de voleur jouent sur le jet, plus sur le DD ; table : menu « Utiliser… » | V4-90 |
| Capacité de charge | Jouée | `encumbrance.ts` | — |
| Nourriture, boisson, logement | Jouée | `priceList.ts`, `survival.ts` | V4-80 |
| Faim et soif | Jouée | `survival.ts` (V3.2-106) | — |
| Montures et véhicules en voyage | Jouée | `src/core/voyage` (ADR 0139) | — |
| Train de vie (dépenses par jour) | Jouée | `trainDeVie.ts` : réglage de la partie, dû jour par jour, réglé toutes les sept nuits, la nuit d'auberge déduite, une bourse courte fait vivre au palier payable ; le palier vécu va au récit (V4-97) | — |
| Personnes à gages | Jouée | `gages.ts` : engager un présent dont le métier convient (2 po qualifié, 2 pa sinon), payé chaque soir, parti si impayé ou hostile, suit le personnage ; porteur (charge), garde (veille de nuit), guide (avantage en Survie) ; l'aide à fabriquer attend V4-89 | V4-97 |
| Sorts payants | Jouée | `sortsPayants.ts` : prix de la table plus composantes, selon village, bourgade ou ville ; le sort se lance par l'exécuteur unique (V4-97) | — |
| Objets magiques : harmonisation, charges, « à l'aube », parchemin, objet intelligent | Rien (0 %) | | V4-59 |
| Identifier un objet magique | Jouée | `src/core/rules/identification.ts` (données `data/srd/maledictions-2024.json`) : une ligne du sac `identified: false` ne garde que son apparence (« Fiole au contenu inconnu », « Anneau »…) ; son identité est rangée à part, lue par le MJ seul (`inventory_item_secrets`) ; s'en servir la révèle (sans la malédiction) ; un repos court à l'étudier (un objet par repos), le sort Identification ou goûter une potion la révèle, à la table (pastille « Étudier », « Goûter ») et en solo (phrase du tour, sort) ; le MJ coche « inconnu de … » sur la ligne. Un objet ramassé ne devient pas inconnu tout seul | V4-95 |
| Fabriquer : objets ordinaires, potions de guérison, parchemins, objets magiques | Rien | | **V4-89** |
| Babioles (table) | Rien | sans effet de règle | — |

## 3. Boîte à outils

| Règle | État | Ce qui existe ou manque | Ticket |
|---|---|---|---|
| Allure de voyage, terrain, routes | Jouée | `src/core/voyage/terrain.ts`, `vitesse.ts` | — |
| Créer un historique | En partie | formulaire maison | V4-58, V4-63 |
| Malédictions, créatures et objets maudits | Jouée | `src/core/rules/maledictions.ts` : les quatre objets maudits du SRD (armure de vulnérabilité, hache du berserker, armure démoniaque, bouclier d'attraction des projectiles) ; l'identification tait la malédiction, l'harmonisation (ou l'armure enfilée) la déclenche, rompre le lien ou ôter l'armure est refusé tant qu'elle tient, Délivrance des malédictions la lève ; le MJ pose une malédiction du SRD (possession démoniaque) ou écrite dans le vocabulaire commun, avec sa fin (Délivrance, durée, sauvegarde au repos long), onglet « Malédiction » des afflictions. Armure démoniaque : Désavantage contre les démons (attaques, sauvegardes) ; Hache : JS de Sagesse DD 15 quand on est blessé (personnage, ou PNJ du wiki lié à la hache), sinon la fureur (conduite tirée à chaque tour) ; Bouclier : sur le plan, en solo et à la table, les tirs attirés | V4-95 |
| Contagions magiques (trois exemples) | Jouée | `src/core/rules/afflictions.ts` (données `data/srd/afflictions-2024.json`) : incubation, aube, repos long, crise, onguent, remèdes, immunité ; propagation (émanation au début du tour, contact à l'empoignade), convalescence ; le MJ expose (page Afflictions, « Un jour passe », « Trois jours de repos ») ; l'épidémie d'une ville vers un personnage reste au MJ | V4-94 |
| Froid et chaleur extrêmes, eau profonde, eau glaciale, altitude, glace, vent fort, fortes précipitations | Rien | la météo se calcule (`src/core/weather`), sans effet de règle | **V4-92** |
| Chute, feu, suffocation | Rien | | **V4-92** |
| Déshydratation, malnutrition | Jouée | `survival.ts` | — |
| Peur et tension mentale | Jouée | `afflictions.ts` : `effrayer` (effets en plus), `grandStress`, effets prolongés court, long, indéfini et leur fin ; le MJ les déclenche ; en solo, rien sans une règle qui les cite | V4-94 |
| Poisons : acheter, récolter, appliquer ; quatorze exemples | En partie | `afflictions.ts` : les quatorze poisons et le poison basique, par leur voie (DD, durée, répétition, minuit, réveil, soins bloqués), arme enduite, récolte ; solo : « j'enduis », « je bois », « je recueille le poison » ; à la table : Gestes du MJ et page Afflictions. L'achat attend le marché noir | V4-94 (achat : V4-88 ; plantes toxiques : V4-77) |
| Pièges : détecter, désamorcer ; huit exemples | En partie | `src/core/rules/pieges.ts` (données `data/srd/pieges-2024.json`, huit fiches, quatre tranches de niveaux) : palier, effet dans le vocabulaire commun, détection, neutralisation (sans test, objet, sort, test dont l'échec déclenche), réarmement ; bloc « Pièges » du lieu, réservé au MJ. Solo : la fouille remarque, entrer sur un piège au sol ou ouvrir un objet piégé le déclenche, « je désarme », « je cale une pointe de fer », « je coupe le fil », « je me libère du filet ». À la table (esquisse C) : le bloc « Pièges » du lieu (poser, dire repéré, neutraliser, réarmer, déclencher sur des personnages) ; en combat, le piège se peint sur des cases du plan et un jeton qui y entre le déclenche au serveur, personnage joueur (sauf s'il l'a repéré) ou créature du MJ (sa sauvegarde par son bloc de stats) ; les cases d'un piège repéré se voient de toute la table. « Déclencher » vise aussi les créatures du combat. La pierre qui roule continue : à chaque round, le MJ désigne qui est sur son chemin, jusqu'à « Le rocher s'arrête ». En solo, la pierre balaie aussi les créatures du combat, puis s'arrête. Le piège joue au pas même écran du MJ fermé (lecture et écriture signées, ADR 0178) | **V4-96** |
| Budget de rencontre | Jouée | `encounter.ts` (outil du MJ) | — |
| Fabrication d'objets magiques | Rien | | **V4-89** |

## 4. Monstres

| Règle | État | Ce qui existe ou manque | Ticket |
|---|---|---|---|
| Lire un bloc de stats, recharge, attaques multiples, actions légendaires, repaire | En partie (17 % des monstres) | | V4-60, V4-65 |

## 5. Les tickets nés de ce relevé

V4-89 (fabriquer), V4-90 (les actions qui restent et les outils), V4-91 (se déplacer autrement, suite en V4-182 puis V4-186), V4-92 (les dangers du milieu), V4-93 (l'emploi des armes et des armures, les combats particuliers), V4-94 (poisons, contagions, peur), V4-95 (malédictions, objets maudits, identifier un objet), V4-96 (pièges), V4-97 (train de vie, personnes à gages, sorts payants).
