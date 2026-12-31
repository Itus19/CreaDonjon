# 0214 — Le présent d'un monde généré sort de l'histoire

**Date :** 2026-12-30
**Statut :** acceptée par l'auteur le 31 décembre 2026 (V4-265) : option A, le présent libre, départ inchangé. Amende l'ADR 0137 pour les seules cartes générées.

## Contexte

La couche de convergence fait retomber l'histoire sur le présent de la carte (choix H1 du 7 décembre), ce qui était juste pour une carte importée. La carte se génère maintenant dans l'app : son présent n'a été dessiné par personne, et le tenir plie les deux derniers siècles, ceux dont les PNJ se souviennent (audit du 30 décembre, §5.3).

## Options

- **A. Le présent libre, départ inchangé** (recommandée) : l'histoire part comme aujourd'hui ; la fenêtre de convergence et le règlement ne tournent pas. Taille `M`.
- **B. Le présent libre, départ de rien** : la carte ne donne que la géographie. Taille `L`, banc à refaire.
- **C. La convergence allégée** : gardée pour les populations seulement. Taille `S` à `M` ; le théâtre reste en partie.

## Décision (proposée)

1. Un drapeau `presentLibre` dans le monde abstrait, écrit à la création, pour les cartes générées seulement.
2. Avec lui, la couche `convergence` est sautée et trois couches ne penchent plus ; le présent est l'état final de la simulation.
3. La carte garde la géographie et les emplacements de villes ; l'histoire écrit maîtres, États, capitales, populations, peuples et fois.
4. La carte du présent se dessine par la fonction qui dessine une année passée.
5. Sept invariants au banc, joués dans les deux modes, et un garde-fou du pire monde.
6. Une partie commencée et une carte importée ne changent pas.

## Conséquences

- Les histoires des mondes générés changent ; rien d'autre.
- Les bornes du banc sont réglées le 31 décembre sur dix cartes générées et dix graines d'Anteau (`specs/histoire-du-monde.md` §34.5). « Au plus le double des États de la carte » est remplacé par « au plus un État pour cinq villes vivantes » : l'histoire part de plus d'États que la carte n'en montre, et aucun taux ne devait bouger.
- Au présent libre, les guerres datées de la carte, le glissement des terres vers ses tailles et l'immortalité de ses États s'arrêtent aussi : ils supposaient son présent.
- Les pages du wiki d'un monde généré naissent du présent de l'histoire.
