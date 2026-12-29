# 0193 — Les pouvoirs d'une créature convoquée : des briques sur sa fiche, posées sur sa ligne

**Date** : 29 décembre 2026 · **Statut** : acceptée · **Ticket** : V4-258

**Contexte.** Les esprits des sorts de convocation avaient leur profil et leurs attaques, mais leurs auras, ce que subit qui les frappe, leur riposte, leur soin et leur explosion n'étaient que du texte. Lire chaque texte par une expression (`auraDeDebutDeTour`) ne tient pas au-delà d'un ou deux cas, et le texte de ces fiches est hors de Git.

**Options.** (a) Une expression par texte ; (b) des blocs `auras` et `triggers` sur la fiche de créature, lus à chaque tour ; (c) les briques des effets qui durent, posées sur la ligne de combat à la convocation.

**Décision.** (c), avec le vocabulaire qui existe.

- Un trait porte `passive` : un à trois effets qui durent (`zDurableEffect`). À la convocation, ceux de la forme choisie s'écrivent sur la ligne de la créature, chiffrés avec les nombres du lanceur (`passifsDuConvoque`). Une aura est donc une zone comme une autre.
- Une zone connaît deux moments de plus : `touched` (qui touche le porteur au corps à corps, ou commence son tour lié à lui par une empoignade ; la surface ne compte pas) et `vanish` (le porteur tombe à 0 PV, ou ce qui l'a convoqué finit). `hold.until_next_turn_start` tient l'état jusqu'au début du prochain tour de qui le subit : l'effet se compte sur ses propres tours.
- Une action porte `riders` (ce que la touche fait en plus, sans sauvegarde : un état, des PV temporaires, une téléportation) et `riposte` (la réaction à qui la blesse). Le soin est un `play.effects` ordinaire.
- L'explosion retire son effet **avant** de frapper : deux chemins qui voient la même chute (le tour des PNJ en mémoire, l'écriture des dégâts en base) ne la jouent qu'une fois.

**Conséquences.** Aucune migration. Une créature convoquée avant ce ticket n'a pas ses effets : il faut relancer le sort. Le code ne nomme aucune créature hors SRD ; les fiches se convertissent par l'import des règles personnelles (`creature_traits`). En solo sans plan, une aura et une explosion prennent qui se bat au corps à corps avec la créature. En solo, le moteur choisit : les PV temporaires vont à qui a la plus petite part de ses PV, la créature ne se soigne pas elle-même mais soigne un allié à la moitié de ses PV avant d'attaquer, et elle n'use de sa téléportation que blessée à moitié. Le passage par une ouverture étroite est noté (`move.narrow_openings`), sans effet sur le plan, qui n'a pas de telles ouvertures.
