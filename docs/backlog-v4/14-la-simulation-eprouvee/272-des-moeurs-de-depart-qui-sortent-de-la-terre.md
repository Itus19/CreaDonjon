# ☑ V4-272 — Des mœurs de départ penchées par le milieu et par l'espèce · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Chaque peuple tire aujourd'hui ses mœurs « sans lien avec son espèce ni son climat » (`specs/histoire-du-monde.md` §14.2). L'auteur veut que la culture sorte de la terre, et se demande si cela dépend du générateur de carte. **Cela n'en dépend pas** : le monde abstrait porte déjà, pour toute carte importée ou générée, le biome, la température, les pluies, l'altitude, la côte (`milieu.ts`, V4-40) et l'espèce de chaque peuple (V4-41). Ce ticket ne lit que le monde abstrait : un futur générateur maison n'aura qu'à le remplir.

**À faire.**
- Une fonction pure `penchantDuMilieu(lieu, espece)` : un petit déplacement par valeur (chaleur et vêtement, rareté et entraide, isolement et méfiance, côte et accueil, longévité et tradition…), d'après le berceau du peuple (ses villes les plus anciennes). **Un penchant, jamais une règle** : au plus un tiers de l'amplitude du tirage, pour que deux peuples du désert restent différents.
- Les penchants sont des données (une table), validées par l'auteur.
- Les mondes déjà simulés ne changent pas : le penchant ne s'applique qu'à une histoire neuve.
- Se conçoit avec V4-269 (mêmes valeurs) : si V4-269 n'est pas tranché, le ticket ne couvre que les axes actuels et laisse la table extensible par la fin.

**Calé sur V4-269** (Fable, 30 décembre, `specs/societes.md` §1.2 et §1.16). La table des penchants porte sur les vingt-huit valeurs de `VALEURS`, lues par `valeursDe`. Les penchants que la conception attend, à valider avec la table : la chaleur tire `modesty` vers le corps montré et le froid vers le couvert ; un milieu rude (désert, montagne, grand froid) tire `mutual_aid` et `sacrifice` vers le haut ; l'isolement tire `openness` vers le bas et `kinship` vers le haut ; la côte et les routes tirent `openness` et `commerce` vers le haut ; la forêt tire `nature` vers le haut ; une espèce à longue vie tire `novelty` vers la tradition et `ancestors` vers le haut. Le milieu penche aussi trois tirages de formes culturelles (motifs, manière due des morts, matière de la tenue) : ceux-là sont dans V4-270, pas ici. Si V4-272 est codé avant V4-270, il ne couvre que les dix valeurs d'aujourd'hui et laisse la table extensible par la fin.

**Déjà là, à reprendre et non à refaire** (vérifié dans le backlog et le code le 30 décembre). V4-40 (fait) fait déjà peser le milieu sur l'histoire : fertilité, ressources, métiers, et les **mœurs des villes isolées** qui dérivent à part. Ce ticket ne touche que le tirage de départ et ne refait pas cette dérive.

**Critères d'acceptation**
- [x] Sur dix graines, les peuples des pays chauds sont en moyenne moins couverts que ceux des pays froids, sans que ce soit vrai de tous (banc, lecture).
- [x] Sans climat connu (monde d'essai), le tirage est celui d'aujourd'hui (test).
- [x] La fonction ne lit rien d'Azgaar en propre.

**Dépend de.** V4-269 pour les valeurs nouvelles ; rien pour les axes actuels.

**Ce qui a été fait** (30 décembre 2026).
- `src/core/worldgen/penchants.ts` : la table `PENCHANTS_DU_MILIEU` (donnée, à régler par l'auteur), `signesDuLieu`, `penchantDuMilieu` et `penchantsDesPeuples`. Les signes d'un berceau : la chaleur ((T − 12) / 12), la rudesse (désert, toundra, glacier, montagne, grand froid), la côte, l'isolement (une route ou aucune) ; ceux de l'espèce : la longévité (de 100 à 500 ans). Le berceau d'un peuple est fait de ses cinq plus grandes villes dont la carte dit le climat, pondérées par leur population : la carte ne donne pas de date de fondation, et les plus grandes sont les plus anciennes dans le plan de peuplement.
- Recommandation retenue en l'absence de l'auteur (à corriger après coup si besoin) : la chaleur tire `pleasure` de l'intime (+0,25), d'où se lit la pudeur (`usagesDeLIntime`) ; la rudesse tire `mutual_aid` (+0,25) ; la côte `openness` (+0,15) ; l'isolement `openness` (−0,2) ; la longévité `novelty` (−0,25). Chaque axe est borné à un tiers de l'amplitude du tirage (0,27). Les valeurs de V4-269 (parenté, sacrifice, commerce, nature) s'ajouteront à la fin de la table avec V4-270.
- Branché dans `moeursInitiales` et `intimesInitiaux`, pour une histoire neuve seulement (`runSimulation`). Un instantané plus ancien qui reçoit ses mœurs au pas suivant garde le tirage d'avant.
- Critère 1 : test sur dix graines, avec douze peuples au chaud et au froid. Les villes du chaud sont en moyenne moins couvertes, et certaines restent strictes. Lecture sur Anteau, au tirage de départ, en comparant le quart le plus chaud (13 à 17 °C) et le quart le plus froid (−3 à 6 °C) : la pudeur moyenne est de 1,03 contre 0,97 sur l'échelle stricte 0, réservée 1, ouverte 2. L'écart est faible parce qu'Anteau n'a pas de pays chaud et seulement neuf peuples. Il va dans le bon sens sur six graines sur dix, et des villes strictes restent au chaud sur neuf graines sur dix.
- Critère 2 : test, le monde d'essai donne le même tirage avec ou sans penchants.
- Critère 3 : la fonction ne lit que le monde abstrait (biome, climat, liens, espèce).
- Banc de cohérence d'Anteau : les mêmes trois fourchettes qu'avant sont en écart, et aucune nouvelle.
