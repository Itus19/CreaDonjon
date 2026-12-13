# ADR 0170 — La frappe à mains nues du moine est une arme

**Statut** : proposée (V4-172, 12 décembre 2026)

## Contexte

Avant V4-172, la frappe à mains nues n'existait qu'en solo, avec des dégâts fixes (1 + Force) écrits en même temps que l'attaque. Le moine en a besoin comme d'une vraie arme : son dé d'Arts martiaux (1d6 à 1d12), la Dextérité permise, le type de force (Frappes renforcées), les réactions et les fenêtres de dégâts de la table et du solo.

## Options

1. Un chemin à part pour le moine dans chaque jet (solo, table, fenêtre de réaction).
2. Une arme construite par `armeDuPersonnage("unarmed")`, le seul résolveur d'armes, quand la fiche dérivée porte un dé d'Arts martiaux et que rien ne l'interdit (armure, bouclier, arme tenue qui n'est pas de Moine).

## Décision

Option 2, sans migration.

- **La fiche** : la cible `martial_arts.die` (posée seulement sans armure ni bouclier, `when`) donne `sheet.martialArtsDie` ; `empowered_strikes` rend la frappe de force. Rien ne connaît la classe : un don ou un objet peut poser les mêmes cibles.
- **L'arme** : `frappeDuMoine` (1d<dé>, propriétés `martial-arts` et `unarmed`) ; une arme de Moine tenue garde ses dés s'ils font mieux, et reçoit `martial-arts`. `martial-arts` se lit comme Finesse pour la caractéristique (`weaponAttackAbility`) et par `when.wielding` (Frappe étourdissante).
- **Le tour** : le Déluge de coups se compte dans `turn_usage.once` (`moine:deluge` = `<date du tour>|<frappes restantes>`), pas dans le budget du tour, dont les clés sont une liste fermée côté SQL (`apply_engine_change`).
- **Les fins de tour** : les déclencheurs `turn_end` d'un personnage se jouent comme ceux de son début de tour (`debutDuTourDuPersonnage`, `moment`), seulement s'il porte un état (Autosubsistance).

## Conséquences

- Toute réaction ou fenêtre qui lit une arme lit la frappe du moine sans code de plus ; sans dé d'Arts martiaux, la frappe à mains nues reste celle de V3.2-70.
- Une réaction peut filtrer les types de dégâts (`trigger.damage_types`) et réduire les dégâts (`reduce_damage`) ; le jet de dégâts porte désormais son type (`PendingRoll.damageType`) à la table et en solo.

**Complément (12 décembre).** Une seule migration, `20261212170000_porte_par_le_vent` : `apply_engine_change` accepte un genre `position`, pour que la créature alliée emportée par Porté par le vent suive le moine déplacé par sa joueuse ; la base n'accepte ce genre que pour une ligne alliée.
