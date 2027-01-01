# Catalogue des briques de règles

**Statut :** établi le 9 décembre 2026 par V4-54, sur un échantillon de chaque famille. **C'est le seul catalogue** : chaque ticket de famille (V4-55 à V4-60) le complète avec le découpage de toute sa famille. `docs/etude-regles-jouables.md` reste l'étude d'origine (octobre, 39 règles) ; le relevé par classe de V4-30 renvoie ici.
**Lignes directrices :** `specs/editeur-de-fiche.md` §2 (un seul vocabulaire d'effets, le `zEffect` des aptitudes étendu aux sorts, objets et monstres, choix de l'auteur du 9 décembre).
**Contenu :** le SRD 5.2.1 seulement (CC BY 4.0, `NOTICE.md`). Le découpage du contenu personnel de l'auteur vit hors de Git, dans le dossier du projet (`regles-personnelles/decoupage-briques.md`) ; ce document n'en garde que les comptes.

## En bref

- **70 briques** suffisent à découper les **213 règles** de l'échantillon (178 du SRD, 35 du contenu personnel), soit une brique pour trois règles de l'échantillon et, rapporté au corpus d'environ 2 000 fiches, **une brique pour une trentaine de règles**. Une règle emploie en moyenne 3,6 briques.
- **36 briques existent** dans le moteur, **12 sont partielles**, **22 manquent** (comptes du 9 décembre ; depuis, V4-104 a fait passer C2, F2 et A6 à « existe » : 39, 10 et 21 ; puis V4-105, D8, D9 et D10 : 42, 9 et 19 ; puis V4-117, C15 : 43, 9 et 18 ; V4-56 ajoute trois briques qui existent, E13 à E15, hors échantillon : 46, 9 et 18, soit 73 briques ; puis V4-109, A8, A10 et A13 : 49, 9 et 15 ; V4-57 en ajoute deux qui existent, E16 et E17 : 51, 9 et 15, soit 75 briques ; puis V4-111, A5 : 52, 8 et 15 ; puis V4-106, E6 et E7 : 54, 8 et 13 ; V4-58 en ajoute deux qui existent, E18 et E19 : 56, 8 et 13, soit 77 briques ; V4-59 en ajoute deux qui existent, E20 et E21 : 58, 8 et 13, soit 79 briques ; puis V4-107, B3, B5 et D7 : 61, 6 et 12 ; puis V4-113, C11 et C12 : 63, 4 et 12 ; puis V4-108, D5, D6 et D11 : 66, 3 et 10 ; puis V4-115, F3 et F5 : 68, 3 et 8 ; puis V4-112, C16, C17 et C20 : 71, 2 et 6 ; puis V4-114, C18 et G4 : 73, 1 et 5 ; puis V4-116, G1, G2 et G3 : 76, 1 et 2 ; V4-211 en ajoute une qui existe, A14 : 77, 1 et 2, soit 80 briques).
- Avec les seules briques qui existent, **38 %** des règles de l'échantillon s'expriment déjà en entier ; **19 %** attendent une brique partielle ; **43 %** attendent une brique manquante. **13 règles** gardent un morceau qu'aucune brique commune ne dit : chacune reçoit sa **brique étroite** (§7, groupe H, ticket V4-118), jouable et réutilisable par une règle maison, puis généralisée au troisième cas (ADR 0059).
- Les familles les plus loin du compte sont les **créatures** (72 % attendent une brique manquante : multiattaque, effets à la touche) et les **états** (67 % : restrictions d'actions, jets subis). Les espèces et historiques sont les plus avancés (70 % exprimables).
- Les comptes **confirment** le vocabulaire retenu par l'auteur : aucune brique ne demande un cinquième vocabulaire. Ce que les blocs des sorts, des monstres et des objets savent dire en plus (l'attaque, la détection, les charges) se range dans le vocabulaire des aptitudes comme une brique de plus. Le nombre de types d'effet passe de 18 à 25 (27 avec les briques étroites du §7), sous le plafond de trente (`specs/editeur-de-fiche.md` §2.4).
- **14 tickets de moteur** (V4-104 à V4-117) couvrent les 34 briques partielles ou manquantes, sauf deux déjà portées ailleurs : la zone géométrique sans plan (V4-61) et les plusieurs gestes par tour (V4-64). Ils sont classés au §6 par le nombre de règles qu'ils touchent.

## Comment ce catalogue a été fait

1. **Les briques de départ** : le vocabulaire du moteur relevé dans le code le 9 décembre (`src/core/rules/triggers.ts` pour les effets et les 20 événements, `src/core/schemas/rule-blocks/playable.ts` pour les activations, ressources, réactions, effets qui durent et opérations sur un jet, `primitives.ts` pour les modificateurs, les auras et les conditions d'équipement, `modifierTargets.ts` pour les cibles de modificateur), et les briques manquantes de l'étude d'octobre, dont la plupart ont été construites depuis (V3.1-129 à V3.1-212).
2. **L'échantillon** : une trentaine de fiches par famille, choisies pour leur variété plutôt que pour leur fréquence (sorts de tous niveaux et de toutes formes, aptitudes de toutes les classes, monstres de FP 1/8 à 21, tous les états), puis quelques fiches du contenu personnel par famille (sorts, dons, sous-classes, l'aasimar, objets, créatures de convocation).
3. **Le découpage** : chaque règle est écrite comme une suite de briques, selon la méthode de l'étude (déclenchement, coût, cibles, effets, durée, recharge). Une brique **commune** (groupes A à G) sert au moins trois règles du corpus. Un morceau qui n'en a pas encore trois devient quand même une brique de données, **étroite** et réglable (ADR 0059 : la règle des trois décide *quand* on généralise, jamais *si* une mécanique est prise en charge) ; ces briques étroites forment le groupe H, au §7.
4. **Les comptes** : le nombre de règles de l'échantillon qui emploient chaque brique, puis une estimation sur le corpus SRD (part de l'échantillon de chaque famille, rapportée au nombre de fiches de la famille), recoupée par des recherches dans le texte du SRD (multiattaques, effets à la touche, résistance à la magie, zones qui agissent…).

**État d'une brique** : *existe* (le moteur l'exécute aujourd'hui), *partielle* (une partie existe, ou elle existe hors du vocabulaire commun), *manque*. « Exprimable » veut dire que toutes les briques de la règle existent : la fiche peut s'écrire aujourd'hui, même si elle ne l'est pas encore (les fiches du SRD sont écrites à la main dans `data/srd/playable-2024.json`, ou par V4-55 à V4-60). La couverture réelle des fiches reste celle de `docs/couverture-srd.md`.

**Phase** : ce que la brique coûte dans un tour (action, action bonus, réaction, rien), quand elle en impose une. « — » : elle suit l'activation qui la porte.

## 1. Le catalogue

### A — Coût et déclenchement

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| A1 | Activation au clic | `activation` : coût d'action (action, bonus, réaction, Magie, attaque remplacée, rien) | existe | celle du coût | 68 | Projectile magique, Boule de feu, Soins | — |
| A2 | Ressource déclarée par la règle | `resources` : maximum en formule, recharge (repos court, long, aube, une au repos court), regain contre autre chose | existe | aucune | 43 | Second souffle, Rage, Imposition des mains | — |
| A3 | Emplacement de sort et niveau dépensé | `cost.slot`, `slot.level` dans les formules, montée en puissance | existe | celle du sort | 35 | Projectile magique, Boule de feu, Soins | — |
| A4 | Objet consommé | `cost.consume_item` (fiole, munition, composante coûteuse) | existe | celle de l'activation | 6 | Rappel à la vie, Restauration suprême, Potion de soins | — |
| A5 | Charges d'objet rendues en nombre tiré | ressource qui rend `recharge_amount` (`1d6 + 1`, tiré par le serveur) à l'aube ou à tout autre moment, jamais au-delà du maximum ; `last_charge` : le dé de la dernière charge, l'objet détruit ou devenu ordinaire ; le coût en charges lit `slot.level`, la condition aussi (V4-111, `chargesObjet.ts`) | existe | aucune | 5 | Baguette de projectiles magiques, Bâton de feu, Bâton de guérison | — |
| A6 | Usages de créature : recharge 5-6, « x par jour » | ressource de créature dans le bloc `resources` commun (`recharge_roll` pour le d6 du début de tour, `long_rest` pour « x par jour ») ; l'état reste dans l'instance de combat (V4-104, `creatureRecharge.ts`) | existe | aucune | 5 | Araignée géante, Dragon rouge adulte, Ankheg | — |
| A7 | Réaction à un jet | `trigger: roll` : le sien ou celui d'un autre, à un moment (lancé, touché, raté, naturel, critique), avec ou sans fenêtre | existe | réaction ou rien | 24 | Bouclier, Marque du chasseur, Attaque sournoise | — |
| A8 | Réaction à un événement hors jet | `trigger: event` (une créature lance un sort à portée, quitte l'allonge ou y entre, est attaquée, on subit des dégâts) et `event_operations` (`cancel` avec sauvegarde, `weapon_attack`) : peut annuler l'action qui la déclenche (V4-109, `reactionsAuxEvenements.ts`) | existe | réaction | 8 | Contresort, Représailles, Tactiques défensives | — |
| A9 | Déclencheur passif sur un événement | bloc `triggers` : 20 événements (début et fin de tour, touché, JS raté, repos…) | existe | aucune | 8 | Restauration magique, Athlète accompli, Ingénieux | — |
| A10 | Chute à 0 PV | événements `drops_to_zero` (subi) et `reduces_to_zero` (infligé) ; opération `stay_at_1` payée par une ressource ou une sauvegarde, sauf types de dégâts ou critique (V4-109) | existe | aucune ou réaction | 4 | Bénédiction du ténébreux, Acharnement, Zombi | — |
| A11 | Une fois par tour ou par round | `limit` | existe | — | 6 | Attaque sournoise, Frappe étourdissante, Frénésie | — |
| A12 | Proposée après un sort lancé | `trigger: spell_cast` (école, avec emplacement) | existe | aucune | 5 | Faveur de déplacement dimensionnel, Disciple de la vie, Façonneur de sorts | — |
| A13 | Recharge à l'Initiative | recharge `initiative` dans `RULE_RECHARGES` (aussi à tout repos), événement `initiative`, `restore_resource` avec `up_to` pour « en tout ou en partie » (V4-109) | existe | aucune | 3 | Faveur du destin, Rage persistante, Inspiration supérieure | — |
| A14 | Option au jet | bloc `roll_options` (V4-211, ADR 0190) : les jets où l'option se propose, son libellé, et ce qu'elle demande, un geste du moteur (`ROLL_GESTURES`) ou une activation de la même fiche ; conditions `if_option`, `after`, `spell`, `other_creature_m` | existe | hors échantillon | — | Témérité, Coup brutal, Métamagie, Déluge de coups, Arme sacrée | — |

### B — Cibles et zones

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| B1 | Cibles | `targets` : soi, créature, allié, ennemi, point ; nombre en formule ; portée en mètres ; doit voir | existe | — | 21 | Projectile magique, Soins, Bénédiction | — |
| B2 | Zone géométrique | `targets.area` : cône, ligne, sphère, cube ; posée sur un plan, lue en zones abstraites sans plan (à trancher par V4-61) | partielle | — | 19 | Boule de feu, Mains brûlantes, Toile d'araignée | V4-61 |
| B3 | Filtre de cible | `targets.filter` (`zTargetFilter`), fermé : type de créature visé ou exclu, taille maximale, « blessée », « a une tête », un état porté ; une seule fonction, `filtreDeCible` (`targetRestriction.ts`), pour l'activation, le sort et la créature ; dans une zone le filtre trie qui est touché ; `exclureChoisies` épargne des créatures choisies d'une zone (Façonneur de sorts) ; un fait inconnu ne refuse pas (V4-107) | existe | — | 11 | Immobilisation de personne, Esprits gardiens, Métamorphose | — |
| B4 | Restriction par étiquette | `untargetable.*`, `immune.spell.*` (M15) | existe | — | 1 | Amulette d'antidétection | — |
| B5 | Marque sur une cible | condition « porte l'effet X que j'ai posé » : `target_bears_effect` pour un modificateur (lu au jet par `marquesDe`), `bears_effect` (`who`, `key`, `from`) pour un déclencheur ou un prérequis (V4-107) | existe | — | 3 | Marque du chasseur | — |

### C — Effets immédiats

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| C1 | Jet de sauvegarde à branches | `saving_throw` : `on_fail`, `on_pass`, moitié | existe | — | 35 | Boule de feu, Fléau, Mains brûlantes | — |
| C2 | Jet d'attaque comme effet | `attack` dans `zEffect` : corps à corps ou à distance, d'arme ou de sort, bonus en formule, branches `on_hit` / `on_miss`, dés doublés au critique (V4-104) ; les sorts y passent en V4-55, les fiches de monstres en V4-60 | existe | — | 16 | Rayon de givre, Arme spirituelle, Déviation d'assaut | — |
| C3 | Dégâts typés | `deal_damage`, formule | existe | — | 27 | Projectile magique, Boule de feu, Mains brûlantes | — |
| C4 | Soins | `heal` | existe | — | 11 | Soins, Second souffle, Imposition des mains | — |
| C5 | PV temporaires | `temp_hp` | existe | — | 6 | Métamorphose, Forme sauvage, Bénédiction du ténébreux | — |
| C6 | Poser ou retirer un état | `apply_condition`, `remove_condition` | existe | — | 26 | Immobilisation de personne, Toile d'araignée, Restauration suprême | — |
| C7 | Modificateur ponctuel | `apply_modifier` | existe | — | 5 | Rayon de givre, Vampire, Ombre | — |
| C8 | Budget d'action accordé | `grant_budget` | existe | — | 3 | Sursaut d'action, Poussée d'adrénaline | — |
| C9 | Lancer un sort | `cast_spell` (gratuit ou payé) ; depuis un objet (V4-59, ADR 0157) : niveau en formule de la quantité de charges, DD et attaque fixes, sort inscrit (`@inscribed`), sur la liste de la classe, test de niveau trop haut | existe | — | 9 | Initié à la magie, Lignage elfique, Lignage gnome | — |
| C10 | Dépenser ou rendre une ressource | `spend_resource`, `restore_resource` | existe | — | 1 | Ressourcement | — |
| C11 | Déplacement forcé | pousser ou attirer de X m, en ligne droite depuis la source, taille maximale ; l'effet `move` dans sa forme `forced` (V4-113) ; une seule fonction, `pousserSurLePlan` (`deplacementForce.ts`), pour la bousculade (V4-68), la botte Poussée (V4-119), les sorts (Vague tonnante) et les aptitudes ; à la table, la même dans un plan ouvert (`pousserSansMurs`) ; sans plan, les zones (`zoneDeLaPoussee`) ; ni attaque d'opportunité ni événement de mouvement | existe | — | 5 | Lutteur, Technique de la paume, Agrippé | — |
| C12 | Téléportation | soi ou une autre créature, jusqu'à X m, vers un point vu ou un lieu décrit (arrivée occupée : 4d6 de force, échec) ; échange de places ; compagnons consentants à 1,5 m ; effet `teleport` (`to`, `swap_with`, `companions`), `teleportation.ts` (V4-133, V4-113) | existe | — | 3 | Foulée brumeuse, Porte dimensionnelle, Faveur de déplacement dimensionnel | — |
| C13 | Transformation | `transform` : profil recouvert ou remplacé | existe | — | 4 | Métamorphose, Forme sauvage, Vampire | — |
| C14 | Invocation | `summon` : une créature alliée pilotée par le moteur | existe | — | 3 | Convocation de dragon, Sac à malices | — |
| C15 | Profil de créature en formules | PV, CA, maîtrise, bonus d'attaque, DD et nombre d'attaques selon le niveau de l'emplacement ou les nombres du lanceur (`stat_block.profile_formulas`, `creatureProfile`, V4-117) ; calculé au lancer, posé sur la ligne de combat ; ses variantes au choix (`profile_formulas.variants`, V4-121) ; une créature au choix parmi des formes ou un type et un FP maximal, une seule à la fois (`summon.creature_choices`, `replaces`, V4-122) | existe | — | 4 | Convocation de dragon, Appel de destrier, Appel de familier, Convocation d'élémentaire (Manuel) | — |
| C16 | Révéler | détecter dans un rayon la magie (et l'école d'un sort), des créatures par type, les poisons et maladies, à travers ce qui ne bloque pas (30 cm de pierre, de terre ou de bois, 2,5 cm de métal, une feuille de plomb, un mur de pièce) ; une créature inconnue n'est pas nommée ; effet `reveal` (`what`, `creature_types`, `range_m`), `reveler.ts` (V4-112) ; V5-40 : sur UNE créature visée, ce qu'elle dissimule (`concealed`, sans jet) et ses pensées (`mind` : ce qu'elle pense de qui lance, et une chose cachée), joués en solo par `sortsSurLEsprit.ts` | existe | — | 3 | Détection de la magie, Détection du mal et du bien, Doppelganger | — |
| C17 | Relever un mort | délai maximal, PV rendus (un nombre ou tous), malus aux Tests d20 qui baisse par repos long, ni vieillesse ni Mort-vivant selon le sort, anatomie restituée, corps neuf ; effet `raise_dead`, `relever.ts` (V4-112) ; la date de la mort et le malus posé : V4-175 | existe | — | 1 | Retour à la vie, Rappel à la vie, Résurrection | — |
| C18 | Imposer une conduite | le prochain tour de la cible pris dans une liste fermée (approcher, fuir, lâcher, s'arrêter), « ne vous attaque pas », duel ; brique `conduct` d'un effet qui dure (`conduite.ts`), un ordre fixé (la variante du sort, ou « Sers » pour Domination) ou une table tirée à la bascule de tour (`tirerALaBascule`) | existe | — | 5 | Suggestion, Injonction, Confusion, Domination | — |
| C19 | Effet seulement décrit | `narrate_hint` et une ligne `coverage` : l'échappatoire, comptée comme lacune | existe | — | 0 | — | — |
| C20 | Mettre fin à un effet qui dure | par niveau de sort (au-delà, un test d'incantation contre 10 + le niveau), par étiquette fermée (`curse`), par état (Charmé, Pétrifié) ; tous, ou un seul au choix ; effet `end_effect`, `dissiper.ts`, l'expiration `ended` (V4-112) | existe | — | 4 | Dissipation de la magie, Délivrance des malédictions, Restauration suprême | — |

### D — Effets qui durent

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| D1 | Effet qui dure | `durable_effects` : durée, concentration, fin sur événement, modificateurs, états | existe | — | 47 | Bouclier, Bénédiction, Fléau | — |
| D2 | Sauvegarde répétée | `repeat_save` en fin de tour | existe | — | 6 | Immobilisation de personne, Confusion, Goule | — |
| D3 | Jeton | `token` : une activation accordée au porteur, valeurs figées | existe | — | 1 | Inspiration bardique | — |
| D4 | Aura de modificateurs | `aura` : rayon, camp, tant que la source n'est pas neutralisée | existe | — | 1 | Aura de dévotion | — |
| D5 | Zone qui agit | `zone` de l'effet qui dure (`zZoneBrick`) : forme ronde ou carrée, ancrée sur le porteur (elle le suit) ou sur l'objet du sort (posée, déplacée par son jeton) ; `hits` à l'entrée (une fois par tour et par créature), au début ou à la fin du tour : sauvegarde au DD figé à la pose, dégâts (moitié sur une réussite), états ; `zones.ts` (V4-108). Murs (V4-143, ADR 0172) : brique `wall`, une ligne ou un anneau centré sur l'objet du sort, qui bloque le passage ou la vue et n'agit que d'un côté (`hits[].where`) ; Silence : `silenced` et Assourdi là où l'on se tient ; V4-179 : moment `appear` (apparition du mur), `wall.pushes_out`, `wall.cover`, mur posé par le moteur en solo ; `wall.panels` (pans qu'on brise, marques `pan:` sur l'objet du sort) et `wall.destroyed_by` ; V4-181 : `wall.movement_cost`, `wall.blocks_projectiles`, `hits[].where: "breach"`, poussée du côté choisi ; `hits[].where: "near"` + `reach` + `needs_sight`, `hits[].hold` (tenue avec sauvegarde répétée comptée, ou au début du tour de la source), `wall.blocks_spells`, `wall.fails_if_occupied`, `wall.layers` + `layers_ac` (couches qu'on détruit une à une, marques `couche:`) et `hits[].layer`, `wall.free_shape` (tracé à coudes, `wall.trace`), `scene.light` (une zone qui éclaire), `scene.gas` + `wall.repels_gas` (un gaz effacé là où souffle le mur), `wall.bars` (n'arrête que le petit volant ou un état : Mur de vent, Forme gazeuse), `hits[].hold.until_turn_end` + `restrictions` (Nuage nauséabond), `appear` à la première pose d'un objet de sort, `zone.drift` (Brume mortelle qui s'éloigne), `zone.area_size` (taille selon l'emplacement) ; V4-187 : `zone.aimed` + `aim` (ligne dirigée depuis le porteur), `zone.wind` (gaz dispersés, vent contraire), `hits[].push` (Bourrasque) | existe | — | 5 | Toile d'araignée, Esprits gardiens, Mur de feu | — |
| D6 | Zone qui change la scène | `zone.scene` : visibilité réduite ou nulle, ténèbres (magiques : la vision dans le noir n'y voit pas), terrain difficile, silence ; lue par la perception (`canSee`, sur la ligne de vue) et le décompte des pas (`coutDuPas`) (V4-108). Mur qui bloque et silence appliqué : V4-143 | existe | — | 5 | Toile d'araignée, Esprits gardiens, Ténèbres | — |
| D7 | Activation répétable tant que l'effet dure | le jeton sans limite d'usages tant que l'effet dure (`token.unlimited`) et l'effet `transfer_effect` (déplacer un effet posé vers une autre cible, `when_bearer: down` si son porteur doit être tombé : `transfererEffet`) (V4-107). Déplacer une zone : son objet de sort (V4-108) | existe | bonus ou Magie | 6 | Arme spirituelle, Marque du chasseur, Image silencieuse | — |
| D8 | Restrictions d'actions | `restrictions` de l'effet qui dure : ne peut pas agir, réagir, se déplacer, parler, lancer de sort, garder sa concentration ; « une seule chose par tour » ; V4-181 : attaquer (`no_attack`, Forme gazeuse) | existe | — | 10 | Rage, Technique de la paume, Neutralisé | — |
| D9 | Jets subis | `rolls` de l'effet qui dure : les jets contre le porteur ont l'avantage ou le désavantage (selon la distance), critique d'office au contact, critique annulé ; ses sauvegardes ratées d'office, de la même forme que `forced_save_failures` | existe | — | 15 | Témérité, Frappe étourdissante, Tactiques défensives | — |
| D10 | Lien à la source | `source_link` de l'effet qui dure : ne peut s'approcher de la source, ne peut nuire au charmeur, désavantage tant que la source est en vue, désavantage contre une autre cible que la source | existe | — | 6 | Charme-personne, Vampire, Charmé | — |
| D11 | Effet périodique | `periodic` de l'effet qui dure : dégâts ou soins au début ou à la fin de chaque tour du porteur, figés à la pose, lancés par le serveur à la bascule (V4-108) | existe | — | 4 | Troll, Vampire, Cube gélatineux | — |

### E — Valeurs et modificateurs permanents

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| E1 | Modificateur permanent | `modifiers` : cible fermée, formule, dé de bonus, par niveau | existe | aucune | 39 | Bénédiction, Fléau, Rage | — |
| E2 | Défenses | résistance, vulnérabilité, immunité aux dégâts | existe | aucune | 19 | Rage, Faveur de l'esprit nocturne, Défense de chasseur supérieure | — |
| E3 | Sens, vitesses, lumière émise | `sense.*`, `speed.*`, `light` ; V4-187 : une lumière en cône que le porteur tourne, `beam` de l'effet qui dure (lanterne sourde ou objet maison), et l'étiquette `open_flame` d'une flamme nue que le vent éteint | existe | aucune | 16 | Arme sacrée, Monte-en-l'air, Ailes draconiques | — |
| E4 | CA alternative et conditions d'équipement | `ac_unarmored`, `when` (armure, bouclier, propriété de l'arme) | existe | aucune | 5 | Rage, Attaque sournoise, Déplacement sans armure | — |
| E5 | Attaques par action, action en action bonus | `attacks`, `bonus_action.*` ; sur la fiche, mais un seul geste par tour en solo (V4-64) | partielle | action ou bonus | 5 | Action rusée, Déluge de coups, Attaque supplémentaire | V4-64 |
| E6 | Sauvegarde contre une source | un modificateur de sauvegarde (avantage, désavantage, bonus) qui porte sa condition `if` : `save_vs_condition` (l'état que la sauvegarde évite ou termine), `situation` `save_vs_spell`, `save_vs_magic`, `save_vs_seen_source` ; la sauvegarde porte sa source jusqu'au jet (V4-106, `situation.ts`). L'immunité à un état donnée par une règle (Aura de dévotion) reste à V4-131 | existe | aucune | 6 | Aura de dévotion, Résistance naine, Ascendance féerique | — |
| E7 | Avantage selon la situation | un modificateur de jet qui porte sa condition `if`, sous-ensemble de `zCondition` : `and`, `or`, `not`, `has_condition` (porteur ou cible, états inclus compris), `situation` (`ally_adjacent_to_target`, `target_marked_by_self`, `unseen_by_target`, `in_sunlight`) ; le serveur établit les faits au jet, un fait inconnu est faux (V4-106, `situation.ts`) | existe | aucune | 16 | Marque du chasseur, Charme-personne, Attaque sournoise | — |
| E8 | Maîtrises | armes, armures, compétences, outils, langues, expertise | existe | aucune | 6 | Compétent, Acolyte, Soldat | — |
| E9 | Retouche d'une règle par une autre | `zPatch` : portée d'aura, recharge, durée, portée d'activation | existe | aucune | 2 | Rage persistante, Sort mineur appuyé | — |
| E10 | Choix au niveau ou au repos | `choices` (manœuvres, métamagie, formes, terrain), `refresh` | existe | aucune | 12 | Forme sauvage, Décharge déchirante, Métamagie : sort accéléré | — |
| E11 | Sorts accordés ou toujours préparés | bloc `granted_spells` (V4-57, ADR 0155) sur la fiche de l'aptitude, du don ou du lignage (V4-58 : ils prennent la caractéristique d'incantation choisie sur la fiche) : `key`, `at_level` (niveau de classe pour une aptitude de classe ou de sous-classe), `always_prepared` ; les listes au choix restent dans `choices` | existe | aucune | 10 au SRD, 20 aptitudes personnelles | Sorts de domaine, Sorts de serment, Découvertes magiques | — |
| E12 | Capacité de monde | une cible de modificateur dans une liste fermée (`capacitesDeMonde.ts`, V4-110), un lecteur chacune : `breathe.water` et `walk.water` (l'eau, `survival.ts`), `fall.slow` (la chute, `survival.ts`), `rest.trance` (le repos long en 4 h, `sleepRest.ts`), `hide.behind_larger` (se cacher, `cache.ts`), `hearing.none` (Assourdi : le réveil au bruit, le test d'ouïe raté d'office, `perception.ts`), `sight.darkness` (Vision du diable, `canSee`) ; un sort la donne par un effet qui dure (genre `buff`) ; V4-92 fera déclencher l'eau et la chute par le milieu | existe | aucune | 13 | Faveur de l'esprit nocturne, Transe, Agilité halfeline | — |
| E13 | Prérequis | `prerequisites` v2 (V4-56, ADR 0153) : niveau, caractéristique (l'une ou l'autre), capacité (lancer des sorts, magie de pacte, style de combat), formation aux armures ; `text` en échappatoire non jugée ; jugés par la création de personnage | existe | — | 13 au SRD, 58 dons personnels | Lutteur, Faveur épique, Maître des armes lourdes | — |
| E14 | Hausse de caractéristique | un choix `ability` avec `increase` (`amount`, `max` jusqu'à 30) ; le modificateur porte son plafond (V4-56) | existe | — | 8 au SRD, 46 dons personnels | Lutteur, Faveur de combat irrésistible, Faveur du rappel des sorts | — |
| E15 | Identité de don | bloc `feat` : catégorie (origine, général, style de combat, faveur épique), répétable avec un choix distinct (V4-56) | existe | — | 17 au SRD, 58 dons personnels | Initié à la magie, Doué, Archerie | — |
| E16 | Aptitudes de sous-classe par renvoi | `subclass_features` v2 : `{ feature, level }` vers des fiches `feature`, comme la classe (V4-57) ; une sous-classe ne recopie plus d'aptitude | existe | — | 12 sous-classes SRD, 36 personnelles | Champion, Domaine de la Vie, Serment de dévotion | — |
| E17 | Colonne propre à la sous-classe | `subclass_features.columns` et `rows` (`value` ou `die`), fondus dans la progression de la classe ; une ressource la lit en `column.<clé>` (V4-57) | existe | — | 0 au SRD ; des sous-classes personnelles à dés propres l’attendent | — | — |
| E18 | Taille de la créature | cible `size` (rang de 0, Très petite, à 5, Gargantuesque ; Moyenne par défaut), posée par l'espèce (`species_traits.sizes`, un choix `<espèce>.size` quand il y en a deux) ; lue par la lutte, la poussée et la traînée (V4-58) | existe | aucune | 9 espèces au SRD, 1 personnelle | Halfelin, Tieffelin, Humain | — |
| E19 | Fiche de lignage | `species_traits.lineage_of` : la fiche nomme son espèce, le personnage reçoit les traits, la taille et la vitesse de l'espèce puis les siens, et les sorts du lignage par niveau (`granted_spells`, E11) (V4-58, ADR 0156) | existe | aucune | 24 lignages au SRD | Drow, Gnome des roches, Ancêtre draconique rouge | — |
| E20 | Objet qui reçoit une base ou un sort | `item_properties.receives` (`weapon`, `armor`, `spell`) ; la ligne d'inventaire garde la base en `ref` et la fiche magique en `magic`, ou le sort inscrit en `spell` ; condition `when.this_item` pour un bonus « avec cette arme » (V4-59, ADR 0157) | existe | aucune | 8 objets au SRD | Arme +1, Armure +2, Parchemin de sort | — |
| E21 | Harmonisation lisible | `item_properties.attunement_by` (`classes`, `spellcaster`), jugée à la liaison et au lancer ; le texte reste le libellé (V4-59, ADR 0157) | existe | aucune | 23 objets au SRD, 10 personnels | Bâton de puissance, Robe de l'archimage, Baguette du mage de guerre | — |

### F — Créatures

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| F1 | Attaque de créature chiffrée | `actions[].play` : l'effet `attack` (C2) ou `damage` avec sauvegarde, coût, allonge, portée, usage (V4-60, ADR 0160), action commune `takes` et déplacement `moves` (V4-139), `no_combat_effect` (V4-140) ; sans `play`, lu dans le texte anglais ou français | existe | action | 22 | Gobelin guerrier, Loup, Ogre | — |
| F2 | Multiattaque | une action qui enchaîne des attaques nommées, avec variantes et remplacement (`zMultiattack`, `multiattaque.ts`, V4-104) ; lue dans 170 des 171 multiattaques du SRD (l'Hydre reste à une attaque) | existe | action | 11 | Troll, Goule, Dragon rouge adulte | — |
| F3 | Actions et résistance légendaires | budget hors tour (`legendary_actions.uses`, 3 par défaut) dépensé par les actions au coût `legendary` à la fin du tour d'une autre créature, rendu au début du sien, avec le verrou « pas avant son prochain tour » ; Résistance légendaire (`usage` du trait, x par jour) qui change une sauvegarde ratée en réussite dans `resolveEffect` (`legendaryResistance` de la cible), d'office pour un PNJ (`legendaires.ts`, V4-115) | existe | hors tour | 3 | Dragon rouge adulte, Liche, Vampire | — |
| F4 | Incantation de PNJ | sorts à volonté et par jour (V3.2-161) ; depuis V4-135, `actions[].play.spellcasting` : caractéristique, DD, bonus, sorts par clé, lue à l'import et gardée par une fiche traduite ; V4-139 : aussi en action bonus et en réaction (Foulée brumeuse, Bouclier, Contresort) | existe | action | 3 | Dragon rouge adulte, Liche, Mage | — |
| F5 | Exception sur les dégâts subis | « sauf s'il a subi des dégâts de feu ou d'acide » : la marque `subi:<type>` posée par `applyEffects` sur une créature, effacée au début de son tour ; `unless_damaged_by` de l'effet de chaque tour (D11) la lit (Régénération du troll, lue dans le texte du trait) ; la Robustesse de mort-vivant lit le type du coup qui la fait tomber (A10) (V4-115) | existe | aucune | 3 | Zombi, Troll, Vampire | — |

### G — Hors combat et monde

| Code | Brique | Forme | État | Phase | Règles (échantillon) | Exemples du SRD | Ticket |
|---|---|---|---|---|---:|---|---|
| G1 | Effet sur un objet du monde | ouvrir, réparer, verrouiller, briser (effet `object_effect`, `objetDuMonde.ts` ; à la table, bloc « Magie du lieu », V4-196) ; contenir (cible `contain.lb`, `encumbrance.ts`) | existe | — | 2 | Sac sans fond, Carafe intarissable | — |
| G2 | Illusion à percer | une image ou un son posé dans la scène, un test d'Investigation contre le DD (effet `create_illusion`, `illusion.ts` ; Terrain hallucinatoire et bloc « Magie du lieu » de la table, V4-196) | existe | — | 3 | Image silencieuse, Tarot fantasmagorique, Mimique | — |
| G3 | Voyage lointain | déplacer le groupe vers un lieu connu ou un autre plan (effet `travel_far`, table de familiarité, `voyageLointain.ts` ; V4-196 : plans = pages de lieu marquées, cercles connus, temps en ville, objet lié, Cercle de téléportation, Voie végétale) | existe | — | 1 | Téléportation | — |
| G4 | Table tirée | « le MJ décide » devenu une table ou un choix contraint en données ; effet `roll_table` (un dé, des plages, des effets par entrée) et table de conduite (`tableTiree.ts`) | existe | — | 8 | Confusion, Sac à malices | — |
| G5 | Vieillir | des années prises d'un coup (effet `age`) ; règle de tous pour qui a une vie, âge de l'espèce sinon ; en solo | existe | — | — | sorts composés | [V5-41](backlog-v5/04-les-regles-sans-classes/41-les-poignees-du-temps-et-de-la-matiere.md) |
| G6 | Retour d'un round | le combat revient au tour précédent (effet `rewind_round`, `retourDUnRound.ts`), d'après le journal ; en solo | existe | — | — | sorts composés | [V5-41](backlog-v5/04-les-regles-sans-classes/41-les-poignees-du-temps-et-de-la-matiere.md) |
| G7 | Transmuter | des lots du sac deviennent d'autres lots (effet `transmute`, `transmuter.ts`), un cinquième perdu ; en solo | existe | — | — | sorts composés | [V5-41](backlog-v5/04-les-regles-sans-classes/41-les-poignees-du-temps-et-de-la-matiere.md) |
| G8 | Catastrophe | un sort de dégâts de 150 m de rayon et plus sur une ville : morts, lieux, fait daté (`catastrophe.ts`) ; en solo | existe | — | — | sorts composés | [V5-41](backlog-v5/04-les-regles-sans-classes/41-les-poignees-du-temps-et-de-la-matiere.md) |

Hors du compte (contenu composé des règles sans classes, V5-40) : **effacer un souvenir** (effet `forget`, `scene.oublis`) et **commander au ciel** (effet `call_weather`, `cielAppele.ts`), joués en solo.

## 2. Les comptes par brique

« Échantillon SRD » et « Contenu personnel » comptent les règles de l'échantillon qui emploient la brique (une règle compte une fois par brique).

| Code | Brique | État | Échantillon SRD | Contenu personnel | Total | Phase |
|---|---|---|---:|---:|---:|---|
| A1 | Activation au clic | existe | 53 | 15 | 68 | celle du coût |
| A2 | Ressource déclarée par la règle | existe | 34 | 9 | 43 | aucune |
| A3 | Emplacement de sort et niveau dépensé | existe | 29 | 6 | 35 | celle du sort |
| A4 | Objet consommé | existe | 5 | 1 | 6 | celle de l'activation |
| A5 | Charges d'objet rendues en nombre tiré | existe | 5 | 0 | 5 | aucune |
| A6 | Usages de créature : recharge 5-6, « x par jour » | existe | 4 | 1 | 5 | aucune |
| A7 | Réaction à un jet | existe | 21 | 3 | 24 | réaction ou rien |
| A8 | Réaction à un événement hors jet | existe | 4 | 4 | 8 | réaction |
| A9 | Déclencheur passif sur un événement | existe | 5 | 3 | 8 | aucune |
| A10 | Chute à 0 PV | existe | 3 | 1 | 4 | aucune ou réaction |
| A11 | Une fois par tour ou par round | existe | 5 | 1 | 6 | — |
| A12 | Proposée après un sort lancé | existe | 3 | 2 | 5 | aucune |
| A13 | Recharge à l'Initiative | existe | 3 | 0 | 3 | aucune |
| B1 | Cibles | existe | 17 | 4 | 21 | — |
| B2 | Zone géométrique | partielle | 14 | 5 | 19 | — |
| B3 | Filtre de cible | existe | 10 | 1 | 11 | — |
| B4 | Restriction par étiquette | existe | 1 | 0 | 1 | — |
| B5 | Marque sur une cible | existe | 1 | 2 | 3 | — |
| C1 | Jet de sauvegarde à branches | existe | 25 | 10 | 35 | — |
| C2 | Jet d'attaque comme effet | existe | 12 | 4 | 16 | — |
| C3 | Dégâts typés | existe | 20 | 7 | 27 | — |
| C4 | Soins | existe | 7 | 4 | 11 | — |
| C5 | PV temporaires | existe | 4 | 2 | 6 | — |
| C6 | Poser ou retirer un état | existe | 21 | 5 | 26 | — |
| C7 | Modificateur ponctuel | existe | 4 | 1 | 5 | — |
| C8 | Budget d'action accordé | existe | 2 | 1 | 3 | — |
| C9 | Lancer un sort | existe | 8 | 1 | 9 | — |
| C10 | Dépenser ou rendre une ressource | existe | 1 | 0 | 1 | — |
| C11 | Déplacement forcé | existe | 3 | 2 | 5 | — |
| C12 | Téléportation | existe | 3 | 0 | 3 | — |
| C13 | Transformation | existe | 4 | 0 | 4 | — |
| C14 | Invocation | existe | 2 | 1 | 3 | — |
| C15 | Profil de créature en formules | existe | 1 | 3 | 4 | — |
| C16 | Révéler | existe | 2 | 1 | 3 | — |
| C17 | Relever un mort | existe | 1 | 0 | 1 | — |
| C18 | Imposer une conduite | existe | 4 | 1 | 5 | — |
| C19 | Effet seulement décrit | existe | 0 | 0 | 0 | — |
| C20 | Mettre fin à un effet qui dure | existe | 2 | 2 | 4 | — |
| D1 | Effet qui dure | existe | 38 | 9 | 47 | — |
| D2 | Sauvegarde répétée | existe | 5 | 1 | 6 | — |
| D3 | Jeton | existe | 1 | 0 | 1 | — |
| D4 | Aura de modificateurs | existe | 1 | 0 | 1 | — |
| D5 | Zone qui agit | existe | 4 | 1 | 5 | — |
| D6 | Zone qui change la scène | existe | 5 | 0 | 5 | — |
| D7 | Activation répétable tant que l'effet dure | existe | 3 | 3 | 6 | bonus ou Magie |
| D8 | Restrictions d'actions | existe | 8 | 2 | 10 | — |
| D9 | Jets subis | existe | 14 | 1 | 15 | — |
| D10 | Lien à la source | existe | 5 | 1 | 6 | — |
| D11 | Effet périodique | existe | 4 | 0 | 4 | — |
| E1 | Modificateur permanent | existe | 33 | 6 | 39 | aucune |
| E2 | Défenses | existe | 16 | 3 | 19 | aucune |
| E3 | Sens, vitesses, lumière émise | existe | 12 | 4 | 16 | aucune |
| E4 | CA alternative et conditions d'équipement | existe | 5 | 0 | 5 | aucune |
| E5 | Attaques par action, action en action bonus | partielle | 5 | 0 | 5 | action ou bonus |
| E6 | Sauvegarde contre une source | existe | 4 | 2 | 6 | aucune |
| E7 | Avantage selon la situation | existe | 12 | 4 | 16 | aucune |
| E8 | Maîtrises | existe | 4 | 2 | 6 | aucune |
| E9 | Retouche d'une règle par une autre | existe | 2 | 0 | 2 | aucune |
| E10 | Choix au niveau ou au repos | existe | 11 | 1 | 12 | aucune |
| E11 | Sorts accordés ou toujours préparés | existe | 8 | 2 | 10 | aucune |
| E12 | Capacité de monde | existe | 11 | 2 | 13 | aucune |
| E13 | Prérequis | existe | — | — | — | — |
| E14 | Hausse de caractéristique | existe | — | — | — | — |
| E15 | Identité de don | existe | — | — | — | — |
| F1 | Attaque de créature chiffrée | existe | 20 | 2 | 22 | action |
| F2 | Multiattaque | existe | 9 | 2 | 11 | action |
| F3 | Actions et résistance légendaires | existe | 3 | 0 | 3 | hors tour |
| F4 | Incantation de PNJ | existe | 3 | 0 | 3 | action |
| F5 | Exception sur les dégâts subis | existe | 3 | 0 | 3 | aucune |
| G1 | Effet sur un objet du monde | existe | 2 | 0 | 2 | — |
| G2 | Illusion à percer | existe | 3 | 0 | 3 | — |
| G3 | Voyage lointain | existe | 1 | 0 | 1 | — |
| G4 | Table tirée | existe | 2 | 6 | 8 | — |

## 3. La couverture de l'échantillon

| Famille (SRD) | Règles | Exprimables aujourd'hui | À compléter (brique partielle) | Brique manquante | Dont une brique étroite (§7) |
|---|---:|---:|---:|---:|---:|
| Sorts | 31 | 5 (16 %) | 9 (29 %) | 17 (55 %) | 0 |
| Aptitudes et dons | 31 | 16 (52 %) | 6 (19 %) | 9 (29 %) | 3 |
| Sous-classes | 24 | 15 (62 %) | 4 (17 %) | 5 (21 %) | 2 |
| Espèces et historiques | 26 | 18 (69 %) | 1 (4 %) | 7 (27 %) | 2 |
| Objets magiques | 26 | 12 (46 %) | 8 (31 %) | 6 (23 %) | 0 |
| Créatures | 25 | 4 (16 %) | 3 (12 %) | 18 (72 %) | 1 |
| États | 15 | 2 (13 %) | 3 (20 %) | 10 (67 %) | 1 |
| **Ensemble** | 178 | 72 (40 %) | 34 (19 %) | 72 (40 %) | 9 |

| Famille (SRD et personnel) | Règles | Exprimables aujourd'hui | À compléter (brique partielle) | Brique manquante | Dont une brique étroite (§7) |
|---|---:|---:|---:|---:|---:|
| Sorts | 38 | 7 (18 %) | 10 (26 %) | 21 (55 %) | 0 |
| Aptitudes et dons | 37 | 17 (46 %) | 7 (19 %) | 13 (35 %) | 4 |
| Sous-classes | 31 | 15 (48 %) | 6 (19 %) | 10 (32 %) | 3 |
| Espèces et historiques | 30 | 21 (70 %) | 2 (7 %) | 7 (23 %) | 2 |
| Objets magiques | 33 | 15 (45 %) | 9 (27 %) | 9 (27 %) | 2 |
| Créatures | 29 | 4 (14 %) | 4 (14 %) | 21 (72 %) | 1 |
| États | 15 | 2 (13 %) | 3 (20 %) | 10 (67 %) | 1 |
| **Ensemble** | 213 | 81 (38 %) | 41 (19 %) | 91 (43 %) | 13 |

Le rapport entre briques et règles : **70 briques pour 213 règles** dans l'échantillon. Sur le corpus, environ 1 700 fiches au SRD et 300 personnelles, il tombe à **une brique pour une trentaine de règles**. Les familles ne se découpent pas en briques à elles : 51 des 70 briques servent dans au moins deux familles, et l'effet qui dure comme la pose d'un état servent dans les sept.

## 4. Ce que les comptes disent du vocabulaire

**Le vocabulaire des aptitudes suffit, étendu.** Les briques les plus employées sont celles du `zEffect` et des activations : l'activation au clic (68 règles), l'effet qui dure (47), la ressource déclarée (43), le modificateur permanent (39), l'emplacement de sort et la sauvegarde à branches (35 chacun), les dégâts (27), la pose d'un état (26). Ce que les trois autres vocabulaires savent dire en plus s'y range :

| Ce que dit un autre vocabulaire | Devient | Brique |
|---|---|---|
| L'attaque d'un sort (bloc `effects`), l'attaque d'un monstre (bloc `actions`) | un effet « jet d'attaque » à branches, avec les effets à la touche | C2 |
| Le champ `detect` d'un sort | un effet « révéler » | C16 |
| Les charges d'un objet (bloc `charges`, recharge en texte) | une ressource dont la recharge rend un nombre tiré | A5 |
| La recharge 5-6 d'un monstre, lue dans son texte | une ressource de créature | A6 |
| Le champ `grant: temp_hp` d'un sort | l'effet `temp_hp`, qui existe déjà | C5 |

Aucune brique ne demande un vocabulaire à part. **La décision de l'auteur tient** ; l'ADR de V4-61 peut l'écrire sans réserve.

**Le nombre de types d'effet reste petit.** Le `zEffect` en compte 18. Les briques manquantes en ajoutent sept : le jet d'attaque (C2), la téléportation (C12), révéler (C16), relever un mort (C17), imposer une conduite (C18), mettre fin à un effet (C20), et le déplacement forcé, qui étend `move` plutôt que d'en créer un. Le profil d'une convocation (C15) n'est pas un effet : c'est une forme de fiche de créature. Total : 25, sous le plafond de trente.

**Les briques qui vivent ailleurs que dans le `zEffect`** : les restrictions d'actions, les jets subis et le lien à la source (D8, D9, D10) vont dans l'effet qui dure, comme les modificateurs et l'aura ; les zones qui agissent ou qui changent la scène (D5, D6) sont un effet qui dure posé sur un lieu au lieu d'une créature ; la multiattaque et les actions légendaires (F2, F3) sont des formes de coût et de budget, comme l'action bonus.

**La règle des trois, brique par brique.** Toutes les briques communes nouvelles servent au moins trois règles du corpus ; ce qui en sert moins devient une brique étroite (§7), pas un texte décrit. Quatre en servent moins de trois **dans l'échantillon**, et passent la règle sur le corpus :

| Brique | Échantillon | Corpus SRD, au moins |
|---|---:|---|
| C17 Relever un mort | 1 | Rappel à la vie, Résurrection, Résurrection suprême, Réincarnation |
| G1 Effet sur un objet du monde | 2 | Déblocage, Réparation, Verrou magique, Sac sans fond, Carafe intarissable |
| G3 Voyage lointain | 1 | Téléportation, Changement de plan, Mot de retour, Cercle de téléportation, Voie végétale |
| G2 Illusion à percer | 3 | Illusion mineure, Image silencieuse, Image majeure, Terrain hallucinatoire, Tarot fantasmagorique |

Les briques existantes peu employées dans l'échantillon (restriction par étiquette, jeton, aura, retouche d'une règle) existent déjà et servent des règles hors échantillon (Inspiration bardique, Aura de protection, Aura étendue) : elles restent.

## 5. Les phases d'un tour

Croisé avec l'inventaire de V4-30 (`docs/audit/2026-12-09-inventaire-regles-jouables.md` §3) :

| Phase | Briques qui la demandent | Ce que le moteur sait faire aujourd'hui | Ce qui manque |
|---|---|---|---|
| Action | A1 (coût `action`, `magic`), F1, F2, F4 | une action par tour, en solo comme à la table ; la multiattaque d'une créature s'y joue d'un bloc (V4-104) | — |
| Action bonus | A1 (coût `bonus`), D7, E5 | à la table seulement ; **en solo, un tour n'est qu'un geste** | V4-64 (en cours) : action, action bonus et déplacement dans le même tour |
| Plusieurs attaques | E5 (Attaque supplémentaire), F2 | sur la fiche du personnage ; les créatures par leur multiattaque (V4-104) | V4-64 pour le personnage |
| Réaction à un jet | A7 | fenêtre de réaction du personnage (V3.2-221) | les réactions des PNJ et des monstres (V4-65) |
| Réaction à un événement | A8 | rien | V4-109 (la brique), V4-65 (l'attaque d'opportunité, qui s'en sert) |
| Hors tour | F3 (actions légendaires) | en solo, le moteur joue une action légendaire après le tour de chaque autre créature (une attaque, sinon une capacité à sauvegarde) ; à la table, le budget est rendu à la bascule (V4-115) | l'écran de la table (V4-115, esquisses) ; les actions légendaires qui lancent un sort, en solo |
| Aucune | A2, A9, A10, A13, E1 à E12, D1 à D11 | les déclencheurs passifs, les modificateurs, les effets qui durent | les briques marquées *manque* au §1 |

## 6. Les tickets de moteur, classés

Un ticket par brique manquante ou partielle, ou par petit groupe de briques voisines. **Touchées** : les règles du corpus SRD qui emploient au moins une brique du ticket (estimation, d'après l'échantillon). **Jouables grâce à lui seul** : celles dont c'est la seule pièce qui manque. **Indices** : comptes tirés du texte du SRD.

| Rang | Ticket | Briques | Touchées (corpus) | Jouables grâce à lui seul | Indices dans le SRD |
|---:|---|---|---:|---:|---|
| 1 | ☑ [V4-104](backlog-v4/05-toutes-les-regles-jouables/104-l-attaque-comme-effet-et-la-multiattaque.md) L'attaque comme effet, la multiattaque et les usages des créatures | C2, F2, A6 | ≈ 260 | ≈ 85 | 171 monstres sur 316 ont une multiattaque, 79 un état à la touche, 69 une recharge, 59 un « x par jour » ; 19 sorts d'attaque |
| 2 | [V4-105](backlog-v4/05-toutes-les-regles-jouables/105-les-etats-en-briques.md) Les états en briques : restrictions d'actions, jets subis, lien à la source | D8, D9, D10 | ≈ 110 | ≈ 60 | 13 états sur 15 ; et chaque sort ou monstre qui pose un état (72 sorts, 79 monstres) n'est jouable qu'avec lui |
| 3 | ☑ [V4-106](backlog-v4/05-toutes-les-regles-jouables/106-l-avantage-selon-la-situation.md) L'avantage selon la situation, la sauvegarde contre une source | E6, E7 | ≈ 160 | ≈ 45 | Résistance à la magie (34 monstres), Tactique de meute (16), Sensibilité au soleil (8) ; Ascendance féerique, Brave, Résistance naine |
| 4 | ☑ [V4-107](backlog-v4/05-toutes-les-regles-jouables/107-filtrer-marquer-frapper-de-nouveau.md) Filtrer les cibles, marquer une cible, frapper de nouveau | B3, B5, D7 | ≈ 140 | ≈ 45 | 22 sorts se rejouent à un tour suivant ; filtres de type dans 5 aptitudes déjà relevées par `couverture-srd.md` |
| 5 | [V4-108](backlog-v4/05-toutes-les-regles-jouables/108-les-zones-qui-durent.md) Les zones qui durent et les effets de chaque tour | D5, D6, D11 | ≈ 105 | ≈ 10 | 26 sorts agissent à l'entrée ou au début du tour, 24 changent la vue ou le terrain ; 24 monstres ont une aura qui agit |
| 6 | [V4-109](backlog-v4/05-toutes-les-regles-jouables/109-reagir-a-un-evenement.md) Réagir à un événement, tomber à 0 PV, recharger à l'Initiative | A8, A10, A13 | ≈ 95 | ≈ 60 | 23 monstres parlent de 0 PV ; Contresort, Représailles, Acharnement, Rage persistante |
| 7 | ☑ [V4-110](backlog-v4/05-toutes-les-regles-jouables/110-les-capacites-de-monde.md) Les capacités de monde | E12 | ≈ 85 | ≈ 35 | respiration aquatique, chute ralentie, transe, ouïe, se cacher : espèces, objets, états |
| 8 | [V4-111](backlog-v4/05-toutes-les-regles-jouables/111-les-charges-d-objet.md) Les charges d'objet | A5 | ≈ 60 | ≈ 45 | 47 objets magiques regagnent des charges |
| 9 | ☑ [V4-112](backlog-v4/05-toutes-les-regles-jouables/112-reveler-relever-dissiper.md) Révéler, relever un mort, dissiper | C16, C17, C20 | ≈ 55 | ≈ 45 | 21 sorts de détection, 19 qui mettent fin à un sort |
| 10 | ☑ [V4-113](backlog-v4/05-toutes-les-regles-jouables/113-pousser-attirer-teleporter.md) Pousser, attirer, téléporter | C11, C12 | ≈ 55 | ≈ 35 | 11 sorts poussent ou attirent, 13 téléportent ; botte Poussée |
| 11 | ☑ [V4-114](backlog-v4/05-toutes-les-regles-jouables/114-imposer-une-conduite.md) Imposer une conduite, tirer sur une table | C18, G4 | ≈ 55 | ≈ 20 | 41 sorts de charme ou d'ordre ; Confusion, Sac à malices |
| 12 | [V4-115](backlog-v4/05-toutes-les-regles-jouables/115-legendaires-et-regeneration.md) Créatures légendaires et régénération | F3, F5 | ≈ 65 | 0 seul | 32 monstres ont la Résistance légendaire ; Régénération, Robustesse de mort-vivant |
| 13 | ☑ [V4-116](backlog-v4/05-toutes-les-regles-jouables/116-le-monde-repond-aux-sorts.md) Le monde répond aux sorts : objets, illusions, voyage lointain | G1, G2, G3 | ≈ 70 | ≈ 35 | 21 sorts d'illusion, 19 de voyage entre plans ou lieux |
| 14 | [V4-117](backlog-v4/05-toutes-les-regles-jouables/117-les-convocations-en-formules.md) Les créatures convoquées dont le profil suit le niveau | C15 | ≈ 10 au SRD | ≈ 10 | Convocation de dragon, Appel de destrier ; **17 fiches personnelles** (9 sorts de convocation, 8 esprits) ; **fait** (le profil ; les fiches personnelles restent à saisir) |

**L'ordre suit les comptes, avec deux écarts.** Les états passent deuxièmes alors qu'ils touchent moins de règles que l'avantage selon la situation : toute règle qui pose un état (une sauvegarde ratée contre Immobilisation de personne, la morsure d'un loup) n'est jouée qu'à moitié tant que l'état n'a pas ses effets. Les convocations sont dernières au SRD, mais elles portent dix-sept fiches personnelles : si la table de l'auteur s'en sert, ce ticket peut remonter sans rien casser, il ne dépend que de V4-61.

**Ce que les cinq premiers débloquent** : presque tout le bestiaire (multiattaque et effets à la touche), les quinze états, les traits de créature les plus courants (résistance à la magie, tactique de meute), les sorts qui marquent ou se rejouent (Marque du chasseur, Arme spirituelle), et les sorts de zone qui durent (Esprits gardiens, Toile d'araignée, Mur de feu). Ensemble, ils touchent environ la moitié du corpus.

**Deux briques sont déjà portées par un autre ticket** : la zone géométrique sans plan (B2), que tranche l'ADR de V4-61 ; les plusieurs gestes par tour (E5), que fait V4-64.

**L'ordre avec les tickets de famille.** V4-61 passe avant tout ticket de moteur : il pose les types communs sur lesquels ceux-ci s'écrivent. Ensuite un ticket de moteur et le ticket de famille qui l'emploie le plus peuvent se suivre : V4-104 avant V4-60 (créatures), V4-105 avec V4-56 (états), V4-108 avant V4-55 (sorts) si possible, V4-111 avant V4-59 (objets).

## 7. Les briques étroites (groupe H)

Règles de l'échantillon dont un morceau n'entre dans aucune brique commune. Selon l'ADR 0059, chacun devient quand même une **brique de données**, étroite mais réglable : la règle est jouée par le moteur, et l'auteur peut écrire une règle maison qui reprend la même mécanique avec d'autres valeurs (une autre réserve, une autre durée, un autre état). Le jour où un troisième cas concret apparaît, la brique étroite se fond dans une brique commune, sans changer les fiches qui l'emploient (lecture tolérante par `schema_version`, `specs/editeur-de-fiche.md` §2.2). Ticket : **V4-118**.

| Code | Brique étroite | Règle du SRD | Ce qui se règle | État (V4-118) |
|---|---|---|---|---|
| H1 | Issue de sauvegarde retouchée (réussite → rien, échec → moitié) | Esquive totale (roublard, moine) | la caractéristique, les deux issues | existe : cibles `evasion` (Dextérité) et `evasion.<car>`, `DerivedSheet.evasionAbilities` |
| H2 | Modificateur des dégâts d'un sort nommé (`damage.spell.<clé>`) | Décharge déchirante | le sort visé, la formule | existe : cible `damage.spell.key.<clé>`, ou le sort d'un choix (`{choice:*.<suffixe>}`, une cible par prise) |
| H3 | Échanger l'initiative avec une créature consentante | Vigilant | qui peut être choisi, quand | existe : drapeau `initiative.swap` (V4-191 pour le jeu), sans type d'effet de plus |
| H4 | Répartir une quantité choisie entre plusieurs cibles | Survivance | la réserve, le nombre de cibles, le plafond par cible | existe (V4-171, V4-118) : `heal.pool`, `up_to_half`, `targets.count`, `deal_damage.pool` et `max_per_target` (parts choisies à la table après le jet, consigne de la phrase en solo, sinon dans l'ordre jusqu'au plafond, sinon à parts égales) |
| H5 | Retouche de la branche `on_pass` d'une sauvegarde (`zPatch`) | Sort mineur appuyé | les sorts visés, l'effet sur une réussite | existe : drapeaux `spell_miss.half_damage[.cantrip]` (raté ou réussi : la moitié), plutôt qu'un `on_pass` dans `zPatch` |
| H6 | Petit objet fabriqué, à variantes | Lignage gnome | la liste des variantes, la durée, le nombre | existe : variantes d'activation + `max_active` de l'effet qui dure (le plus ancien tombe) ; l'appareil mécanique du gnome des roches en données |
| H7 | Changer de taille pour une durée (la cible `size` existe depuis V4-58, E18) | Forme de géant | la taille, la durée | existe : un effet qui dure avec `size`, sans brique de plus (`large-form`, playable-2024.json) |
| H8 | Sauvegarde répétée qui aggrave sur un échec | Basilic | l'état de départ, l'état suivant, le nombre de jets | existe (V4-184) : `repeat_save.escalate` |
| H9 | État à niveaux | Épuisement | le malus par niveau, le niveau fatal, la perte au repos | existe : `levels` de l'effet qui dure (fiche d'état), lu par `epuisement.ts` ; au plus 6 niveaux, la mort au niveau fatal appliquée (`mortParEpuisement`) |
| H14 | Rebond sur dés identiques (`leap` du bloc `effects` v2, V4-55) | Orbe chromatique | la portée du rebond, en mètres | existe (V4-55) |

S'y ajoutent, dans le contenu personnel, quatre briques étroites du même genre, nommées ici sans leur règle : **H10** ignorer l'abri d'une cible, **H11** apprendre pour un temps un sort pris à une créature, **H12** une malédiction qui empêche de lâcher un objet, **H13** un jeu de cartes dont chaque carte porte ses propres effets (table tirée G4 et un effet par entrée). État après V4-118 : H10 existe (drapeaux `cover.ignore[.ranged_weapon|.spell_attack]`, l'abri total reste) ; H11 existe depuis le Voleur de sorts (V4-197, lot du roublard, PR 408 : `steal_spell` d'une réaction) ; H12 existe (restriction `keep_item` d'un effet qui dure, levée par C20) ; H13 existe (`roll_table` avec `without_replacement`, les tirages gardés dans les usages). Le découpage nominatif est dans `regles-personnelles/decoupage-briques.md`, hors de Git.

Les briques étroites ne comptent pas dans les 70 briques communes des §1 et §2 : elles servent une ou deux règles chacune. Elles devaient ajouter deux types d'effet (H3, H11). V4-118 n'en ajoute aucun : H3 est un drapeau de la fiche, et le vocabulaire compte déjà 29 types (`zEffect`), sous le plafond de trente. Les autres sont des champs ou des cibles de modificateur.

## 8. Compléter le catalogue

Chaque ticket de famille (V4-55 à V4-60) découpe **toute** sa famille avec ces briques, et met à jour ce document dans la même PR :

1. ajouter ses comptes à la colonne « Règles » du §1 et au tableau du §2 (sur le corpus entier, la colonne « échantillon » devient « famille entière ») ;
2. un morceau qu'aucune brique commune n'exprime reçoit une brique étroite au §7 (code H suivant), jamais un texte décrit ; au troisième cas concret, il devient une brique commune au §1 avec son code suivant dans son groupe, et un ticket de moteur l'accompagne ;
3. un exemple cité ici vient du SRD seulement ; le découpage du contenu personnel va dans `regles-personnelles/decoupage-briques.md`, dans le dossier du projet, hors de Git ;
4. une brique qui passe de *manque* à *existe* change d'état ici dans la PR du ticket de moteur qui la livre.

Les codes de brique sont stables : on les cite dans les tickets et les fiches. Une brique retirée laisse son code vide.

## 9. Le découpage de l'échantillon SRD

Les codes en **gras** manquent, les codes en *italique* sont partiels. « Brique étroite » : un morceau de la règle emploie une brique du groupe H (§7).

### Sorts (31 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Projectile magique | Sort 1 | A1 A3 B1 C3 | — | exprimable |
| 2 | Boule de feu | Sort 3 | A1 A3 B2 C1 C3 | *B2* | à compléter |
| 3 | Soins | Sort 1 | A1 A3 B1 C4 | — | exprimable |
| 4 | Bouclier | Sort 1 | A7 A3 D1 | — | exprimable |
| 5 | Bénédiction | Sort 1 | A1 A3 B1 D1 E1 | — | exprimable |
| 6 | Fléau | Sort 1 | A1 A3 B1 C1 D1 E1 | — | exprimable |
| 7 | Mains brûlantes | Sort 1 | A1 A3 B2 C1 C3 | *B2* | à compléter |
| 8 | Rayon de givre | Sort mineur | A1 B1 C2 C3 C7 | *C2* | à compléter |
| 9 | Immobilisation de personne | Sort 2 | A1 A3 B1 B3 C1 C6 D1 D2 | *B3* | à compléter |
| 10 | Toile d'araignée | Sort 2 | A1 A3 B2 D5 D6 D1 C6 | *B2* **D5** *D6* | brique manquante |
| 11 | Esprits gardiens | Sort 3 | A1 A3 B3 D5 D6 D1 C1 C3 | *B3* **D5** *D6* | brique manquante |
| 12 | Arme spirituelle | Sort 2 | A1 A3 C2 C3 D1 D7 | *C2* *D7* | à compléter |
| 13 | Marque du chasseur | Sort 1 | A1 A3 B1 B5 D1 A7 C3 E7 D7 | **B5** **E7** *D7* | brique manquante |
| 14 | Ténèbres | Sort 2 | A1 A3 B2 D6 D1 | *B2* *D6* | à compléter |
| 15 | Lumière | Sort mineur | A1 B1 D6 D1 | *D6* | à compléter |
| 16 | Foulée brumeuse | Sort 2 | A1 A3 C12 | **C12** | brique manquante |
| 17 | Détection de la magie | Sort 1 | A1 A3 C16 D1 | — | exprimable (V4-112) |
| 18 | Contresort | Sort 3 | A8 A3 C1 | **A8** | brique manquante |
| 19 | Dissipation de la magie | Sort 3 | A1 A3 B1 C20 | — | exprimable (V4-112) |
| 20 | Rappel à la vie | Sort 3 | A1 A3 A4 B1 C17 | — | exprimable (V4-112) |
| 21 | Suggestion | Sort 2 | A1 A3 B1 C1 C18 D1 | — | exprimable (V4-114) |
| 22 | Mur de feu | Sort 4 | A1 A3 B2 D5 D6 D1 C1 C3 | *B2* **D5** *D6* | brique manquante |
| 23 | Métamorphose | Sort 4 | A1 A3 B1 B3 C1 C13 C5 D1 | *B3* | à compléter |
| 24 | Convocation de dragon | Sort 5 | A1 A3 C14 C15 D1 | — | exprimable (V4-117) |
| 25 | Injonction | Sort 1 | A1 A3 B1 C1 C18 | — | exprimable (V4-114) |
| 26 | Restauration suprême | Sort 5 | A1 A3 A4 B1 C6 C20 | — | exprimable (V4-112) |
| 27 | Image silencieuse | Sort 1 | A1 A3 G2 D1 D7 | **G2** *D7* | brique manquante |
| 28 | Porte dimensionnelle | Sort 4 | A1 A3 C12 | **C12** | brique manquante |
| 29 | Charme-personne | Sort 1 | A1 A3 B1 B3 C1 E7 C6 D1 D10 | *B3* **E7** **D10** | brique manquante |
| 30 | Téléportation | Sort 7 | A1 A3 G3 | **G3** | brique manquante |
| 31 | Confusion | Sort 4 | A1 A3 B2 C1 D1 D2 G4 C18 | *B2* | à compléter |

### Aptitudes et dons (31 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Second souffle | Guerrier 1 | A1 A2 C4 | — | exprimable |
| 2 | Rage | Barbare 1 | A1 A2 D1 E1 E2 E4 D8 | **D8** | brique manquante |
| 3 | Témérité | Barbare 2 | A1 D1 E1 D9 | *D9* | à compléter |
| 4 | Attaque sournoise | Roublard 1 | A7 A11 E4 C3 E7 | **E7** | brique manquante |
| 5 | Action rusée | Roublard 2 | E5 | *E5* | à compléter |
| 6 | Esquive instinctive | Roublard 5 | A7 | — | exprimable |
| 7 | Imposition des mains | Paladin 1 | A1 A2 C4 C6 | — | exprimable |
| 8 | Inspiration bardique | Barde 1 | A1 A2 B1 D3 A7 | — | exprimable |
| 9 | Renvoi des morts-vivants | Prêtre 2 | A1 A2 B2 B3 C1 C6 D1 C18 | *B2* *B3* | à compléter |
| 10 | Forme sauvage | Druide 2 | A1 A2 C13 C5 E10 D1 | — | exprimable |
| 11 | Déplacement sans armure | Moine 2 | E1 E4 | — | exprimable |
| 12 | Déluge de coups | Moine 2 | A1 A2 E5 | *E5* | à compléter |
| 13 | Déviation d'assaut | Moine 3 | A7 A2 C2 | *C2* | à compléter |
| 14 | Frappe étourdissante | Moine 5 | A7 A11 A2 C1 C6 D1 D9 | *D9* | à compléter |
| 15 | Esquive totale | Roublard 7 | A7 | — | exprimable · brique étroite |
| 16 | Décharge déchirante | Occultiste, invocation | E1 E10 | — | exprimable · brique étroite |
| 17 | Attaque supplémentaire | Guerrier 5 | E5 | *E5* | à compléter |
| 18 | Sursaut d'action | Guerrier 2 | A1 A2 C8 | — | exprimable |
| 19 | Indomptable | Guerrier 9 | A7 A2 | — | exprimable |
| 20 | Restauration magique | Magicien 1 | A9 A2 | — | exprimable |
| 21 | Métamagie : sort accéléré | Ensorceleur 2 | E10 A2 | — | exprimable |
| 22 | Défense sans armure | Barbare 1 | E4 | — | exprimable |
| 23 | Vigilant | Don | E1 | — | exprimable · brique étroite |
| 24 | Faveur du destin | Don épique | A7 A2 A13 | **A13** | brique manquante |
| 25 | Rage persistante | Barbare 15 | A13 A2 E9 | **A13** | brique manquante |
| 26 | Inspiration supérieure | Barde 18 | A13 A2 | **A13** | brique manquante |
| 27 | Combat à deux armes | Style de combat | E1 | — | exprimable |
| 28 | Initié à la magie | Don | E10 E11 A2 C9 | — | exprimable |
| 29 | Faveur de déplacement dimensionnel | Don épique | A12 C12 | **C12** | brique manquante |
| 30 | Faveur de l'esprit nocturne | Don épique | A1 E12 E7 E2 | **E12** **E7** | brique manquante |
| 31 | Lutteur | Don | E7 C11 C6 | **E7** *C11* | brique manquante |

Briques étroites (§7) :

- **Esquive totale** (H1) : la moitié des dégâts devient zéro sur une sauvegarde de Dextérité réussie, et la moitié sur un échec : deux règles au SRD (roublard, moine).
- **Décharge déchirante** (H2) : un bonus aux dégâts d'un seul sort nommé : la cible de modificateur `damage.spell.<clé>` n'existe que par type de dégâts.
- **Vigilant** (H3) : échanger son initiative avec un allié consentant.

### Sous-classes (24 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Frénésie | Berserker 3 | A7 A11 C3 | — | exprimable |
| 2 | Représailles | Berserker 14 | A8 C2 | **A8** *C2* | brique manquante |
| 3 | Découvertes magiques | Savoir 6 | E10 E11 | — | exprimable |
| 4 | Disciple de la vie | Vie 3 | A12 C4 B1 | — | exprimable |
| 5 | Survivance | Vie 3 | A1 A2 B2 C4 | *B2* | à compléter · brique étroite |
| 6 | Sorts de cercle | Terre 3 | E10 E11 | — | exprimable |
| 7 | Ressourcement | Terre 6 | A2 C10 | — | exprimable |
| 8 | Critique amélioré | Champion 3 | E1 | — | exprimable |
| 9 | Athlète accompli | Champion 3 | E1 A9 | — | exprimable |
| 10 | Technique de la paume | Paume 3 | A7 C1 C6 C11 D8 | *C11* **D8** | brique manquante |
| 11 | Plénitude du corps | Paume 6 | A1 A2 C4 | — | exprimable |
| 12 | Arme sacrée | Dévotion 3 | A1 A2 D1 E1 E3 | — | exprimable |
| 13 | Aura de dévotion | Dévotion 7 | D4 E6 | **E6** | brique manquante |
| 14 | Proie du chasseur (Tueur de colosses) | Chasseur 3 | A7 A11 B3 C3 | *B3* | à compléter |
| 15 | Tactiques défensives | Chasseur 7 | E10 E7 D9 A8 | **E7** *D9* **A8** | brique manquante |
| 16 | Mains lestes | Voleur 3 | E5 | *E5* | à compléter |
| 17 | Monte-en-l'air | Voleur 3 | E3 E1 | — | exprimable |
| 18 | Résistance draconique | Ensorceleur draconique 3 | E1 E4 | — | exprimable |
| 19 | Ailes draconiques | Ensorceleur draconique 14 | A1 A2 D1 E3 | — | exprimable |
| 20 | Bénédiction du ténébreux | Fiélon 3 | A10 C5 | **A10** | brique manquante |
| 21 | Chance du ténébreux | Fiélon 6 | A7 A2 | — | exprimable |
| 22 | Façonneur de sorts | Évocateur 6 | A12 B3 | *B3* | à compléter |
| 23 | Sort mineur appuyé | Évocateur 3 | E9 | — | exprimable · brique étroite |
| 24 | Défense de chasseur supérieure | Chasseur 15 | A7 D1 E2 | — | exprimable |

Briques étroites (§7) :

- **Survivance** (H4) : répartir une réserve de soins entre plusieurs cibles (la quantité choisie ne vaut aujourd'hui que pour une cible).
- **Sort mineur appuyé** (H5) : un sort mineur réussi fait quand même la moitié des dégâts : la retouche porte sur la branche `on_pass`, champ absent de `zPatch`.

### Espèces et historiques (26 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Vision dans le noir | Nain, elfe, gnome… | E3 | — | exprimable |
| 2 | Ténacité naine | Nain | E1 | — | exprimable |
| 3 | Résistance naine | Nain | E2 E6 | **E6** | brique manquante |
| 4 | Connaissance de la pierre | Nain | A1 A2 D1 E3 | — | exprimable |
| 5 | Ascendance féerique | Elfe | E6 | **E6** | brique manquante |
| 6 | Transe | Elfe | E12 | **E12** | brique manquante |
| 7 | Lignage elfique | Elfe | E10 E11 A2 C9 | — | exprimable |
| 8 | Chance | Halfelin | A7 | — | exprimable |
| 9 | Brave | Halfelin | E6 | **E6** | brique manquante |
| 10 | Agilité halfeline | Halfelin | E12 | **E12** | brique manquante |
| 11 | Discrétion naturelle | Halfelin | E12 | **E12** | brique manquante |
| 12 | Ingénieux | Humain | A9 | — | exprimable |
| 13 | Compétent | Humain | E8 | — | exprimable |
| 14 | Souffle | Drakéide | A1 A2 B2 C1 C3 | *B2* | à compléter |
| 15 | Résistance aux dégâts | Drakéide | E2 | — | exprimable |
| 16 | Vol draconique | Drakéide | A1 A2 D1 E3 | — | exprimable |
| 17 | Ruse gnome | Gnome | E1 | — | exprimable |
| 18 | Lignage gnome | Gnome | E11 C9 | — | exprimable · brique étroite |
| 19 | Acharnement | Orc | A10 A2 | **A10** | brique manquante |
| 20 | Poussée d'adrénaline | Orc | A1 A2 C8 C5 | — | exprimable |
| 21 | Héritage fiélon | Tieffelin | E2 E11 C9 A2 | — | exprimable |
| 22 | Forme de géant | Goliath | A1 A2 D1 E1 E3 | — | exprimable · brique étroite |
| 23 | Ascendance gigante : Endurance de la pierre | Goliath | A7 A2 | — | exprimable |
| 24 | Acolyte | Historique | E8 E10 E11 | — | exprimable |
| 25 | Soldat | Historique | E8 E10 A7 A11 | — | exprimable |
| 26 | Sage | Historique | E8 E10 E11 | — | exprimable |

Briques étroites (§7) :

- **Lignage gnome** (H6) : le petit mécanisme du gnome des roches (jouet, briquet, boîte à musique).
- **Forme de géant** (H7) : la taille est une cible depuis V4-58 (E18) ; reste à la changer pour une durée (place occupée).

### Objets magiques (26 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Arme +1, +2, +3 | Objet | E1 | — | exprimable |
| 2 | Armure +1, +2, +3 | Objet | E1 | — | exprimable |
| 3 | Potion de soins | Potion | A4 C4 | — | exprimable |
| 4 | Potion de résistance | Potion | A4 D1 E2 | — | exprimable |
| 5 | Potion de force de géant | Potion | A4 D1 E1 | — | exprimable |
| 6 | Anneau de protection | Anneau | E1 | — | exprimable |
| 7 | Bottes de rapidité | Objet merveilleux | A1 A2 D1 E1 D9 A8 | *D9* **A8** | brique manquante |
| 8 | Baguette de projectiles magiques | Baguette | A5 C9 | — | exprimable (V4-111) |
| 9 | Bâton de feu | Bâton | A5 C9 E2 | — | exprimable (V4-111) |
| 10 | Sac sans fond | Objet merveilleux | G1 | **G1** | brique manquante |
| 11 | Bottes elfiques | Objet merveilleux | E1 | — | exprimable |
| 12 | Gantelets de puissance d'ogre | Objet merveilleux | E1 | — | exprimable |
| 13 | Amulette d'antidétection | Objet merveilleux | B4 | — | exprimable |
| 14 | Anneau de feuille morte | Anneau | E12 | **E12** | brique manquante |
| 15 | Cape de la raie manta | Objet merveilleux | E12 E3 | **E12** | brique manquante |
| 16 | Arme ardente | Arme | A1 D1 E3 A9 C3 | — | exprimable |
| 17 | Épée vorpale | Arme | A7 B3 C3 | *B3* | à compléter |
| 18 | Javeline de foudre | Arme | A1 A2 B2 C1 C3 | *B2* | à compléter |
| 19 | Anneau d'invisibilité | Anneau | A1 C6 D1 | — | exprimable |
| 20 | Bâton de guérison | Bâton | A5 C9 | — | exprimable (V4-111) |
| 21 | Pierre porte-bonheur | Objet merveilleux | E1 | — | exprimable |
| 22 | Carafe intarissable | Objet merveilleux | G1 E12 | — | exprimable (V4-196 : Éclaboussure, Fontaine, Geyser) |
| 23 | Tarot fantasmagorique | Objet merveilleux | A1 G2 | — | exprimable (V4-196 : table d100, illusion jusqu'à dissipation) |
| 24 | Armure en adamantium | Armure | D9 | *D9* | à compléter |
| 25 | Baguette de boules de feu | Baguette | A5 C9 | — | exprimable (V4-111) |
| 26 | Sac à malices | Objet merveilleux | G4 C14 A5 | — | exprimable (V4-114) |

### Créatures (25 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Gobelin guerrier | Monstre FP 1/4 | F1 E5 | *E5* | à compléter |
| 2 | Loup | Monstre FP 1/4 | F1 C2 B3 C6 E7 | *C2* *B3* **E7** | brique manquante |
| 3 | Ogre | Monstre FP 2 | F1 | — | exprimable |
| 4 | Squelette | Monstre FP 1/4 | F1 E2 | — | exprimable |
| 5 | Zombi | Monstre FP 1/4 | F1 A10 F5 | **A10** **F5** | brique manquante |
| 6 | Troll | Monstre FP 5 | F2 F1 D11 F5 | **F2** **D11** **F5** | brique manquante |
| 7 | Araignée géante | Monstre FP 1 | F1 C2 C6 A6 E3 | *C2* *A6* | à compléter |
| 8 | Goule | Monstre FP 1 | F2 F1 C2 C6 D2 | **F2** *C2* | brique manquante |
| 9 | Dragon rouge adulte | Monstre FP 17 | F2 F1 A6 B2 C1 C3 F3 E2 F4 | **F2** *A6* *B2* **F3** | brique manquante |
| 10 | Liche | Monstre FP 21 | F3 F4 E2 C2 C6 B2 C1 C3 | **F3** *C2* *B2* | brique manquante |
| 11 | Vampire | Monstre FP 13 | F2 F1 F3 D11 F5 E3 E7 C1 C6 D10 C7 D1 C13 | **F2** **F3** **D11** **F5** **E7** **D10** | brique manquante |
| 12 | Mimique | Monstre FP 2 | F1 C2 C6 G2 | — | exprimable (G2 : V4-196, forme d'objet posée par le MJ dans « Magie du lieu » ; la toucher l'englue, Agrippé par elle, et en solo ouvre le combat ; en solo, le moteur en cache aussi seul dans les endroits sombres) |
| 13 | Cube gélatineux | Monstre FP 2 | D5 C1 C6 D11 E12 | **D5** **D11** **E12** | brique manquante |
| 14 | Basilic | Monstre FP 3 | C1 C6 D2 | — | exprimable · brique étroite |
| 15 | Ombre | Monstre FP 1/2 | F1 C2 C7 D1 E12 E7 E2 | *C2* **E12** **E7** | brique manquante |
| 16 | Ours brun | Monstre FP 1 | F2 F1 | **F2** | brique manquante |
| 17 | Mage | PNJ FP 6 | F2 F4 A7 | **F2** | brique manquante |
| 18 | Garde | PNJ FP 1/8 | F1 | — | exprimable |
| 19 | Élémentaire du feu | Monstre FP 5 | F2 F1 E3 A9 D11 E2 | **F2** **D11** | brique manquante |
| 20 | Méduse | Monstre FP 6 | F2 F1 C1 C6 D2 | **F2** | brique manquante |
| 21 | Doppelganger | Monstre FP 3 | C13 C16 A7 B3 C3 F2 | *B3* **F2** | brique manquante |
| 22 | Kobold | Monstre FP 1/8 | F1 E7 | **E7** | brique manquante |
| 23 | Ankheg | Monstre FP 2 | F1 C2 C6 A6 B2 C1 C3 | *C2* *A6* *B2* | à compléter |
| 24 | Spectre | Monstre FP 1 | F1 C2 C7 D1 E7 E2 | *C2* **E7** | brique manquante |
| 25 | Molosse infernal | Monstre FP 3 | F1 A6 B2 C1 C3 E7 E2 | *A6* *B2* **E7** | brique manquante |

Briques étroites (§7) :

- **Basilic** (H8) : la pétrification en deux temps (Entravé, puis Pétrifié si le second jet rate) : la sauvegarde répétée ne fait que retirer l'effet.

### États (15 règles)

| # | Règle | Source | Briques | Manque ou à compléter | Verdict |
|---:|---|---|---|---|---|
| 1 | Aveuglé | État | E1 D9 | *D9* | à compléter |
| 2 | Charmé | État | D10 D9 | **D10** *D9* | brique manquante |
| 3 | Assourdi | État | E12 | **E12** | brique manquante |
| 4 | Épuisement | État | E1 D1 | — | exprimable · brique étroite |
| 5 | Effrayé | État | E1 D10 | **D10** | brique manquante |
| 6 | Agrippé | État | E1 D10 C11 | **D10** *C11* | brique manquante |
| 7 | Neutralisé | État | D8 | **D8** | brique manquante |
| 8 | Invisible | État | E1 D9 | *D9* | à compléter |
| 9 | Paralysé | État | D8 E1 D9 | **D8** *D9* | brique manquante |
| 10 | Pétrifié | État | D8 E2 D9 E12 | **D8** *D9* **E12** | brique manquante |
| 11 | Empoisonné | État | E1 | — | exprimable |
| 12 | À terre | État | E1 D9 D8 | *D9* **D8** | brique manquante |
| 13 | Entravé | État | E1 D9 | *D9* | à compléter |
| 14 | Étourdi | État | D8 D9 | **D8** *D9* | brique manquante |
| 15 | Inconscient | État | D8 D9 C6 | **D8** *D9* | brique manquante |

Briques étroites (§7) :

- **Épuisement** (H9) : un état à niveaux (−2 par niveau aux jets de d20, mort au sixième).

