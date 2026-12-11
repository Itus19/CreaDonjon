# ☐ V4-146 — Le paladin complet, niveaux 1 à 20, Serment de dévotion compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Septième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134) et l'occultiste (V4-136). Le relevé du 10 décembre donne 8 aptitudes jouables sur 22 (`docs/couverture-srd.md`, « Paladin »). Une fois le ticket fait, un paladin de la Dévotion se joue du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi le paladin maintenant.** Ordre de l'auteur (10 décembre) : roublard, paladin, barde, guerrier, druide ; le roublard et le guerrier sont faits. Les auras d'immunité attendaient V4-131, fait juste avant dans la même PR.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Incantation (1), Style de combat (2, avec l'option Guerrier béni : deux sorts mineurs de clerc), Châtiment du paladin (2 : Châtiment divin toujours préparé, lancé une fois par repos long sans emplacement), Fidèle destrier (5 : Appel de destrier, idem), Aura de courage (10, V4-131), Frappes radiantes (11 : +1d8 radiants à chaque attaque au corps à corps qui touche), Toucher réparateur (14 : l'Imposition des mains retire six états, 5 points chacun) ; pour la Dévotion : Aura de dévotion (7, V4-131), Châtiment de protection (15 : Abri partiel dans l'aura jusqu'au début du tour suivant, quand on lance Châtiment divin), Nimbe sacré (20 : Protection sacrée, dégâts radiants au début du tour des ennemis dans l'aura, lumière du soleil ; une fois par repos long ou un emplacement de niveau 5).
- **Les règles partielles** : Conduit divin (Perception divine), Arme sacrée, Aura de protection, Abjuration d'ennemis — fermer ce qui peut l'être, nommer le reste.
- **Le sort Châtiment divin** joué à la touche, en solo comme à la table (+1d8 contre un Fiélon ou un Mort-vivant).
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le paladin à 22 / 22, ou nomme chaque morceau sorti en ticket.
- [ ] Un paladin de la Dévotion de niveau 20 joue un combat solo complet : Châtiment divin (gratuit puis par emplacement), Frappes radiantes, Arme sacrée, Abjuration d'ennemis, Imposition des mains avec Toucher réparateur, Nimbe sacré ; ses alliés dans l'aura ne sont ni Charmés ni Effrayés.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-131 (même PR), V4-133.

## Ce qui a été fait

- **V4-131 d'abord (immunité à un état)** : la cible `immune_condition.<état>` existait sur la fiche (Rage aveugle) ; elle se lit maintenant aussi dans une aura (`immunitesDEtatRecues`, `auras.ts`). Avant de poser un état, `applyResolvedEffects` réunit pour chaque créature visée sa fiche de PJ (règles et effets qui durent), et les auras des PJ posés à 18 m ou moins (`immunitesDEtatDesCibles`, `combatAuras.ts`) : un PNJ allié reçoit les auras, sans fiche. Aura de dévotion (Charmé) et Aura de courage (Effrayé) : le paladin toujours, ses alliés à 3 m (9 m avec Aura étendue, qui retouche les trois auras), éteintes quand il est Neutralisé. Solo et table passent par le même point.
- **Châtiment divin** (ADR 0163) : une réaction de la fenêtre des dégâts, comme l'Attaque sournoise, donc sans écran neuf en solo ni à la table. Le sort porte l'activation par emplacement (2d8 + 1d8 par niveau au-delà du 1er, au plus petit emplacement libre) ; **Châtiment du paladin** porte le lancer sans emplacement (une fois par repos long) et le sort toujours préparé. +1d8 contre un Fiélon ou un Mort-vivant (`extra_vs`, le type lu seulement quand une réaction en dépend) ; les dés doublés au critique (`PendingRoll.critical`) ; l'action Bonus vérifiée et dépensée ; une arme à distance ne l'ouvre pas (propriété de jet `melee`).
- **Frappes radiantes** : 1d8 radiant d'office à chaque touche au corps à corps (réaction automatique de la même fenêtre).
- **Toucher réparateur** : six activations (Aveuglé, Charmé, Assourdi, Effrayé, Paralysé, Étourdi), 5 points de l'Imposition des mains chacune.
- **Style de combat** : un don de Style de combat, ou **Guerrier béni** (deux sorts mineurs de clerc). **Fidèle destrier** : Appel de destrier toujours préparé, une fois sans emplacement par repos long. **Incantation** : jouée en code comme les autres lanceurs (demi-lanceur arrondi au supérieur, Charisme).
- **Aura de protection** : plus de lacune (jouée au jet de sauvegarde). **Nimbe sacré** : l'activation, la ressource regagnée par un emplacement de niveau 5, la Lumière vive ; le reste nommé en **V4-149**. **Châtiment de protection** : l'abri n'existe pas dans le moteur, nommé en **V4-152**.
- **Plein soleil à la table** (V4-131, esquisse A choisie par l'auteur le 11 décembre) : une quatrième pastille « Plein soleil » dans la lumière du combat (migration `20261211090000_plein_soleil_du_combat`, `combats.lighting = 'sunlight'`). Lumière vive pour la vue ; la situation `in_sunlight` aux attaques (Sensibilité au soleil).
- **Limites comblées avant la fusion** (l'auteur a choisi « Compléter d'abord », 11 décembre) :
  - le Châtiment divin est proposé une fois par niveau d'emplacement libre (« Châtiment divin (niveau 3) »), pour tout sort de réaction dont les formules lisent `slot.level` ;
  - les dégâts qu'une réaction ajoute dans un type (`add_damage.damage_type` : le radiant du Châtiment, des Frappes radiantes) restent à part de la somme de l'arme (`PendingRoll.damage.ajouts`, `partsDesDegats`) et s'appliquent dans leur type, en solo comme à la table ; le facteur (½) vaut pour chaque part ;
  - un état déjà posé dont un PJ est immunisé (Aura de dévotion, de courage, la sienne ou celle d'un allié) ne compte plus (`profilDEtats({ immunites })`) : attaques à la table et en solo, tests et sauvegardes de la fiche, pas vers la source de la peur ;
  - Toucher réparateur (esquisse A choisie par l'auteur le 11 décembre) : une activation peut retirer des états d'un même geste (`removable_conditions`, posé par une retouche de `paladin-restoring-touch` sur l'Imposition des mains ; « 0 PV » permis avec un état retiré). La carte de l'Imposition montre enfin le champ de PV à rendre (il manquait : la quantité n'était pas envoyée), puis une pastille par état et le total payé.
  - Arme sacrée (esquisse A choisie par l'auteur le 11 décembre) : elle se prend avec l'attaque, plus par une carte à part : pastille « Arme sacrée » dans l'outil d'attaque (table, fiche), ou la phrase en solo (« arme sacrée », « j'imprègne mon épée »). Le Conduit divin est dépensé, l'effet est lié à l'arme de l'attaque (`active_effects.payload.item`) : son bonus ne vaut que pour elle, compte dès ce jet, et l'effet tombe quand l'arme quitte la main (déséquipée, lâchée, donnée : `objetsQuiQuittentLaMain` dans `writeInventory`). Déjà imprégnée : rien n'est redépensé.
  - « Dans l'aura de… » sans plan (esquisse A choisie par l'auteur le 11 décembre) : sur la ligne d'un allié, une pastille par porteur d'aura du combat (paladin de niveau 6 ou plus), offerte quand l'un des deux n'a pas de jeton ; le MJ l'allume, les joueurs la voient. Migration `20261211120000_dans_l_aura_de` (`combat_participants.in_aura_of`). Le moteur la lit dans `aurasCovering` (`declared`) : Aura de protection aux sauvegardes, immunités de la Dévotion et du Courage, aux attaques, aux tests, aux pas vers la peur ; posés tous deux, la distance l'emporte. Le paladin sans jeton reçoit aussi sa propre aura.

## Limites

- Toucher réparateur : les pastilles ne savent pas quels états la cible porte (le choix précède la cible) ; le moteur ne retire ni ne fait payer un état absent, et le total affiché dit « au plus ».
- L'état déjà posé sous l'aura : en solo, seule la fiche du PJ compte (pas d'allié paladin) ; à la table, les auras des alliés sont lues aux attaques, aux pas vers la peur, aux tests et aux sauvegardes de la fiche, d'après les jetons posés sur le plan ou la pastille « Dans l'aura de… » du MJ ; c'est au MJ d'éteindre la pastille quand l'allié s'éloigne.
- Restent partielles, avec leur chantier : Perception divine (modèle du monde, V3.1-138), Abjuration d'ennemis (« une seule chose par tour », V3.1-136).
