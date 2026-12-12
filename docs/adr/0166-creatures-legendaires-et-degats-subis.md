# ADR 0166 — Les créatures légendaires et la mémoire des dégâts subis

**Statut** : acceptée (V4-115, 12 décembre 2026 ; écran de la table : esquisse A choisie par l'auteur)

## Contexte

Trente-deux monstres du SRD ont la Résistance légendaire, la plupart des actions légendaires ; la Régénération du troll ne joue pas après du feu ou de l'acide. Le moteur ne savait ni dépenser un budget hors du tour de la créature, ni changer une sauvegarde ratée en réussite, ni se souvenir des types de dégâts subis.

## Options

1. Des colonnes nouvelles sur `combat_participants` (budget, types subis) : une migration, et des écritures qu'une joueuse ne peut pas signer.
2. Ranger l'état dans ce que la ligne porte déjà : les usages (`resources_used`) pour le budget, les verrous et les Résistances ; les états (`conditions`) pour une marque `subi:<type>`, comme les marques de bottes.

## Décision

Option 2, sans migration.

- **Budget légendaire** : `legendary-actions` (utilisations dépensées), `legendary-lock:<action>` (« pas avant son prochain tour »), rendus au début du tour de la créature. **Résistances** : `legendary-resistance`, comptées par jour comme les autres usages « x par jour ».
- **Résistance légendaire** : décidée dans `resolveEffect` (`triggers.ts`), la seule fonction qui lance les sauvegardes du moteur, quand l'appelant donne à la cible ses Résistances restantes (`legendaryResistance`). La règle des PNJ : il l'emploie sur toute sauvegarde ratée tant qu'il en reste. L'appelant décompte (`decompterResistancesLegendaires`), par `patchCombatParticipant` donc annulable ; une joueuse ne décompte pas la ligne d'un monstre, le MJ le fait.
- **Dégâts subis (F5)** : `applyEffects` pose `subi:<type>` sur une créature (une ligne qui n'est pas un PJ, `memoireDesDegats`) qui subit des dégâts typés ; la marque tombe au début de son tour. L'effet de chaque tour (D11) dit `unless_damaged_by`.
- **Régénération** : lue dans le texte du trait en effet de chaque tour (`regenerationDesTraits`). « Il ne meurt que s'il commence son tour à 0 PV sans régénérer » : à sa chute, la marque `regeneration_a_zero` le garde dans l'ordre d'initiative jusqu'à son tour.

- **Antre** : la marque `dans_son_antre` sur la ligne choisit les valeurs d'antre du profil (`profilLegendaire().antre`). À la table, le MJ la bascule ; en solo, le moteur la pose à l'ouverture du combat d'après les liens du wiki (`located_in`, `owns`) vers le lieu du combat ou l'un de ses parents (`part_of`).

## Conséquences

- Une marque est un état comme un autre : signée par une joueuse, montrée sous un nom lisible (« Feu subi »), effacée sans écriture de plus.
- Les dégâts des PNJ sur d'autres PNJ en solo ne portent pas de type (limite connue de V4-109) : un troll brûlé par un allié du personnage régénère quand même.
