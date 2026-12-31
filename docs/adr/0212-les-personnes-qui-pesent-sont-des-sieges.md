# 0212 — Les personnes qui pèsent sont des sièges : un service, huit décisions qui penchent, un mobile pour le reste

**Date :** 2026-12-30
**Statut :** acceptée par l'auteur le 31 décembre 2026 (V4-267), avec l'amendement du 30 décembre : le passé remonté, le présent décidé.

## Contexte

Les figures de l'histoire sont tirées après la simulation : personne n'a rien causé (audit du 30 décembre, §5.5). L'auteur veut des personnes qui causent l'histoire, à la manière de Dwarf Fortress, sans simuler chaque habitant. Le gel (V4-261) interdit une couche nouvelle, et les réglages du banc ne doivent pas être défaits.

## Options

- **A. La personne décide** (Dwarf Fortress) : une simulation de personnes. Une couche, un état, toutes les histoires changées.
- **B. Le mobile après coup** (Caves of Qud) : le fait est tiré comme aujourd'hui, la raison est trouvée ensuite. Ne change rien ; donne un mobile, pas une cause.
- **C. La voie mêlée** (recommandée) : huit décisions penchent selon la personne en place ; le reste reçoit un mobile.

## Décision (proposée)

1. **Une personne qui pèse est le titulaire d'un siège** : une graine, un rang, rien de gardé (la méthode de `sim/chefs.ts`). Huit sièges, trois cents vivants au plus.
2. **Un service, pas une couche** : `titulaireDe` est une fonction pure lue par les couches existantes.
3. **Huit décisions** : le taux actuel devient la pente, multipliée par un facteur borné de 0,5 à 2, symétrique, sur le même tirage. Les moyennes tiennent par construction.
4. **Seules les rancunes sont gardées** : trois par siège.
5. **Tout le reste reçoit un mobile calculé à la lecture**, en quatre versions.
6. **En deux temps** : d'abord le mobile (V4-362, ne change aucune histoire), puis les décisions (V4-268, après le banc).
7. Réglage de monde `personnes` : `effacees` (défaut), `mobiles`, `decident`.

## Amendement du 30 décembre : la voie de l'auteur

L'auteur propose de mêler C et A selon le temps, et c'est désormais la recommandation :

8. **Le passé** garde la voie C, et les figures y gagnent une **vie remontée à rebours** depuis les faits du journal, recalculée et jamais gardée (V4-362).
9. **Le présent**, pour soixante personnes au plus près du personnage, passe à un vrai choix calculé à la saison, avec un fil de vie (V4-364). Leurs décisions s'écrivent comme des faits qui pèsent : toujours aucune couche.
10. Un **banc court** (dix années jouées) garde ce présent décidé ; le réglage `personnes` gagne le cran `vivent`.

## Précisions du code (V4-268, 31 décembre)

11. **Le facteur est une puissance de deux d'une somme de termes centrés** (le pôle, l'ambition moins ce qu'on attendait d'elle, la rancune moins sa part), dont les poids font 1 au plus : il reste entre 0,5 et 2 sans écrêtage, qui aurait faussé la moyenne.
12. **La personne se lit dans la cause du fait** (`Cause.par`), pas dans l'événement : la chronique que l'on montre ne la porte jamais.
13. **Une décision par personne et par an** : qui a déjà décidé laisse la place (le commandement pour la guerre, la grande maison puis la première tête de l'institution pour une fondation). Le taux n'est donc pas rogné.
14. **Un axe de régime qui bouge n'est pas signé** : des faits le déplacent, personne ne le décide. Une loi arrachée par un groupe non plus.

## Conséquences

- Au cran `decident`, les histoires changent ; les fourchettes du banc doivent tenir sans retouche.
- Onze kilo-octets au plus dans l'instantané. Le temps n'est pas mesuré.
- Le nombre de sièges d'Anteau n'est pas compté : première mesure de V4-362.
