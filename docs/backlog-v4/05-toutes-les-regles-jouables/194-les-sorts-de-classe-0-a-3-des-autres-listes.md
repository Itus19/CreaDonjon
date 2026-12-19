# ☑ V4-194 — Les sorts de classe des niveaux 0 à 3 des autres listes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de V4-192, qui a rendu jouables les listes du paladin et du rôdeur. Le relevé SRD du 17 décembre (`docs/couverture-srd.md`) compte encore 91 sorts des niveaux 0 à 3 non jouables ou partiels, surtout dans les listes du barde (45/116), du clerc (47/107), du druide (59/111), de l'ensorceleur (61/130), de l'occultiste (25/67) et du magicien (79/214).

**À faire.**
- Écrire en briques (charge v2 de `data/srd/spell-effects-2024.json`, ou `playable-2024.json` pour une zone) les sorts des niveaux 0 à 3 qui restent, liste par liste, par ordre de manque.
- Les restes partiels du paladin et du rôdeur : Invocation d'animaux (Avantage du lanceur près de la meute), Lumière du jour (posée sur un objet, Ténèbres dissipées), Cercle magique (durée selon l'emplacement), Passage sans trace (pistage), Croissance d'épines (reconnaître le sol piégé).
- Ce qui manque au moteur se code dans le noyau d'abord, tests en premier, en réutilisant les briques ; une interface nouvelle passe d'abord par des esquisses.
- Après fusion : import des sorts (`--only=Spells`), relevé régénéré, Project status republié.

**Critères d'acceptation**
- [x] Chaque liste traitée est jouable aux niveaux 0 à 3 (relevé de couverture), sauf ce que les Limites nomment avec son ticket.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-192, V4-193.

## Ce qui a été fait

**67 sorts écrits en briques** (Illusion mineure, Image silencieuse, Image majeure, Verrou magique et Déblocage sont joués par V4-116, fusionné entre-temps), sans migration ni code de moteur nouveau : 66 dans `data/srd/spell-effects-2024.json`, et dans `playable-2024.json` les zones (Graisse, Enchevêtrement, Tempête de neige), Maléfice et Animation des morts.

- **Jouables, effet décrit** (aucune conséquence de règle à arbitrer) : Lumières dansantes, Druidisme, Main du mage, Message, Prestidigitation, Compréhension des langues, Création ou destruction d'eau, Déguisement, Disque flottant, Texte illusoire, Serviteur invisible, Aura magique de l'arcaniste, Augure, Doux repos, Bouche magique, Corde enchantée, Clairvoyance, Fusion dans la pierre, Monture fantôme, Communication à distance, Communication avec les morts, Petite hutte, Don des langues.
- **Jouables, mécanique** : Assistance (une variante par compétence), Couleurs dansantes, Lueurs féeriques, Graisse, Enchevêtrement (évasion), Maléfice (marque transférable, comme la Marque du chasseur), Armure du mage, Rayon empoisonné, Cécité/Surdité, Amélioration de caractéristique, Invisibilité, Pattes d'araignée, Poussière d’étoile (montée par niveau du personnage), Vol, et le reste partiel Cercle magique (une heure de plus par niveau d'emplacement, `amount_by_slot`).
- **Écrits, partiels** (la part jouable est posée, le reste nommé dans `coverage.gaps` et repris par V4-195) : Lumière, Flamme éternelle, Résistance, Éruption ensorcelée, Thaumaturgie, Imprécation, Murmures dissonants, Repli expéditif, Fou rire, Couteau de glace, Sanctuaire, Flou, Apaisement des émotions, Détection des pensées, Agrandissement/Rapetissement, Discours captivant, Lévitation, Épine mentale, Force fantasmagorique, Rayon affaiblissant, Lien de protection, Lueur d'espoir, Malédiction, Terreur, Hâte, Motif hypnotique, Tempête de neige, Lenteur, Animation des morts.
- **Import** : `scripts/ingest-srd.ts` pose aussi la montée en puissance saisie à côté d'une charge v2, et accepte l'axe `character_level` (`scaling_axis`) pour un sort mineur.
- Test du noyau : `srdSpellEffectsData.test.ts` fixe le genre de chaque sort ajouté.

## Compléter d'abord (17 décembre)

Sur la carte de fusion, l'auteur a demandé de compléter avant de fusionner. Fait dans la même PR :
- **Dé retiré du jet** : une formule « 0 - 1d4 » donne un dé de bonus `soustrait`, lancé par le serveur et retiré du jet (attaque, sauvegarde, test, dégâts ; PJ, PNJ, compagnon ; `lancerUnDeDeBonus`). Imprécation, Rapetissement (−1d4 aux dégâts d'arme) et Rayon affaiblissant (−1d8 aux dégâts) sont jouables.
- **Voir l'invisible** : capacité de monde `sight.invisible`, lue par `canSee`. Détection de l'invisibilité est jouable.
- **Vitesse doublée** (`speed_doubled`, Hâte) et **une seule attaque par action Attaque** (`attacks_per_action.one`, Lenteur, pour un PJ).
- Modification d'apparence est écrite (adaptation aquatique, changement d'aspect ; les armes naturelles restent à la main). Son nom et son texte français, faux en base (ceux de Métamorphose), se corrigent après fusion par les scripts de description avec `--only=alter-self --nom=…`.
- Thaumaturgie : la Voix retentissante donne l'Avantage en Intimidation.

## Compléter d'abord, 2e passe (18 décembre)

- **Dégâts réduits d'un dé** (`damage_reduction.<type>`, Résistance) : le serveur lance le dé avant le coup (solo : une fois par tour du PNJ ; table : à chaque coup) ; la réduction vient après la Résistance et la Vulnérabilité.
- **Souffle du dragon** : le lanceur reçoit l'exhalaison (Cône de 4,50 m, JS de Dextérité, 3d6 + 1d6 par niveau au-delà du 2e) ; donnée à une autre créature, elle se joue à la main.
- Master (V4-116) a rendu entre-temps Illusion mineure, Image silencieuse, Image majeure, Verrou magique et Déblocage jouables : sa version est gardée.

## Compléter d'abord, 3e passe (18 décembre)

- **Crosse des druides** : le gourdin ou le bâton tenu se bat avec la caractéristique d'incantation (propriété `ability:<car>`, prise si elle vaut mieux que la Force) et son dé devient d8, d10 au niveau 5, d12 au niveau 11, 2d6 au niveau 17 (cibles `spell_weapon.die` et `spell_weapon.count`). Le choix des dégâts de force et la fin du sort quand l'arme est lâchée se font à la main.
- Coup au but reste au V4-195 : le sort est lui-même l'attaque, il faut le jouer comme une attaque d'arme lancée par le sort, pas comme un bonus posé d'avance.

## Compléter d'abord, 4e passe (18 décembre)

- **Stabilisation** : nouvel effet `stabilize` (une créature à 0 PV, pas morte, devient Stable : trois réussites aux jets contre la mort), au bout d'un seuil de PV à 0 (`hp_threshold`). Joué en solo, à la table (sort d'effet) et par le MJ pour un monstre ; une ligne à fiche non PJ (un compagnon) porte alors ses jets contre la mort. Une cible debout : « sans effet ». Un PNJ ne le prend jamais pour une attaque (il ne vaut rien contre un ennemi).
- **Image miroir** : brique d'effet qui dure `duplicates` (trois répliques, gardées sur la ligne de l'effet). En solo, chaque attaque d'un PNJ qui touche le personnage lance un d6 par réplique ; un 3 ou plus, une réplique prend le coup et se dissipe, la dernière met fin au sort. Aussi après une réaction (Bouclier passé). Un assaillant Aveuglé, à vision aveugle ou véritable n'est pas trompé (`imageMiroir.ts`).

## Compléter d'abord, 5e passe (18 décembre)

- **Clignotement** : brique d'effet qui dure `blink`. En solo, à la fin du tour du personnage, juste avant ceux des PNJ, le serveur lance 1d6 ; sur 4 à 6, il est sur le Plan Éthéré jusqu'au début de son tour suivant et aucun PNJ ne le vise ce round (`clignotement.ts`).
- **Coup au but** : nouveau genre de sort `weapon_attack` (une attaque de source `weapon`). En solo, le sort se joue par le chemin de l'attaque d'arme avec l'arme équipée (celle que la phrase nomme d'abord), par la caractéristique d'incantation (`caracImposee`) ; dégâts radiants si la phrase le dit, 1d6 radiant en plus au niveau 5, 2d6 au 11, 3d6 au 17 (doublés sur un critique) ; il se paie comme un sort (l'action Magie). Sans arme équipée, refusé (`weapon_not_held`).
- Glyphe de garde reste au V4-195 : c'est un piège posé sur un lieu, que le moteur des pièges ne sait pas encore construire d'après un sort.

## Compléter d'abord, 6e passe (18 décembre)

- **Sanctuaire** : brique d'effet qui dure `ward` (JS et DD figé à la pose). En solo, le PNJ qui vise le personnage protégé fait d'abord ce JS de Sagesse, une fois par tour ; raté, il choisit une autre cible, ou prend l'action Esquiver faute d'autre.
- **Lenteur** sur un PNJ : en solo, sa multiattaque se réduit à un coup (`attacks_per_action.one` lu par `effetsDuPnj`).
- Glyphe de garde, examiné de nouveau : en solo, un piège posé par le personnage ne jouerait que si un PNJ le franchit, et aucun PNJ ne marche encore sur un piège ; il reste au V4-195.

## Compléter d'abord, 7e passe (18 décembre)

- **Lueur d'espoir** : drapeau de fiche `heal.received_max` (`healing.receivedMax`) ; en solo, le personnage qui se soigne lui-même sous le sort reçoit le maximum de ses dés (`cibleSoigneeAuMax` de `castSpell`).
- **Éruption ensorcelée** : dés qui explosent dans le langage de formules (`explode: { on, max }` sur un nœud de dés, données seulement) ; chaque 8 ajoute un d8, jamais plus que `{spell_ability_mod}`, et la montée au niveau du personnage garde l'explosion. Le sort devient entièrement jouable.
- **Couteau de glace** : sauvegarde `splash_m` ; en solo, touché ou raté, la cible et ses voisines à 1,50 m lues sur le plan (le lanceur compris) font le JS de Dextérité, un seul jet de froid (`eclatsDuSortSolo`).
- **Résistance** : une fois par tour à la table, notée sur le compte de tour de la ligne (`turn_usage.once`, `reductionsDuTour`), pour les attaques et sorts lancés par le MJ, les monstres, les zones et les sauvegardes saisies par le MJ.

## Compléter d'abord, 8e passe (18 décembre)

- **Image miroir** : en solo, un sort d'attaque de PNJ qui touche le personnage (action ou action légendaire) lance aussi les d6 des répliques ; une réplique détruite prend le sort.
- **Clignotement** : en solo, le personnage passé sur le Plan Éthéré sort aussi des zones des sorts et capacités des PNJ, et des cibles de leurs actions légendaires (`horsDeLEthere`).
- **Fou rire** : `repeat_save.also_on_damage` (le JS refait aussi à chaque dégât, avec l'Avantage, en plus de la fin du tour) ; restriction `no_stand_up`, lue en solo par le geste « se relever ».

## Compléter d'abord, 9e passe (19 décembre)

- **Lenteur** : modificateur `spell_failure.somatic` (25 %) ; en solo, un sort à composante somatique du personnage échoue sur le dé du serveur (l'action perdue, pas l'emplacement), et celui d'un PNJ ralenti aussi (son usage part).
- **Hâte** : brique `after_end` (ce que subit le porteur à la fin de l'effet, quelle qu'en soit la raison, jusqu'à la fin de son prochain tour) ; la léthargie pose Neutralisé et Vitesse 0, par `expireFeatureEffects`, en solo comme à la table.

## Compléter d'abord, 10e passe (19 décembre)

- **Lien de protection** : brique `damage_link` (`{ to: "source" }`) ; chaque dégât subi par la cible liée frappe aussi le lanceur, du même montant (après les défenses de la cible), par le cœur commun `applyEffects` : en solo et pour les dégâts écrits par le MJ à la table. Un dégât qu'une personne qui joue écrit elle-même à la table se reporte encore à la main.
- **Repli expéditif** : au lancer, la Pointe (`grant_budget` de mouvement, nombre `speed` du lanceur) ; en solo elle s'ajoute au compte du tour, à la table par l'activation.
- **Couteau de glace lancé par un PNJ** : en solo, la cible et ses voisines à 1,50 m lues sur le plan (le lanceur compris) sauvegardent, un seul jet de froid, à leur tour et en action légendaire.

## Compléter d'abord, 11e passe (19 décembre)

- **Couteau de glace lancé par un monstre à la table** : les cibles que le MJ ajoute après la première sont ses voisines ; elles sauvegardent, un seul jet de froid, et un PJ joué par une personne reçoit sa demande de sauvegarde (dégâts figés). En solo, l'action légendaire lit aussi le bon bonus de sauvegarde.
- **Fin à 0 PV** : un effet qui finit quand son porteur ou sa source tombe à 0 PV (`ends_on` `drops_to_zero`) tombe désormais, partout où des dégâts s'appliquent ; Lien de protection finit quand l'un ou l'autre tombe à 0 PV.
- **Malédiction** : la durée suit l'emplacement (10 minutes au niveau 4, 8 heures au 5, 24 heures au 7) et, à partir du niveau 5, le sort ne demande plus de Concentration (brique `no_concentration_from_slot`).

## Compléter d'abord, 12e passe (19 décembre)

- **Hâte** : modificateur `extra_action.limited` (`actionEnPlusLimitee` de la fiche) ; en solo, l'action épuisée, une attaque (une seule), Foncer, Se désengager ou Se cacher se paient par l'action en plus, une fois par tour, datée dans `turn_usage.once` (`action:limitee`, pas une clé du budget : le SQL des écritures signées n'a pas à changer). Le tour reste ouvert tant qu'elle n'est pas prise.
- **Malédiction** : variante « Désavantage contre le lanceur », brique `source_link.source_attack_disadvantage` (lue par `situationDAttaque`, partout où un lien à la source l'est).

## Compléter d'abord, 13e passe (19 décembre)

- **Hâte sur un PNJ** : en solo, un PNJ hâté (`actionEnPlusLimitee` de `effetsDuPnj`) porte une attaque de plus après sa multiattaque, sur la même cible si elle tient.
- **Apaisement des émotions sur un PNJ** : en solo, l'immunité qu'un effet lui donne réprime aussi un Charmé ou un Effrayé déjà posé (`immunites` du profil des états).
- **Terreur hors de vue** : non fait. Le moteur ne sait pas encore si une créature voit son lanceur (le lien « en vue » vaut toujours vrai) ; la sauvegarde refaite hors de vue attend ce modèle de la vue.

## Compléter d'abord, 14e passe (19 décembre)

- **Murmures dissonants** en solo : la cible qui rate sa sauvegarde et tient encore debout s'éloigne aussitôt du lanceur, de sa Vitesse, en dépensant sa Réaction (`depenserReactionPour`, `pousserUnPresent` avec sa raison) ; sans Réaction, pas de fuite, et le journal le dit.
- **Sanctuaire à la table** : l'attaque d'un monstre que lance le MJ (`resolveTargetedRoll`) et son sort nuisible qui vise une cible (`monstresALaTable`, hors zone d'effet) font d'abord le JS de la garde ; raté, l'attaque ne part pas (le MJ choisit une autre cible) ou la cible sort du sort, perdu faute d'autre cible.

## Limites

Reprises par **V4-195** :
- Sort non écrit faute de brique : Glyphe de garde. Identification est traitée par V4-95.
- Les manques du moteur nommés dans `coverage.gaps` des sorts partiels : une fois par tour de Résistance à la table, lumière portée par une créature (Lumière, Flamme éternelle), dés qui explosent, maximum de soins, jet de sauvegarde de l'assaillant (Sanctuaire, reste : un compagnon en solo, un PJ à la table), réaction forcée (Murmures dissonants, reste : à la table), et les autres détails cités sur chaque fiche.
- Les restes partiels du paladin et du rôdeur (Invocation d'animaux, Lumière du jour, Passage sans trace, Croissance d'épines) et les partiels plus anciens (Ténèbres, Toile d'araignée, Forme gazeuse, Esprits gardiens).
- En solo, un sort à variantes de sauvegarde (Cécité/Surdité) ou de compétence (Assistance) prend sa première variante ; Motif hypnotique vise des créatures choisies, pas un cube.
