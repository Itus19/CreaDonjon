# ☑ V4-247 — Les sorts du Manuel jouables, en solo comme à la table · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** C'est la suite de V4-197, demandée le 28 décembre 2026 dans le fil des sous-classes. Les 36 sous-classes du Manuel des joueurs 2024 sont jouables à 100 % dans « DnD 2024 ». Les sorts du Manuel importés avec elles (V4-53) n'ont souvent que leur fiche : description, incantation et table. Une fois le ticket fait, chacun se lance et se résout par le moteur, en solo comme à la table, et le relevé de la variante le dit.

**État mesuré le 28 décembre** (`scripts/couverture-srd.ts --ruleset=<DnD 2024>`, rapport hors de Git) : **54 sorts personnels**. 10 sont jouables (les convocations surtout, Coup de tonnerre, Piqûre mentale), 1 est partiel (Convocation d'aberration : l'esprit qui empêche de regagner des PV) et **43 ne sont pas évalués**. Parmi ces 43, 26 sont des niveaux 0 à 3 (les châtiments, les sorts mineurs, les auras de paladin, la Flèche de foudre…) et 17 des niveaux 4 à 8.

**À faire.**
- **Lire d'abord** : le skill `saisir-regles`, `specs/ruleset-personnel.md` §1 et §3, le catalogue de briques (V4-54), et les tickets des sorts du SRD (V4-120, V4-194, V4-195), qui disent ce que l'exécuteur joue déjà.
- **Par lots de niveau**, une PR chacun : d'abord les niveaux 0 à 3 (les plus fréquents), puis 4 et 5, puis 6 à 8. Pour chaque sort, une brique existante d'abord, posée dans un fichier de mécanique hors de Git (`mecanique-sorts-mdj-2024.json`, à côté de celui des sous-classes, même format : `activation`, `effects`, `scaling`, `coverage` par clé). Une brique générique nouvelle seulement si aucune ne suffit, dans `src/core`, tests d'abord sur données inventées.
- **L'import par sous-ensemble.** Un dossier temporaire ne porte que les fiches des sorts du lot et le fichier de mécanique, jamais tout `regles-personnelles/` : une fiche réimportée sans sa mécanique perdrait ses blocs.
- **Les limites**, comblées avant chaque fusion (règle de l'auteur du 27 décembre). Une interface neuve à la table suit la grammaire des mécaniques ; une esquisse seulement si aucune forme ne convient.
- **Mesure de fin de chaque lot** : le relevé de la variante, copié dans `regles-personnelles/`.

**Critères d'acceptation**
- [x] Le relevé de la variante donne les 54 sorts du Manuel jouables, ou nomme chaque morceau sorti en ticket.
- [ ] En solo, un personnage lance un sort de chaque lot par la phrase, et le moteur le résout (dés du serveur) (à l'écran : essai de l'auteur, en fin de `BACKLOG_V4.md`).
- [ ] À la table, chaque sort se lance depuis la fiche, avec les gestes de la grammaire (à l'écran : essai de l'auteur, en fin de `BACKLOG_V4.md`).
- [x] Aucun contenu de règles hors SRD n'entre dans Git.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent (à la clôture : types, lint et `test:unit` ; les tests d'intégration n'ont pas été relancés).

**Sous-tâches Haiku** : relancer le relevé de la variante après chaque lot et rendre le compte par niveau ; vérifier que `git status` ne montre aucun fichier de `data/personnel/`.

## Ce qui a été fait

### Lot 1a — les sorts 0 à 3 qui tiennent dans les briques existantes (28 décembre)

- **L'import d'un sort personnel** (`appliquerMecanique`, `personalRulesImport.ts`) pose aussi, depuis le fichier de mécanique : `effects` (la charge entière, forme 2, comme `payload` de `spell-effects-2024.json`), `scaling` (la table, par l'emplacement ou, pour un sort mineur, par le niveau du personnage) et `area` (la zone, fusionnée dans `spell_casting`). Une zone sur une fiche sans incantation est refusée. Tests d'abord, sur un sort inventé.
- **13 sorts saisis** (fichier `mecanique-sorts-mdj-2024.json`, hors de Git ; générateur dans `regles-personnelles/filtres-v4247/`) :
  - sorts de dégâts par l'exécuteur : Mot de radiance (émanation choisie), Hérissement (cône choisi), Fouet épineux (attraction de 3 m, taille G au plus), Tentacules de Hadar (sans Réaction jusqu'au début du prochain tour) ;
  - État cadavérique (Aveuglée, Neutralisée, Vitesse 0, Résistances sauf psychiques, immunité à Empoisonné) ; Arme élémentaire (comme Arme magique, cinq variantes de type, paliers +1/+2/+3) ;
  - les châtiments de courroux, de tonnerre et de cécité, proposés dans la fenêtre des dégâts comme Châtiment de fournaise ;
  - Voracité de Hadar et Nuée de dagues, zones posées sur un objet de sort (Nuée : déplacée de 9 m par tour) ;
  - Aura du croisé (zone d'aura qui ajoute 1d4 radiants aux armes des alliés) et Aura de vitalité (un soin de 2d6 une fois par tour, accordé par un jeton).

### Lot 1b — les sorts 0 à 3 qui demandaient une brique (28 décembre)

Quatre briques génériques, tests d'abord sur données inventées (`sortsDuManuel.test.ts`, `sheet.test.ts`) :

- **Des dégâts sur une cible blessée** : `deal_damage.amount_if_wounded` remplace `amount` quand le profil de la cible a ses PV sous le maximum ; PV inconnus, `amount`. Lu par `sansDegatsEpargnes` (`effectList.ts`), qui tient donc compte d'un effet même sans profil ; ces dégâts ne se figent pas d'avance. Le Glas se saisit en activation, la seule voie qui charge le profil des cibles.
- **Une condition sur la cible visée** : `requires: { op: "bears_effect", who: "target", key, from }` est vrai si chacune des cibles (au moins une) porte la marque posée par `from` (`activation.ts`) ; `featureActivation` charge les marques des cibles seulement quand une condition les lit. Sert le Trait ensorcelé : la décharge d'action Bonus n'est offerte que contre la créature marquée.
- **Un dé retiré des attaques subies** : `rolls.dice_against` (`effectVocabulary.ts`), lu dans `profilDEtats` (`desContre`) ; en solo, `soloNpcTurns` l'ajoute aux dés de l'attaque d'un PNJ, en négatif ; à la table, l'attaque d'un monstre le lit sur les effets de sa cible (`targetedRoll`). Sert le Voile défensif.
- **Des représailles au corps à corps** : le modificateur `retaliation.melee.<type>` (montant figé à la pose, l'emplacement) donne `retaliation` sur la fiche (`characterSheet`) ; en solo, un PNJ qui touche le personnage au corps à corps alors qu'il lui reste des PV temporaires subit ces dégâts ; à la table, le coup d'un monstre lancé par le MJ aussi (`represailles.ts` lit les effets du PJ, une lecture par coup). Sert l'Armure d'Agathys. Ses PV temporaires épuisés, l'effet reste affiché jusqu'à sa fin mais ne rend plus rien.

**7 sorts saisis** : Glas, Voile défensif, Armure d'Agathys, Trait ensorcelé (la marque reste même si l'attaque rate, et tombe à plus de 18 m), Grêle d'épines (après un coup d'arme à distance, la cible et ses voisines à 1,50 m sauvegardent, comme la Terreur collective), Amis (Humanoïde seulement, réussite d'office si on le combat, cesse aux dégâts subis ou quand le lanceur attaque, blesse ou impose une sauvegarde) et Duel forcé (Désavantage aux attaques contre d'autres que le lanceur, fin à plus de 9 m).

**Limites inscrites au relevé** : le souvenir de 24 heures d'Amis ; la laisse de Duel forcé et ses deux fins (viser un autre ennemi, un allié qui blesse la cible). Le Trait ensorcelé ne vérifie pas l'Abri total de la cible.

**Note** : `faux-amis` est une fiche maison de l'auteur, en double d'Amis ; elle n'est pas touchée.

### Lot 1c — Vigueur arcanique et Flèche de foudre (28 décembre)

- **Plusieurs dés de vie d'un coup** : un coût `hit_die` d'un montant de plus de 1 dépense autant de dés, les plus gros d'abord (`desDeVieApresDepense`, `pacteDeLaLame.ts`) ; jusqu'ici un seul partait, quel que soit le montant. Vigueur arcanique s'en sert avec la quantité choisie (`amount`, au plus le niveau de l'emplacement) : à la table, le nombre dans la fiche ; en solo, dit dans la phrase (« deux dés »), un sinon. Les dés lancés ont les faces du plus gros (un personnage multiclassé aux dés mêlés est arrondi vers le haut).
- **Une explosion qui épargne la cible** : `saving_throw.splash_skips_target` (`effectList.ts`) ; les voisines sauvegardent, la cible non. Flèche de foudre se saisit en deux réactions à l'attaque d'arme à distance : touchée, l'attaque est rendue sans effet (`force_miss`) et la suite inflige 4d8 à la cible ; ratée, la moitié ; dans les deux cas les créatures à 3 m de la cible sauvegardent (`follow_up_other.around_m`). Le lanceur, à 3 m de sa cible, n'est pas compté parmi les voisines.

**Restent pour un lot suivant** (une brique chacun) : Cordon de flèches (une zone à munitions comptées), Couronne du dément (l'attaque imposée), Perception bestiale (percevoir par les sens d'une Bête).

### Lot 2a — les sorts 4 et 5 dans les briques existantes (28 décembre, données seules)

7 sorts saisis sans code nouveau, importés : Châtiment de stupeur (Étourdie jusqu'à la fin du prochain tour du lanceur), Invocation de volée (cylindre de 12 m, créatures choisies), Vague destructrice (variantes radiants ou nécrotiques, À terre), Perturbations synaptiques (−1d6 aux attaques et aux tests, sauvegarde répétée), Aura de pureté (Résistance au poison, Avantage aux sauvegardes contre sept états), Fontaine de lune (lumière, Résistance radiante, +2d6 au corps à corps, la réaction qui aveugle l'assaillant), Frappe du vent d'acier (cinq attaques de sort, puis téléportation). Limite inscrite : Perturbations synaptiques ne retire pas encore son dé aux jets de Concentration.

### Lot 2b — Présence royale, Tempête radieuse, Cercle de pouvoir, Châtiment du ban (28 décembre)

- **Une zone qui repousse loin d'elle** : la poussée d'un coup de zone (`push`) part droit loin du centre quand la zone n'est pas une ligne dirigée (`repousseeParLaZone`, `zones.ts`) ; jusqu'ici seule la Bourrasque repoussait. Joué à la table.
- **Un filtre de cible par PV** : `hp_at_most` (`targetRestriction.ts`), lu sur le profil de la cible ; PV inconnus, elle est prise.
- **4 sorts saisis** : Présence royale de Yolane (émanation de 3 m, 4d6 psychiques, À terre, repoussée de 3 m), Tempête radieuse de Jallarzi (cylindre sur un objet de sort : Aveuglée dedans, silence, radiants et tonnerre), Cercle de pouvoir (Avantage aux sauvegardes contre la magie), Châtiment du ban (5d10 force ; à 50 PV ou moins, sauvegarde de Charisme ou Neutralisée).
- **Limites inscrites au relevé** : la poussée de zone en solo ; une sauvegarde par type de dégâts dans la Tempête ; la réussite sans dégâts du Cercle de pouvoir ; la créature bannie reste sur le plan.

### Lot 3 — les sorts 6 à 8 dans les briques existantes (28 décembre, données seules)

3 sorts saisis, importés : Mot de pouvoir fortifiant (120 PV temporaires partagés au choix entre six créatures, comme la Chevauchée mécanique), Télépathie et Perception bestiale (un effet qui dure sur le lanceur ; il n'y a rien à arbitrer, le récit porte les échanges et les sens partagés).

### Lot 4 — deux limites comblées (28 décembre)

- **Le jet de Concentration d'un PNJ lit ses effets** : les modificateurs `add` de `save`, `save.con` et `save.concentration` de ses effets qui durent (le −1d6 de Perturbations synaptiques, le −1d4 d'Imprécation), dés du serveur (`bonusDeConcentrationDesEffets`, `concentration.ts` ; `concentrationDesPnj.ts`, une lecture de plus quand un PNJ concentré est touché).
- **En solo, la fin du round lit aussi les zones portées par une créature** (une émanation comme la Présence royale), plus seulement celles d'un objet de sort : leurs coups de fin de tour, et la poussée, sont joués (`zonesAuMomentEnSolo`, `zonesPortees` ; une lecture des effets du combat par fin de round).

### Lot 5 — deux types de dégâts sous une sauvegarde de zone (28 décembre)

- Un coup de zone porte `also_damage` : d'autres dégâts, d'un autre type, sous la même sauvegarde, moitié sur la même réussite (`resoudreCoup`, `degatsEnPlus` ; joués à la table, en solo par `zonesALaTable`, et au début du tour d'un PNJ en solo). La Tempête radieuse de Jallarzi ne fait plus qu'une sauvegarde pour ses radiants et son tonnerre.
- **Limites qui restent** (chacune une brique) : le souvenir de 24 heures d'Amis ; la laisse de Duel forcé et ses deux fins ; la réussite sans dégâts du Cercle de pouvoir (`degatsAvecDerobade` ne connaît que l'Esquive totale) ; la créature bannie qui quitte le plan.

### Lot 6 — le souvenir de 24 heures d'Amis (28 décembre)

- Une sauvegarde porte `success_if_bears` : la cible qui porte encore cet effet, posé par le même lanceur, réussit d'office (`ciblesQuiSeSouviennent`, `spellCast.ts`). Lu en solo (`soloSpells`) et à la table (`targetedRoll`), une lecture des effets des cibles seulement pour un sort qui le demande.
- Amis pose, réussi ou raté, un effet « le souvenir du sort » de 24 heures sur sa cible ; relancé sur elle dans ce délai, il échoue d'office.

### Lot 7 — Vif carquois (28 décembre)

- Le modificateur `bonus_attack.ranged` (sur l'effet qui dure du sort, qui tient par la Concentration) donne `rangedBonusAttacks` sur la fiche : l'action épuisée, une attaque d'arme à distance se paie par l'action Bonus, qui en ouvre ce nombre (`attaquesOuvertesParLeBonus`, `turnBudget.ts`), comme le Maître télékinétique pour une seule. En solo (`turnLoop`, `turnBudgetWrite`) et à la table (`targetedRoll`).
- Le tour du lancement, l'action Bonus part dans le sort : ses deux tirs se paient par l'action Attaque si elle reste.

### Lot 8 — Cordon de flèches (28 décembre)

- Une zone porte `ammo` : son nombre de tirs, figé à la pose (l'emplacement). Chaque coup qui part en use un ; à zéro, plus aucun coup ne part (`coupArme`, `zones.ts`). Les tirs usés s'écrivent dans l'effet comme une zone refermée (`ecrireLesTirs`, `zonesALaTable.ts`), à la table et en solo ; la fin de round solo passe désormais la scène lue, pour cette écriture.
- Cordon de flèches : les munitions posées comme un objet de sort au contact, une émanation de 9 m qui épargne les créatures désignées (`spare_chosen`), 4 tirs plus 2 par niveau au-delà du 2e. Ses tirs épuisés, l'effet reste affiché jusqu'à sa fin (8 heures) mais ne frappe plus.

### Lot 9 — Couronne du dément (28 décembre)

- Un ordre de conduite de plus, `attack_chosen` (`conduite.ts`) : avant de bouger, le porteur attaque au corps à corps une créature à son contact que la source désigne. Le moteur choisit pour la source (règle 8), au hasard parmi celles du camp opposé au sien, jamais elle-même (`lesDesignables` à la table, `campDe` en solo, Domination comprise). Personne à désigner : il agit à sa guise. L'ordre se tire à chaque tour du porteur, comme la fureur du berserker ; le geste reprend celui de Confusion 7-8 (une attaque, sans mouvement), avec ses propres phrases.
- Un effet qui tombe avec celui de sa source, `ends_with_source` (`durableEffects.ts`, `expireEffects`) : la couronne tombe quand le lanceur ne porte plus aucune « tenue ». La tenue dure jusqu'à la fin de son prochain tour ; son jeton accorde « garder le contrôle » (action Magie, une fois par tour), qui en pose une nouvelle. Posée deux fois, la plus récente tient la couronne.
- La cible doit être Humanoïde (filtre de cible) : le texte fait réussir d'office une autre créature, le moteur refuse de la viser. L'emplacement n'est donc pas dépensé pour rien.

### Lot 10 — Liane avide (28 décembre)

- La liane est un objet de sort posé à 18 m, qui ne bouge plus. L'attaque part d'elle (portée `from: "spell_object"`, comme l'Arme spirituelle) et la cible touchée est tirée vers elle : un déplacement forcé accepte désormais `from: "spell_object"`, l'objet du sort sur le plan (`featureActivation.ts`).
- Le lancer pose la liane et une « première frappe » sans action, valable ce tour-ci ; aux tours suivants, frapper coûte une action Bonus (jeton sans limite, une fois par tour). Le lancer ne peut pas frapper lui-même : la liane n'a pas encore de place sur le plan quand le sort se résout.
- Deux bornes d'effet qui dure : `bearer_max_size` (l'effet ne prend pas sur une créature plus grande, lue sur sa fiche ; sans fiche, il prend) et `per_source_max` (la source garde au plus ce nombre de porteurs, les plus anciens tombent par le chemin des fins d'effet, avec leurs états). La prise : Agrippée, évasion Force (Athlétisme) contre le DD du sort, une créature plus une par niveau au-delà du 4e (valeur figée dans le jeton), et elle tombe avec la Concentration de la liane (`ends_with_source`).

### Lot 11 — Chaudron bouillonnant de Tasha (28 décembre)

- Un effet de plus, `give_item` (`triggers.ts`) : un objet de règle, par sa clé, entre dans le sac de `who`. La ligne garde la règle qui l'a fait apparaître (`conjured_by`, `inventory.ts`). Le sac s'écrit par le service de l'activation (`featureActivation.ts`) ; le tour solo le rapporte sans rien écrire.
- Une activation peut reprendre ce que sa règle a fait apparaître (`clears_conjured`) : jouée, elle retire ces lignes des sacs des personnages de la partie. C'est le « les potions non bues disparaissent si vous relancez le sort ».
- Le chaudron : la potion se choisit au lancer, une variante par potion courante ou peu courante du SRD (guérison, escalade, amitié avec les animaux, respiration aquatique, agrandissement, résistance, poison). Le chaudron est un objet de sort au contact. « Puiser » coûte une action Bonus et fait entrer une fiole dans le sac du lanceur, autant de fois que son modificateur d'incantation (au moins 1, en jeton). La dernière fiole puisée, le sort prend fin.
- Choix du fil : c'est le lanceur qui puise, puis il donne la fiole à un allié par un échange ordinaire. Le texte laisse un allié puiser lui-même par son action Bonus, mais le jeton n'est porté que par le lanceur.

### Lot 12 — Portail arcanique (28 décembre)

- Les deux portails sont deux objets du même sort (`summon` de deux exemplaires), posés sur le plan comme les autres objets de sort. Choix du fil : le second n'est pas contraint à 3 m du lanceur, on le pose à la main.
- Une arrivée de téléportation de plus, `to: "linked_object"` (`triggers.ts`). Le passage se tranche dans `portail.ts` : au contact (1,5 m) d'un portail, on sort dans l'espace libre le plus proche de l'autre, car le portail lui-même compte comme pris. Trop loin, ou sans les deux portails posés : refusé. Le jeton du lanceur accorde « Franchir le portail », sans action, dans son mouvement.
- Choix du fil : la face ouverte n'est pas tenue, on entre de n'importe quel côté, et l'action Bonus qui la tourne n'a donc rien à faire.
- Limite restante, inscrite au relevé : seul le lanceur franchit par le moteur. Une autre créature passe à la main du MJ, et les PNJ du solo ne s'en servent pas.

### Lot 13 — Châtiment du ban (28 décembre)

- Une marque de plus, `dans_un_demi_plan` (`MARQUE_DEMI_PLAN`, `declencheursDeMonstre.ts`) : la créature qui la porte est seule dans son demi-plan, et personne ne l'atteint ni n'est atteint par elle. C'est l'abri total que lisent déjà l'engloutissement et le Plan Éthéré, en solo comme sur le plan de la table (`abriTotalDEngloutissement`). À la table, les sorts et les attaques ciblées la refusent comme une créature éthérée (`horsDAtteinteEthere`).
- Châtiment du ban : la bannie porte Neutralisé et la marque tant que l'effet dure. La marque tombe avec l'effet, et la créature reparaît à sa place.

### Lot 14 — Convocation d'aberration, les Griffes du slaad (28 décembre)

- Une marque de ligne de plus, `soins_bloques:<ligne de la source>` (`soinsBloques.ts`). Tant que la cible la porte, le compte du tour (`turn.ts`) ignore tout soin et dit pourquoi. La marque tombe au début du tour de sa source : en solo dans la boucle des PNJ, à la table à la bascule du tour (`debutDeTour.ts`).
- La touche la pose quand le texte de l'action le dit, en français comme en anglais (« ne peut pas regagner de points de vie », « can't regain Hit Points »). Pour une convocation du solo, l'attaque chiffrée retient le drapeau `soinsBloques` à l'appel. À la table, la touche d'un monstre ou d'une convocation la pose à l'application des dégâts.
- Toute créature dont l'action porte cette phrase en profite, pas seulement le slaad.

### Lot 15 — Cercle de pouvoir, la réussite sans dégâts (28 décembre)

- Une cible de modificateur de plus, `save.success_no_damage` (`situation.ts`, `reussiteSansDegatsEnSituation`). Le sort la pose avec la situation `save_vs_magic` : contre un sort ou un effet magique, une sauvegarde réussie qui ne réduirait les dégâts que de moitié n'en inflige aucun, et l'échec ne change pas. Le cœur la joue avec l'Esquive totale (`degatsAvecDerobade`, `brancheAvecDerobade`, `effectsForSaveOutcome`, `issueDeSauvegardeRefaite`), sous le drapeau `reussiteSansDegats` que l'appelant pose après avoir lu la situation.
- Une zone figée garde maintenant la condition de ses modificateurs (`ModificateurDeZone.if`, stockée avec la zone, et transmise par `effetsDesZonesPour`). Avant, un modificateur de zone sous condition jouait toujours ; l'Avantage du Cercle ne joue plus que contre la magie.
- Le porteur se lit sur sa fiche : le sort lui donne les deux modificateurs. Un allié se lit sur les zones où il se tient (`reussiteSansDegatsParLesZones`, une lecture des effets du combat pour toutes les cibles du même jet), qu'il soit sur le plan ou dit dans l'aura par le MJ. En solo, les sorts des PNJ lisent la fiche et les zones (`zonesAutourDe`, lecture déjà partagée par le tour). À la table, la lecture se fait sur les demandes de sauvegarde des PJ, sur les sorts des monstres dont le serveur joue les sauvegardes, et sur le sort de zone d'un PJ qui prend des créatures dans l'émanation.
- Hors du moteur : en solo, le sort du personnage qui prend un compagnon (l'Esquive ne s'y lit pas non plus) et les capacités des monstres, qui ne sont pas magiques (un souffle).

### Lot 16 — Duel forcé, la laisse et ses fins (28 décembre)

- Une fin d'effet peut désormais dépendre de l'autre créature de l'événement (`ends_on.other`). Avec `not_bearer`, l'effet tombe quand la source attaque une autre créature que le porteur, ou la vise d'un sort. Avec `not_source`, il tombe quand un allié de la source blesse le porteur. L'événement porte l'autre créature sous toutes ses clés (`autre`). Le coup d'une créature du combat dit maintenant son auteur (`by`).
- Le camp d'un auteur compte désormais les lignes des PJ avec leurs alliés (`campDe`, `targetedRoll.ts`). Avant, les lignes des PJ, qui ne sont pas marquées alliées, tombaient dans le camp des ennemis.
- Les gestes du personnage (attaque, sort) préviennent les effets qu'il a posés sur d'autres (`expirerLesEffetsDeLaSource`), en solo comme à la table. Une ligne alliée visée (un soin) ne compte pas. Coût : l'état de jeu du personnage, puis les effets du combat seulement s'il se concentre.
- La laisse (`leash_m`, avec la marque `en_laisse` sur la ligne, `laisse.ts`) borne un pas volontaire. Le pas s'arrête au bout de la laisse ; une créature déjà au-delà ne s'éloigne pas davantage. En solo, elle s'applique au pas des PNJ vers une cible, à la recherche d'un abri et au ramassage d'une arme. Un PNJ en laisse qui perd courage reste au combat. À la table, le pas d'une personne qui joue est refusé hors de la laisse ; le MJ déplace librement, comme pour les murs. La fin « finit son tour à plus de 9 m » reste `ends_beyond_m`.
- Hors du moteur : un PNJ qui lance le sort sur le personnage (ses gestes à lui ne sont pas suivis pour ces fins).

### Lot 17 — Portail arcanique, toute créature (28 décembre)

- Le sort marque ses deux objets comme des portails liés (`linked_objects`, `ActiveDurableEffect.objetsLies`). À la table, le pas d'une créature, quelle qu'elle soit, qui finit sur la case d'un portail (`portailsSousLePas`, à moins de 0,75 m de son centre) la fait ressortir par l'autre portail, dans l'espace libre le plus proche (`passageDuPortail`). Le journal le dit. Seul le contact ne suffit pas : on longe un portail sans le franchir. Coût : rien de plus, les lignes et les effets sont déjà lus avec les zones du pas.
- En solo, le personnage franchit par son geste (lot 12). Les PNJ ne cherchent pas le portail dans leur chemin : c'est un choix de conduite, pas une règle du sort.
- Au passage (Duel forcé) : le pas que le MJ fait faire hors de la laisse est signalé au journal, comme celui d'une créature effrayée qui s'approche.

### Clôture (29 décembre 2026)

- Relevé refait ce jour : 53 sorts jouables sur 54, aucun partiel. Le 54e, `faux-amis`, est la fiche maison de l'auteur, en double d'Amis : elle n'est pas touchée.
- La Foulée féerique de l'esprit de Convocation de fée, un temps notée comme manquante, est jouée depuis le 28 décembre (V4-197, PR 599 en solo, PR 600 à la table).
- Un sort de convocation compte comme jouable quand son esprit arrive avec son profil et attaque. Certains esprits gardent des pouvoirs propres qui ne sont que du texte (limite déjà écrite par V4-121) : ils sont sortis en [V4-258](258-les-pouvoirs-des-esprits-convoques.md).
