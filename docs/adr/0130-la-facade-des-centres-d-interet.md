# ADR 0130 — La façade des centres d'intérêt est choisie par le moteur et écrite dans le bloc

Statut : accepté (29 novembre 2026, V3.2-40)

## Contexte

Un PNJ peut montrer autre chose que ce qu'il vit (`specs/vie-du-monde.md` §10.3) : dans une ville pieuse et répressive, une passion condamnée se cache derrière le discours de l'État. Il faut décider où se calcule ce choix (se conformer, cacher, assumer, militer), et si la valeur montrée se stocke. La règle 16 interdit de stocker une valeur dérivée ; le régime de la ville est réservé au MJ, donc illisible pour un joueur.

## Options

1. **Calculer à la lecture**, à chaque envoi de la fiche : rien de stocké, mais il faut lire le régime de la ville sous la RLS du lecteur, ce qu'un joueur ne peut pas faire.
2. **Calculer à l'enregistrement du bloc** et écrire la posture et la valeur montrée, comme la façade d'attitude de l'ADR 0111.

## Décision

Option 2. La posture est un **choix** de la personne, tiré à graine fixe (graine dérivée de l'identifiant de la fiche et de la clé de l'intérêt), pas une statistique recalculable à chaque instant : un choc passager du régime ne la fait pas changer d'avis, d'où l'emprise lue sur l'équilibre. Le serveur la recalcule à chaque enregistrement du bloc (`withInterestFacades`) et ignore ce que le client envoie. Sans ville à régime lisible, on montre ce qu'on vit.

## Conséquences

- Un lecteur qui n'est ni MJ ni auteur ne reçoit que la valeur montrée (`personalityForNonGm`, règle 5).
- Changer les normes d'une ville ne recalcule pas les fiches de ses habitants : chacune se met à jour à son prochain enregistrement.
- Les poids du choix sont calibrés par des tests de répartition (`facade.test.ts`) et se régleront en jouant.
