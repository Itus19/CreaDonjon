# ☐ V4-197 — Les 36 sous-classes du Manuel jouables à 100 %, en solo comme à la table · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur du 18 décembre 2026 : « rends aussi jouables à 100 % les sous-classes de mon manuel ». Les douze classes du SRD sont jouables de bout en bout avec leur sous-classe du SRD (V4-70 à V4-173), mais les 36 sous-classes du Manuel des joueurs 2024 importées dans « DnD 2024 » (V4-53, V4-62) n'ont que leur fiche : le moteur ne les joue pas. Une fois le ticket fait, chacune se joue du niveau 3 au niveau 20, en solo comme à la table, et un relevé de la variante le dit à 100 %.

**État mesuré le 18 décembre** (relevé de `assembleCoverage` lancé en lecture seule sur « DnD 2024 », une trentaine de lectures) : **0 sous-classe jouable sur 36** ; 176 aptitudes de sous-classe, dont **18 jouables** (presque toutes des listes de sorts toujours préparés, plus Briseur de sorts, Créatures fantasmagoriques, Maître télékinétique) et **158 à rendre jouables**.

| Classe | Sous-classes du Manuel | Aptitudes jouables |
|---|---|---:|
| Roublard | Âme acérée, Arnaqueur arcanique, Assassin | 0 / 11 |
| Paladin | Serment de gloire, de vengeance, des Anciens | 3 / 16 |
| Barde | Collège de la danse, de la vaillance, de la séduction | 0 / 8 |
| Guerrier | Chevalier occulte, Maître de guerre, Soldat psi | 1 / 18 |
| Druide | Cercle de la lune, des astres, des mers | 2 / 15 |
| Barbare | Voie de l'arbre-monde, du cœur sauvage, du zélateur | 0 / 14 |
| Clerc | Domaine de la guerre, de la lumière, de la ruse | 3 / 15 |
| Ensorceleur | Sorcellerie aberrante, mécanique, sauvage | 2 / 16 |
| Magicien | Abjurateur, Devin, Illusionniste | 2 / 15 |
| Moine | Credo de l'ombre, de la miséricorde, des éléments | 0 / 15 |
| Occultiste | Protecteur archifée, céleste, Grand Ancien | 3 / 17 |
| Rôdeur | Belluaire, Traqueur des ténèbres, Vagabond féerique | 2 / 16 |

**Deux trous de données à combler d'abord.** L'Arnaqueur arcanique n'a qu'une aptitude rattachée (ses sorts) et le Collège de la séduction aucune : ce sont les deux fiches saisies à la main en septembre puis remplacées par l'import (V4-62), et la conversion de V4-57 n'a pas recréé leurs aptitudes. Les compléter dans `regles-personnelles/sous-classes-mdj-2024.json` au format v2 (`subclass_features` en renvois `{feature, level}`), puis réimporter. Les aptitudes de la Séduction saisies à la main portaient des briques jouables (V4-53) mais ne sont plus dans « DnD 2024 » : les chercher dans `regles-personnelles/sauvegardes/sauvegarde-fiches-maison-remplacees-v4-62.json` et dans le ruleset maison avant de les ressaisir.

**À faire.**
- **Lire d'abord** : le skill `saisir-regles`, `specs/ruleset-personnel.md` §1 et §3, le catalogue de briques (V4-54) et le ticket « complet » de la classe visée (V4-70, 125, 129, 130, 134, 136, 145, 146, 167, 171, 172, 173) : chacun dit quelles briques et quels services existent déjà pour cette classe.
- **Un relevé pour la variante.** `scripts/couverture-srd.ts` ne lit que la base officielle. Lui ajouter `--ruleset=<id>` : pour un ruleset personnel, il écrit son rapport **hors de Git** (`data/personnel/couverture-<ruleset>.md`), puisque les noms et lacunes de ces fiches sont du contenu personnel. C'est la mesure de fin de chaque lot.
- **Rendre jouables les 158 aptitudes**, une classe par PR, dans l'ordre de priorité de l'auteur (10 décembre) : roublard, paladin, barde, guerrier, druide, puis barbare, clerc, ensorceleur, magicien, moine, occultiste, rôdeur. Pour chaque aptitude : d'abord une brique existante posée dans les blocs typés de la fiche (`modifiers`, `choices`, `granted_spells`, `feature_activation`, effets du vocabulaire unique de V4-61) ; seulement si aucune ne suffit, une brique générique nouvelle dans `src/core` (tests d'abord, données inventées), jamais un code propre à une aptitude quand une brique peut servir à trois.
- **Les pièces lourdes repérées**, à concevoir avant de coder (une note d'ADR si le choix engage le reste) : les manœuvres et dés de supériorité du Maître de guerre ; les dés psioniques (Soldat psi, Âme acérée, Sorcellerie aberrante) comme ressource partagée ; le compagnon primitif du Belluaire (s'appuyer sur la créature convoquée de V4-117 et le compagnon joué de V4-177) ; la table Bouffée de sorcellerie sauvage (table tirée G4 de V4-114) ; la Carte et la Forme stellaires ; les formes du Cercle de la lune (profil de Forme sauvage de V4-157) ; Présage et Troisième œil du Devin (dés gardés et substitués) ; le Vœu d'hostilité, l'Ange vengeur et les auras de serment (aura de V4-131) ; l'Égide arcanique.
- **La mécanique reste hors de Git.** Les blocs de ces fiches vivent en base et dans `data/personnel/` (ou `regles-personnelles/` du dossier du projet), importés par `importer-regles-personnelles.ts` ; dans Git n'entrent que le moteur générique, ses tests sur données inventées, et au besoin des clés dans `APTITUDES_JOUEES_EN_CODE`.
- **Interface.** Toute interface neuve à la table (choisir une manœuvre, dépenser un dé psionique, tirer la Bouffée) passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit, comme pour les classes du SRD.

**Sous-tâches Haiku** : relancer le relevé de la variante après chaque lot et rendre le compte par classe ; vérifier que `git status` ne montre aucun fichier de `data/personnel/`.

**Critères d'acceptation**
- [ ] L'Arnaqueur arcanique et le Collège de la séduction ont toutes leurs aptitudes rattachées dans « DnD 2024 ».
- [ ] Le relevé de la variante donne les 36 sous-classes jouables à 100 %, ou nomme chaque morceau sorti en ticket.
- [ ] Roublard : un Assassin, une Âme acérée et un Arnaqueur arcanique de niveau 17 jouent chacun un combat solo qui sollicite leurs aptitudes de sous-classe.
- [ ] Paladin : idem pour les trois serments au niveau 20.
- [ ] Barde : idem pour les trois collèges au niveau 14.
- [ ] Guerrier : idem pour les trois sous-classes au niveau 18.
- [ ] Druide : idem pour les trois cercles au niveau 14.
- [ ] Barbare, clerc, ensorceleur, magicien, moine, occultiste, rôdeur : idem au plus haut niveau d'aptitude de chaque sous-classe.
- [ ] À la table, chaque aptitude qui se déclenche ou se dépense a son geste (bouton, pastille ou réponse), aux esquisses choisies par l'auteur.
- [ ] Aucun contenu de règles hors SRD n'entre dans Git.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-53, V4-57, V4-62 (faits) ; les tickets « classe complète » de chaque classe (faits). Rien ne bloque le premier lot.

**Ce qui a été fait.**

*Les « trous de données » (18 décembre).* Correction du relevé : les aptitudes de l'Arnaqueur arcanique et du Collège de la séduction existent bien, mais en fiches maison de la variante (surcharges `add_entry` / `add_block`), que l'ancien relevé ne lisait pas. `couverture-srd.ts --ruleset=<id>` lit maintenant une variante avec ses surcharges et écrit le rapport hors Git (`data/personnel/couverture-<variante>.md`). Les huit fiches maison sont remplacées par l'import (`--remplacer`) au moment de poser la mécanique, leurs briques jouables restant en surcharge.

*Lot roublard (PR du roublard).*
- Import : un fichier `mecanique-*.json` du dossier personnel porte les briques par fiche (mêmes blocs, rangs et libellés que l'import du SRD) et les colonnes propres d'une sous-classe (`subclass_columns`) ; une sous-classe renommée (`assassin` → `assassin-subclass`) emmène ses aptitudes.
- Briques génériques nouvelles, toutes testées sur données inventées : dégâts qui ignorent la Résistance (`deal_damage.ignore_resistance`) ; variantes remplacées par identifiant et opérations ajoutées au jet d'une activation (retouches `activation.<id>.variants {replace}` et `activation.<id>.roll_operations {append}`) ; dégâts « au premier round » (`add_damage.first_round`) ; sauvegarde de la cible qui multiplie les dégâts (opération `target_save`, bonus de la cible lus seulement si une réaction en dépend, en solo et à la table) ; situation `target_not_acted` (au premier round, la cible joue après l'assaillant dans l'ordre) ; téléportation à portée lancée (`teleport.range_formula`) ; marque `visee-mobile` (la Visée appliquée sans Vitesse à 0) ; armes données par une règle (`modifiers.weapons`, identifiant `aptitude:<id>`, botte jouée sans maîtrise, attaque en plus payée en action Bonus comme une arme Légère mais avec le modificateur) ; seconde cible du Croc-en-jambe (cible `cunning_strike.trip_second_target`).
- Écrans (esquisses A + A choisies le 18 décembre) : une carte « Lame psychique » dans les actions de la fiche, comme les mains nues du moine, avec la seconde lame ; dans la fenêtre de l'Attaque sournoise, « Aussi près de la main du mage » sous le Croc-en-jambe.
- Compléments demandés à la carte de fusion (« Compléter d'abord ») :
  - Embuscade magique : les règles du lanceur (`forced_save_failures`) jouent aussi en solo ; Caché compte comme Invisible ; les états du lanceur sont lus au lancer, avant que le sort ne fasse tomber l'Invisibilité, ce qui tient « pendant ce tour ».
  - Voleur de sorts : déclencheur « un sort qui te vise ou t'inclut dans sa zone » (`trigger.targets_self`) ; l'annulation `cancel` sait se sauvegarder avec la caractéristique d'incantation du lanceur (`save.ability: "spellcasting"`), ne valoir que pour celui qui réagit (`scope: "self"`, le sort part sur les autres cibles) et voler le sort (`steal_spell.hours`) : un effet de 8 heures préparé chez le voleur (niveau 1 ou plus, d'un niveau qu'il peut lancer), un autre qui l'interdit au lanceur (solo et table, refus `sort_vole`). Une aptitude réactive paie ses ressources (et non un emplacement). En solo comme à la table.
  - Écran de combat du MJ : une rangée par arme d'aptitude (Lame psychique, seconde lame), comme les mains nues, lue sur les fiches de la sous-classe.
- Mécanique saisie hors Git : Assassin (5 aptitudes), Âme acérée (5), Omniprésence, Voleur de sorts. Le reste de l'Arnaqueur arcanique garde ses briques maison (Passe-passe, Embuscade magique par `forced_save_failures`).
  - Second « Compléter d'abord » : le sort volé porte son vrai nom même quand le lanceur ne l'avait pas fait reconnaître ; à la table, quand la joueuse répond, la ligne du lanceur s'écrit par le changement signé du moteur ; événements nouveaux `damage_dealt` (l'auteur d'un coup, produit à l'application des effets) et `forced_save` (celui qui impose une sauvegarde : sort à sauvegarde, sauvegarde d'un effet appliqué), qui font tomber le Voile psychique comme le dit son texte. Troisième : à la table, une sauvegarde demandée à une personne (sort sur un PJ, coup qui impose une sauvegarde) compte aussi comme imposée, dès la demande. Quatrième : la seconde lame est grisée tant qu'aucune attaque à la première n'a eu lieu ce tour, à l'écran du MJ et à l'écran de combat de la joueuse (dont la fiche porte désormais la carte de la Lame psychique).
- Limites : la carte de réaction de la table nomme « Contresort ou Voleur de sorts » ; Rupture spirituelle s'offre sur toute Attaque sournoise faite à la Lame psychique ; sur la fiche du wiki, hors de l'écran de combat, la seconde lame reste ouverte (cette fiche ne lit le combat qu'au toucher, pour ne rien consommer de plus) et le serveur la refuse sans attaque à la lame ce tour.

*Lot paladin (PR du paladin).* Le Serment de dévotion (SRD) l'était déjà ; ce lot pose la mécanique des treize aptitudes des serments de gloire, des Anciens et de la vengeance, hors Git, sur des briques génériques testées sur données inventées. Aucune esquisse : chaque geste prend une forme existante (rangée d'action, demande, plan ; ADR 0179).
- Rayons suivis : une aura, l'aura d'un effet durable ou une zone peut prendre le rayon de l'aura d'une autre aptitude (`aura.radius_of`, `zone.size_of`), lu après les retouches, donc agrandi par l'Expansion d'aura.
- Auras d'alliés lues par le serveur : résistances et Vitesse données par l'aura d'un PJ proche (18 m), aux dégâts reçus et au déplacement à la table.
- Rester à 1 PV qui soigne aussi (`stay_at_1.heal`, formule) ; PV temporaires partagés entre les cibles (`temp_hp.split`, reste aux premières).
- Réactions : sur le jet d'une créature qui porte un effet donné (`trigger.roller_bears_effect`, marques enfin lues côté serveur) ; attaque d'arme en retour contre l'auteur du jet (opération `weapon_attack`, `if_missed`, `reach: "melee"`), jouée à la reprise de la fenêtre.
- Option de lancement réservée aux sorts d'une action (`cast_options.only_action_spells`) et soumise à la condition de son activation ; effet unique par source (`unique_per_source`, le reporter retire l'ancien porteur).
- Saut : pieds en plus (`jump.bonus`) ; coup d'opportunité qui fige la Vitesse de la cible (`opportunity_hit.speed_zero`, solo et table) ; zone qui tient tant qu'aucun dégât n'est subi et donne l'avantage contre ceux qu'elle tient (`hold.ends_on_damage`, `hold.attacks_against`).
- Complété à la carte de fusion (« Compléter d'abord ») :
  - Sauvegardes changées par une forme et une aura (`forced_save_failures` : `caster_effect`, `within_own_aura`, `channel_divinity`) : l'adversaire dans l'aura subit le Désavantage contre les sorts (solo et table) et les options de Conduit divin ; dite à la main sans plan.
  - Activation qui suit une autre règle jouée pendant le tour (`after_rule`, usage daté `apres:<règle>`) ; condition `turn.attack_action` (l'action Attaque prise ou encore possible ce tour).
  - Attaque en retour : l'allonge des armes tenues se vérifie sur le plan (au-delà, une arme à distance, ou rien pour une attaque au corps à corps) ; le journal dit « attaque en retour ».
  - Après le coup d'opportunité qui fige, le déplacement de l'assaillant ne provoque pas d'attaque d'Opportunité le temps du tour en cours (usage `deplacement-sans-opportunite`, table).
  - Option de lancement cachée tant que l'effet qu'exige son activation n'est pas porté ; en solo, « en action Bonus » dans la phrase lance un sort d'une action en action Bonus quand une règle le permet.
  - À la table, un allié PNJ reçoit aussi les Résistances des auras des PJ proches.
- Second « Compléter d'abord » :
  - Aura d'entrain : le bonus de Vitesse d'une aura, gagné en partant de l'aura ou en y entrant, se garde sur le compte de tour (`aura-de-vitesse:<pieds>`, daté de son dernier tour) jusqu'à la fin de son tour suivant ; en solo, un compagnon posé dans l'aura au début du tour des PNJ va plus loin.
  - En solo, un compagnon suit ses Résistances, Immunités et Vulnérabilités (sa fiche allégée) et celles des auras du personnage (Aura de garde).
  - Vol stationnaire (`fly.hover`, Ange vengeur) : il ne tombe pas, À terre ou Neutralisé en l'air.
  - Châtiment d'exaltation, partage choisi (esquisse A, `paladin-exaltation/esquisses.html`) : `temp_hp` gagne `chosen` ; en combat, le serveur tire d'abord le total et le garde pour le tour (`partage:<règle>:<activation>`, sans rien dépenser), puis l'activation rejouée avec `partage.parts` répartit (somme au plus le total, cibles de l'activation seulement). À la table, un compteur par cible et « Répartir » (`RepartirLesPv`). Hors combat : parts égales, en un geste.
  - En solo, une aptitude de sous-classe qui se joue d'un clic se dit aussi par la phrase, nommée en entier (`aptitudeParLaPhrase`) ; cibles : les présents nommés et « moi » ; le partage se lit (« 8 à Mira, le reste à moi », « tout à Brann »), sinon parts égales.
- Troisième « Compléter d'abord » : le demi-déplacement du Vengeur implacable se compte à la table (usage `deplacement-sans-opportunite` = `<tour en cours>|<mètres restants>`) : hors de son tour, le pas du paladin le prend, un pas plus long est signalé comme dépassement, et il ne provoque pas d'attaque d'Opportunité. En solo, la cible touchée s'arrête au contact du personnage et le tour des PNJ reprend aussitôt : le demi-déplacement n'est plus annoncé, faute de moment pour le jouer.
- Quatrième « Compléter d'abord » (esquisses `paladin-vengeur/esquisses.html`, A choisie) : en solo, sur le plan, un coup au passage qui arrête le PNJ ouvre sous la carte la rangée des places du demi-déplacement (`placesDuDemiDeplacement` : rester d'abord, s'écarter des ennemis, rejoindre un allié, aller vers un autre ennemi ; murs et mobilier comptés). La pause garde le coup joué et les places (`npcEnPause.demiDeplacement`) ; la place choisie pose le personnage, puis le tour des PNJ reprend avec le coup et le pas. « Le laisser partir » ou une autre phrase : il reste sur place.
- Cinquième « Compléter d'abord » : les places du demi-déplacement suivent le terrain du pas, comme un pas du tour (sol du lieu, zones, espace des autres, taille du personnage) ; un sol difficile les raccourcit.
- Sixième « Compléter d'abord » : sans plan, les places se proposent par zones (`placesParZones`) : rester, s'éloigner (le contact passe à proche), rejoindre un allié ou aller vers un autre ennemi proche (il passe au contact, les autres à proche) ; le familier suit. La place choisie réécrit les zones de la scène.
- Limites : sans plan, un ennemi au loin n'est jamais une destination (la moitié de la Vitesse n'y suffit pas). Coût : chaque déplacement ou dégât d'un PJ ou d'un allié près d'un paladin de niveau 6 ou plus lit les blocs des personnages proches et la fiche du paladin ; un sort ou un Conduit divin d'un personnage dont une règle nomme son aura lit les PJ de la campagne ; en solo, le tour des PNJ lit la fiche du personnage quand un compagnon est posé.

*Lot barde (PR du barde).* Le Collège du savoir (SRD) l'était déjà ; le Collège de la séduction a été comblé au premier lot. Ce lot pose la mécanique du Collège de la danse et du Collège de la vaillance, hors Git, sur des briques génériques testées sur données inventées (`collegesDuBarde.test.ts`). Aucune esquisse.
- Dégâts bardiques : la frappe à mains nues prend un dé de la fiche par la Dextérité (cibles `unarmed_strike.<type>`, arme de finesse) ; Défense sans armure 10 + DEX + CHA et Avantage en Représentation, sans armure ni bouclier.
- Frappes agiles : une Inspiration bardique dépensée par l'action ou l'action Bonus offre une frappe à mains nues gratuite ce tour (`unarmed_strike.after_bardic_inspiration`, usage daté `frappe-agile`, une par Inspiration), en solo et à la table.
- Esquive cavalière : Esquive totale en Dextérité (`evasion.dex`) et une aura de 1,50 m qui la donne aux autres, éteinte quand le barde est Neutralisé.
- Formation martiale : maîtrises ; Attaque supplémentaire : deux attaques, et un sort mineur d'une action se paie comme une attaque (`attack_action.cantrip`) ; Magie de guerre : après un sort d'une action, une attaque d'arme par l'action Bonus (`bonus_attack.after_action_spell`, usage daté `sort:action`).
- Inspiration martiale : le jeton d'une règle accorde aussi des activations d'une autre (`token.grants_also`, retouche `durable_effect.<id>.token_grants`) ; une activation `token_only` ne se joue que par ce jeton, qui se consomme. Le dé reçu s'ajoute aux dégâts après un coup, ou à la CA par une réaction quand une attaque touche.
- Limites : Pirouettes coordonnées (Initiative) et Déplacement exaltant ne sont pas jouées ; Frappes agiles par une réaction n'offre pas de frappe ; l'Esquive cavalière partagée ne vérifie pas que la sauvegarde est la même, et ne vaut pas pour un PNJ ni un compagnon du solo ; l'Avantage en Représentation vaut pour toute Représentation, pas seulement la danse.
