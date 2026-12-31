# 0211 — Le fil de vie est rejoué, pas gardé

**Date :** 2026-12-30
**Statut :** acceptée par l'auteur le 31 décembre 2026 (V4-273). Prolonge l'ADR 0182 (la condition matérielle).

## Contexte

Une personne ordinaire est recalculée d'après sa graine et sa ville : rien ne lui arrive entre deux visites. L'auteur veut des vies qui avancent, où la condition matérielle pousse à agir selon les valeurs. La spec prévoyait « une table dédiée, une ligne par exception » pour les états des personnes ; seule `life_agenda` existe, avec quatre états.

## Options

- **Garder le fil** (une ligne par personne et par saison) : simple à relire, mais des milliers de lignes, une migration, et une valeur dérivée stockée (règle 16).
- **Étendre `life_agenda`** à tous les faits de vie : une migration sur une contrainte, et l'agenda devient un fourre-tout.
- **Rejouer le fil** à l'arrivée, à graine fixe, depuis la photographie d'aujourd'hui (retenue) : la méthode de `dependancePnj.ts`.

## Décision

1. **Le fil est rejoué** : la condition d'aujourd'hui au jour de la rencontre, puis un pas par saison (le personnage, la ville, la chaîne matérielle, une pente, un événement), trois tirages au plus.
2. **Quarante fils par ville visitée, quatre cents par partie.**
3. **Quatre pentes de plus** (`seek_work`, `sell_goods`, `borrow`, `beg`), à la fin de la liste ; dix événements de vie fermés.
4. **Seul ce qui a été dit est épinglé** : au journal de la partie et sur la page. Ce qui est épinglé l'emporte sur le rejeu. Les états de présence vont dans `life_agenda` (source `event`).
5. **Aucune migration.** Si le journal ne suffit pas, le ticket de code s'arrête et montre la migration.
6. **Ce n'est pas une couche de l'histoire** : la ville agit sur les personnes, pas l'inverse.
7. Réglage de monde `vies`, `figees` par défaut.

## Conséquences

- Une règle changée change les vies non encore dites ; celles qui ont été dites tiennent.
- Une longue absence coûte du calcul, pas de la base.
- Le coût est estimé, non mesuré : le banc V4-262 le dira.

## Précisions du code (V4-274, 31 décembre 2026)

- **Seule l'absence est rejouée.** À chaque retour en ville, ce que chaque personne est devenue devient son nouveau point de départ, dit ou non. Une règle changée ne réécrit donc que les saisons à venir.
- **Tout vit dans la scène** (`scene.vies`), et non au journal ni dans `life_agenda` : « Annuler ce tour » rend la scène telle quelle, alors qu'une ligne d'agenda ou de journal serait restée. Les états de présence se déduisent de ces vies. Aucune migration, aucune requête de plus au retour.
- **Soixante vies par partie** au lieu de quatre cents : la scène se relit plusieurs fois par tour, et une vie y pesait environ 570 octets avant d'être rangée (`rangerLesVies`). Quarante par ville, comme prévu.
