# ☐ V4-172 — Le moine complet, niveaux 1 à 20, Credo de la Paume compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Neuvième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134), l'occultiste (V4-136), le paladin (V4-146), le barde (V4-145) et le druide (V4-167). Le relevé du 12 décembre donne 5 aptitudes jouables sur 26 (`docs/couverture-srd.md`, « Moine ») : Défense sans armure, et quatre jouées en code (sous-classe, Amélioration de caractéristique, Attaque supplémentaire, Faveur épique). Une fois le ticket fait, un moine du Credo de la Paume se joue du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi le moine maintenant.** L'auteur (12 décembre) : avancer les tickets du bloc « Toutes les règles jouables » ; le clerc (V4-171) et le rôdeur (V4-173) se font en parallèle.

**Le cœur : la frappe à mains nues devient une arme de moine.** Aujourd'hui la Frappe à mains nues ne vit qu'en solo, avec des dégâts fixes (1 + Force) ; à la table elle n'est pas proposée. Règles 2024 à jouer (Arts martiaux, niveau 1), tant que le moine ne porte ni armure ni bouclier et ne tient que des armes de moine :
- **Armes de moine** : les armes courantes de corps à corps et les armes de guerre de corps à corps Légères.
- **Dé d'Arts martiaux** : 1d6 (1), 1d8 (5), 1d10 (11), 1d12 (17) à la place des dégâts de la frappe et des armes de moine (colonne `martial_arts_die`).
- **Attaques lestes** : Dextérité au lieu de Force pour l'attaque et les dégâts, et pour le DD de la Lutte et de la Bousculade (V4-68).
- **Frappe à mains nues en action Bonus.**
- La frappe à mains nues se propose aussi à la table, pour toute créature (1 + Force, sans dé, hors moine).

**Le Credo** (niveau 2) : points de Credo selon la colonne `focus_points`, rendus au repos court ou long ; DD = 8 + Sagesse + maîtrise.
- **Déluge de coups** : 1 point, deux frappes à mains nues en action Bonus (trois au niveau 10, Credo accru).
- **Patience défensive** : Désengagement en action Bonus ; ou 1 point pour Désengagement et Esquive (V4-66), et au niveau 10 des PV temporaires égaux à deux dés d'Arts martiaux.
- **Porté par le vent** : Pointe en action Bonus ; ou 1 point pour Désengagement et Pointe, saut doublé ; au niveau 10, une créature consentante de taille G ou moins emportée, sans attaque d'opportunité.

**Les autres règles qui manquent**, d'après le relevé :
- **Déplacement sans armure** (2) : Vitesse + la colonne `unarmored_movement_bonus` sans armure ni bouclier.
- **Métabolisme surnaturel** (2) : à l'Initiative, tous les points de Credo rendus et des PV égaux au niveau de Moine + un dé d'Arts martiaux ; une fois par repos long (comme la recharge à l'Initiative de V4-109).
- **Déviation d'assaut** (3) : Réaction quand une attaque touche avec des dégâts contondants, perforants ou tranchants (tous types au niveau 13, Parade énergétique) : − (1d10 + Dex + niveau de Moine) ; ramenés à 0, 1 point pour renvoyer deux dés d'Arts martiaux + Dex sur une créature (JS de Dextérité), même type.
- **Chute ralentie** (4) : Réaction, dégâts de chute − 5 × niveau de Moine (la chute de V4-110).
- **Frappe étourdissante** (5) : une fois par tour, à la touche d'une arme de moine ou à mains nues, 1 point : JS de Constitution, Étourdi jusqu'au début du tour suivant du moine ; réussi : Vitesse moitié et prochaine attaque contre la cible avec Avantage.
- **Frappes renforcées** (6) : dégâts de force au choix pour la frappe à mains nues.
- **Esquive totale** (7) : comme le roublard, sauf Neutralisé.
- **Mouvement acrobatique** (9) : surfaces verticales et liquides sans armure (capacités de monde, V4-110).
- **Autosubsistance** (10) : à la fin de chaque tour, retirer Charmé, Effrayé ou Empoisonné ; pas d'Épuisement par la faim ou la soif.
- **Survivant discipliné** (14) : maîtrise de toutes les sauvegardes ; 1 point pour rejouer une sauvegarde ratée.
- **Credo parachevé** (15) : à l'Initiative sans Métabolisme, remonter à 4 points.
- **Défense supérieure** (18) : au début du tour, 3 points, Résistance à tous les dégâts sauf force, 1 minute, fin sous Neutralisé.
- **Esprit et corps** (20) : Dextérité et Sagesse + 4, maximum 25.
- **Credo de la Paume** : Technique de la Paume (3 : à chaque touche d'une attaque de Déluge de coups, Hésitation — pas d'attaque d'opportunité jusqu'à son tour —, Bourrade — JS de Force ou repoussée de 4,50 m —, ou Renversement — JS de Dextérité ou À terre), Plénitude physique (6 : action Bonus, dé d'Arts martiaux + Sagesse PV, au moins 1, Sagesse fois par repos long), Foulée preste (11 : Porté par le vent aussitôt après une autre action Bonus), Paume vibratoire (17 : à la touche à mains nues, 4 points, vibrations pendant autant de jours que le niveau de Moine ; y mettre fin par une action ou à la place d'une attaque : JS de Constitution, 10d12 force, moitié si réussi ; une seule créature à la fois).

**À faire.** En solo, la phrase choisit (« je donne un déluge de coups au garde », « je le renverse », « je dévie le coup ») ; à la table, **esquisses d'abord** pour chaque geste nouveau, et le choix de l'auteur.

**Critères d'acceptation**
- [x] Le relevé régénéré donne le moine à 26 / 26, ou nomme chaque morceau sorti en ticket.
- [x] Un moine de la Paume de niveau 20 joue un combat solo complet : frappes à mains nues au dé d'Arts martiaux et à la Dextérité, Déluge de coups et Technique de la Paume, Frappe étourdissante, Déviation d'assaut, Métabolisme surnaturel à l'Initiative, Défense supérieure, Paume vibratoire.
- [x] À la table, la frappe à mains nues se propose, et le moine joue Déluge de coups et Frappe étourdissante selon l'esquisse choisie.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-66 (Esquiver, se Désengager, Foncer), V4-68 (Lutte et Bousculade), V4-109 (réactions et recharge à l'Initiative), V4-110 (chute et capacités de monde), V4-113 (pousser).

## Ce qui a été fait

- **La frappe à mains nues est une arme** (ADR 0170) : `martial_arts.die` sur la fiche (sans armure ni bouclier), `frappeDuMoine` dans `armeDuPersonnage("unarmed")`, propriété `martial-arts` lue comme Finesse ; une arme de Moine prend le dé d'Arts martiaux s'il fait mieux ; Frappes renforcées (force). Attaques lestes : Lutte et Bousculade à la Dextérité (`modDeLutte`).
- **Fiches** (`data/srd`) : les 26 aptitudes du moine et du Credo de la Paume ont un bloc jouable ; nouvelles cibles `martial_arts.die`, `empowered_strikes`, `jump.double`, `speed_halved` ; capacités de monde `fall.reduce` (Chute ralentie) et `sustenance.none` (Autosubsistance) ; brique de réaction `reduce_damage` et filtre `trigger.damage_types` (éditeur de règles compris).
- **Solo, par la phrase** (`moineSolo.ts`) : « déluge de coups », « un second coup » (action Bonus), « je l'étourdis », « je le renverse / repousse / le fais hésiter » (sur une frappe du Déluge), « paume vibratoire » ; Patience défensive, Porté par le vent (avec ou sans Credo), Plénitude physique, « je fais éclater les vibrations ». Le Déluge s'ouvre par la fiche (action Bonus, 1 point) puis se compte dans `turn_usage.once`.
- **Déviation d'assaut / Parade énergétique** : la fenêtre des dégâts (solo et table) porte le type (`PendingRoll.damageType`) ; ramenés à 0, le renvoi joue d'office sur l'assaillant (1 point, JS de Dextérité, même type).
- **Métabolisme surnaturel, Credo parachevé** : à l'Initiative (V4-109). **Défense supérieure** : tombe sous Neutralisé comme la Forme sauvage. **Autosubsistance** : les déclencheurs de fin de tour du personnage jouent en solo et à la table (seulement s'il porte un état).
- **À la table** (esquisses 1A, 2A, 3A choisies par l'auteur le 12 décembre) : rangée « Mains nues » dans l'outil Initiative et carte « Mains nues » sur la fiche ; pastilles « Action Bonus » et « Déluge de coups » au jet (`monkStrike`, payées par `MoineALaTable` injecté depuis les routes, compteur `moine:deluge`) ; techniques cochées aux dégâts (`monkTechniques`, la Paume seulement sur une frappe du Déluge) ; rangée « Paume vibratoire · cible » chez le moine, Achever ▸ (son attaque) ou Laisser (route `actions/quivering-palm`).

- **Limites comblées** (l'auteur a choisi « Compléter d'abord », 12 décembre) : la frappe à mains nues de toute créature est une arme (1 + Force, sans dé, `frappeSansArtsMartiaux`), proposée à la table pour chaque personnage ; les effets « Ébranlé » (Frappe étourdissante sauvegardée) et « Hésitation » posent une marque sur la ligne de la cible (`moine:ouverture`, avantage au premier jet contre elle de qui que ce soit, retirée avec l'effet au début du tour du moine ; `moine:hesite`, pas d'attaque d'opportunité, la Réaction reste libre, éteinte au début de son tour), lues en solo et à la table, PNJ compris, que la technique vienne de l'attaque, de la phrase ou de l'onglet Actions ; le renvoi de la Déviation vise l'assaillant à 1,50 m, ou à 18 m sans Abri total sur le plan (`renvoiPossible`) ; le type des dégâts suit la reprise après un Bouclier (`clesDesTypesDeDegats`) ; Foulée preste exige l'action Bonus du tour déjà prise (`turn.bonus_spent`) ; Chute ralentie prend la Réaction en combat, et n'amortit rien si elle est déjà prise ; la créature emportée par Porté par le vent suit le moine sur le plan de la table (la seule alliée au contact, `emporteeParLeVent`), que le moine soit déplacé par le MJ ou par sa joueuse (changement signé `position`, migration `20261212170000_porte_par_le_vent`) ; l'éditeur de règles relit et écrit les types de dégâts d'une réaction.

## Limites

- Deux alliées au contact de la place de départ : aucune n'est emportée d'office, la table déplace la bonne à la main.
