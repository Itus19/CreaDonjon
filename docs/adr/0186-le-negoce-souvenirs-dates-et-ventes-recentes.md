# 0186 — Le négoce : des souvenirs datés, des ventes récentes, aucun prix gardé

**Date :** 2026-12-25
**Statut :** acceptée avec V4-86 (l'auteur a choisi l'écran A, « Le comptoir, depuis la barre »). Précise l'ADR 0150.

## Contexte

Vivre du commerce demande trois mémoires : ce que le personnage sait des prix ailleurs, ce qu'il a déjà vendu ici, et le marchandage du jour. Or un prix est une valeur dérivée (règle 16), et la carte du monde est réservée au MJ.

## Options

- **A — Un bloc « Cours connus » sur la page de chaque ville**, et deux champs facultatifs dans la scène. Sans migration. Retenu.
- **B — Une table des prix par ville et par jour.** Refusé : elle stocke une valeur dérivée, et grossit à chaque jour de jeu.
- **C — Tout garder dans la scène.** Refusé : le ticket veut ce savoir dans le wiki, lieu par lieu.

## Décision

1. `known_prices` garde un **souvenir** : ce qui était vrai tel jour, vu ou entendu. Il ne se recalcule pas, et rien ne s'en sert pour fixer un prix.
2. La scène garde des **faits** : les ventes récentes (`ventes`) et l'essai du jour (`marchandage`). Le prix s'en déduit à chaque lecture. « Annuler ce tour » les rend avec la scène.
3. Une rumeur est tirée à graine fixe parmi ce qui est vrai. Elle ne ment pas sur sa date : si l'état du monde a changé depuis son départ, elle n'est pas dite.
4. Le client n'envoie que l'identifiant d'un lot et une quantité (50 au plus) ; le serveur refait le prix.

## Conséquences

- Annuler un tour ne fait pas oublier un prix appris, comme un visage vu.
- V4-46 fera voyager les nouvelles d'une personne à l'autre ; V4-87 et V4-88 ajouteront taxes, interdits et marché noir au même calcul.
