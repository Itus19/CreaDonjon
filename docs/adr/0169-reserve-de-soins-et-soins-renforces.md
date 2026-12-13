# ADR 0169 — Réserve de soins partagée et soins renforcés par la fiche

**Statut** : proposée (V4-171, le clerc complet, 12 décembre 2026)

## Contexte

Le clerc du Domaine de la Vie apporte trois mécanismes que le moteur ne savait pas dire : Survivance (une réserve de PV répartie entre plusieurs créatures, chacune jusqu'à la moitié de son maximum), des soins renforcés par des aptitudes (Disciple de la Vie, Guérisseur béni, Guérison suprême) et l'Intervention divine (un sort lancé sans emplacement, une fois par repos long, Souhait au niveau 20).

## Options

1. Une aptitude codée par mécanisme (comme les classes avant V4-61).
2. Des briques : l'effet `heal` gagne `pool` et `up_to_half`, le filtre de cible gagne `bloodied`, et trois cibles de modificateurs `heal.*` portent les soins renforcés ; seule l'Intervention divine reste en code, au lancer de sort.

## Décision

Option 2. `heal.pool` : `amount` est une réserve lancée une fois et partagée dans l'ordre des cibles (`runEffectList`) ; `heal.up_to_half` plafonne à la moitié du maximum de `who` (ses nombres `hp.*`, sans plafond s'ils sont inconnus). `heal.slot_bonus` (2 + niveau de l'emplacement), `heal.self_on_others` (Guérisseur béni) et `heal.max_dice` (dés de soin au maximum, aussi pour les activations via `maxHealDice`) se posent par `modifiers-2024.json` et se lisent dans `DerivedSheet.healing`. L'Intervention divine est vérifiée par `interventionPermise` (noyau) et payée dans `castSpell` (le compteur de la ressource monte de 1, ou de 1 + 2d4 après Souhait, et redescend d'un par repos long).

## Conséquences

- Tout sort ou toute aptitude qui partage une réserve (ou plafonne à la moitié) se saisit sans code.
- La table répartit dans l'ordre coché, avec un aperçu (esquisse 1A) ; le solo prend les alliés en péril, les plus blessés d'abord.
- Le Renvoi des morts-vivants prend fin quand le clerc est Neutralisé ou tombe : vérifié à la bascule de tour et après le tour des PNJ (`renvoiAuTour.ts`), comme la Forme sauvage (ADR 0164).
