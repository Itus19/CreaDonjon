# ☑ V3.2-188 — Les catastrophes : crues, séismes, éruptions, incendies, épidémies qui voyagent · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aucune catastrophe n'existe dans l'histoire du monde. Chacune doit avoir des conditions (un fleuve pour une crue, un volcan pour une éruption) et des effets chiffrés.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/catastrophes.ts` : la table de la spec §5.3, fréquences de base réglables.
- L'épidémie voyage par les routes et les ports, d'année en année, puis s'éteint.
- Effets sur la population, les réserves, la richesse, les murailles ; une ville peut être ruinée.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12. La couche passe **avant** les récoltes (§12.1).

*État ajouté.* Par ville : `malusRecolte` (remis à 1 chaque année, lu par les récoltes), `portAbimeJusqua`, `muraillesAbattuesJusqua`, `immuniseJusqua`, `maladeJusqua`. Dans le monde : `epidemies` en cours (origine, année de début, virulence, villes touchées, morts).

*La table, avec ses chiffres de départ.* Probabilité par an et par ville qui remplit la condition ; chaque fléau a sa saison (§12.7).

| Fléau | Condition (jamais hors d'elle) | Chance | Effets |
|---|---|---|---|
| Crue (printemps) | ville sur un fleuve, et pluie de la région au-dessus de +25 % | 30 % | 1 à 5 % de morts, 30 % des réserves perdues |
| Séisme | altitude au-dessus de 800 m, ou ville dans le rayon d'un volcan | 1 sur 300, tiré **par région** : il frappe toutes les villes de la région qui remplissent la condition | 2 à 10 % de morts, murailles abattues 10 ans, richesse −20 % |
| Éruption | tirée par le climat (V3.2-187) ; ici ses effets sur les villes | | les 1 à 3 villes les plus proches perdent 30 à 90 % de leur population (et peuvent être ruinées) ; les autres villes du rayon, la récolte (V3.2-187) |
| Incendie (été) | plus de 8 000 âmes, et sécheresse ou pluie sous −20 % | 1 sur 60 | richesse −15 à −40 %, 0 à 2 % de morts |
| Sauterelles (été) | `T` ≥ 18 et `P` ≤ 45 (ou biome savane, prairie chaude, désert chaud), l'année qui suit une année pluvieuse | 1 sur 25, par région | `malusRecolte` = 0,3 pour la région |
| Tempête, raz-de-marée (automne, hiver) | ville côtière | 1 sur 80 | 0,5 à 3 % de morts, port abîmé 3 ans (commerce de la mer divisé par deux, V3.2-190) |
| Épidémie | voir ci-dessous | | 10 à 40 % de morts |

Tant que la population (V3.2-189) et la richesse (V3.2-190) n'existent pas, la couche écrit ses effets dans des champs que ces tickets liront (`mortsDeLAnnee[i]`, en part ; `perteRichesse[i]`). Elle ne modifie jamais la population elle-même : une seule couche (la population) applique les morts, pour qu'on ne les compte pas deux fois.

*L'épidémie.* Un modèle à trois états par ville : saine, malade (1 à 2 ans), immunisée (15 ans).
- **Naissance** : dans une ville de plus de 5 000 âmes, d'autant plus probable qu'elle est dense (`population / capacité`) et qu'une famine ou une guerre y passe. Régler pour une grande épidémie par siècle (§12.8). Virulence tirée une fois par épidémie : 10 à 40 % de morts.
- **Voyage** : chaque année, une ville malade peut contaminer chaque ville reliée, saine et non immunisée, avec la chance `0,6 × borne(√(pop_i × pop_j) / 10 000, 0,05, 1) / (1 + distance / 100 km)`. Deux ports dont l'un est malade comptent comme reliés à 300 km s'ils donnent sur la même mer (à défaut de savoir quelle mer : seulement par les liens de mer du monde abstrait). Une guerre entre les deux États divise la chance par trois ; une ville isolée (sans lien) n'est jamais atteinte.
- **Fin** : quand plus aucune ville n'est malade. L'épidémie s'écrit alors en **un** événement : origine, années, villes touchées (les vingt plus grandes nommées, le compte pour le reste), morts. Chaque ville touchée le garde dans sa mémoire (§12.2).

*Une ville ruinée par un fléau* : la couche ne la ruine pas elle-même ; elle laisse la population tomber, et V3.2-189 la déclare désertée sous cent âmes, avec le fléau pour cause.

*Causes.* Crue : la pluie de l'année (`because` : rien, c'est le climat). Incendie : la sécheresse en cours (`because` : son identifiant). Épidémie : `densite`, `famine` ou `guerre` selon ce qui pesait le plus à la naissance.

*Tests.* Un test « jamais hors condition » par fléau (ville sans fleuve : aucune crue en 2 000 ans, etc.). Une épidémie part d'une ville reliée à deux autres et isolée d'une troisième : les deux premières peuvent tomber malades les années suivantes, la troisième jamais. Une ville immunisée ne retombe pas malade avant 15 ans. Les sauterelles font baisser la récolte de la même année.

*Aperçu.* Une colonne par fléau, par siècle.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Aucune catastrophe ne tombe hors de ses conditions (test par genre).
- [x] Une épidémie partie d'une ville touche des villes reliées les années suivantes, pas les villes isolées (test).
- [x] L'aperçu montre, siècle par siècle, le nombre de catastrophes par genre.

**Dépend de.** V3.2-187.

**Ce qui a été fait** (7 décembre).
- `sim/catastrophes.ts` : crues, séismes (par région), éruptions (les 1 à 3 villes les plus proches), incendies, sauterelles (par région), tempêtes, épidémies ; conditions pures (`conditions`), saisons (`SAISON`), `chanceSur(p, dt)`. Passe entre le climat et les récoltes.
- `sim/etat.ts` : `catastrophes` (`mortsDeLAnnee`, `perteRichesse`, `malusRecolte`, port, murailles, malade, immunisé, épidémies en cours) et `fleaux`, la mémoire des huit pires fléaux de chaque ville (§12.2). La couche ne touche pas à la population ; seules les crues retirent 30 % des greniers.
- `sim/monde.ts` : distances et liens de mer des voisins, altitude, côte, port, menace d'un volcan.
- Récoltes : le malus des sauterelles, un cinquième terme de perte et une cause `sauterelles`.
- Événements `flood`, `earthquake`, `locusts`, `storm` (un par région et par an), `fire`, `epidemic` (un à sa fin, vingt villes nommées) ; frise et plafond (famille « catastrophes »).
- Aperçu : une colonne par fléau, le temps de la couche, les grandes épidémies par siècle.
- Mesures sur Anteau, 2 000 ans : 97 ms pour la couche ; 0,85 grande épidémie par siècle (0,5 à 0,9 sur cinq graines) ; 106 fondations gardées (117 à 300 ans).
- **Écarts aux lignes directrices** : la contagion part de 5 (et non 0,6), plafonnée à 0,95 : avec 0,6 et des villes reliées à 2,3 voisines en moyenne, aucune épidémie ne dépassait huit villes ; la naissance est d'une chance sur 3 000 par an et par grande ville. Une ville malade contamine l'année suivant sa contagion, pour qu'une épidémie ne traverse pas le monde en un an.
- Pas de sauterelles sur Anteau : aucune de ses villes n'atteint 18 °C de moyenne.
