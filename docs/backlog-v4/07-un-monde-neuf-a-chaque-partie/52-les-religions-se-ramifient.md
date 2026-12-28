# ☑ V4-52 — Les religions se ramifient en courants qui durent · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable ; esquisses pour la frise)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche des religions (`src/core/worldgen/history/sim/religions.ts`, V3.2-199) connaît le schisme, mais les branches se fondent toutes dans leur religion mère avant le présent, et au milieu d'une longue histoire deux religions organisées finissent par tout dominer. L'auteur veut (8 décembre) des sous-religions, comme une grande foi qui donne naissance à plusieurs confessions. Une fois le ticket fait, une religion est une famille de courants qui naissent, vivent côte à côte, se disputent et durent jusqu'au présent.

**À faire.**
- **Fable d'abord** : la section de la spec, avec l'arbre des religions, les causes de naissance d'un courant, et les réglages qui remplacent ceux d'aujourd'hui.
- **Un arbre, pas une liste** : chaque courant a une religion mère ; la famille garde le nom commun. La religion d'une ville sur la carte désigne la famille ; ses courants se partagent les fidèles à l'intérieur. La convergence vers la carte (V3.2-192) tient donc sans faire disparaître les courants.
- **Plus une foi est grande, plus elle se divise** : la chance qu'un courant naisse monte avec l'étendue de la religion, la distance à son centre, le nombre de peuples et d'États qu'elle couvre. C'est le frein à la boule de neige.
- **Des causes variées**, chacune lisible dans une autre couche : une guerre entre États de même foi (déjà là), l'effondrement d'un État (déjà là), un écart de mœurs entre deux régions (V4-35), une réponse à une crise (V4-36 : un courant austère après une peste), une figure qui prêche, un pouvoir qui veut son propre clergé, une langue ou un peuple qui s'approprie le culte.
- **Ce qui distingue un courant** : deux ou trois écarts tirés dans une liste fermée (rite, clergé ou non, rapport au pouvoir, à la richesse, à l'intime : V4-49, à la magie : V4-42), qui pèsent sur les mœurs de ses villes.
- **Les rapports entre courants** : entente, mépris, persécution (V4-50), guerre de religion, réunion ; un courant peut s'éteindre, devenir majoritaire ou devenir une religion à part entière.
- **De près** : un PNJ a son courant ; la page d'une ville dit ceux qu'on y pratique, lesquels sont tolérés ou cachés.
- **La frise** : les faits de religion ont leur propre genre, avec sa teinte et son signe, au lieu du genre « Autre ». C'est un changement d'écran : esquisses proposées à l'auteur avant de coder (partie Sonnet).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient ; le poids de l'instantané reste dans la limite de la spec.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur dix graines à 2000 ans, les deux premières familles réunies ne dépassent pas une part des fidèles fixée par la spec, et au moins une famille compte trois courants vivants au présent (test).
- [x] Des courants vivent au présent, et la religion de chaque ville de la carte reste celle de la carte, comme famille (test).
- [x] Chaque naissance de courant cite sa cause dans une autre couche (test).
- [x] La frise montre les faits de religion dans leur genre, d'après l'esquisse retenue.

**Dépend de.** V4-35 ; se lie à V4-36, V4-49 et V4-50. Remplace les restes notés à la clôture de V3.2-199.

**Ce qui a été fait** (28 décembre 2026, spec §25, sans migration).
- **L'arbre** : `src/core/worldgen/courants.ts` et `history/sim/religions.ts`. La carte donne la famille d'une ville ; ses courants vivent jusqu'au présent.
- **Sept motifs de naissance**, chacun lié à un fait d'une autre couche, et une figure de plus, « prophète ».
- **Dix-neuf écarts** possibles, qui poussent les mœurs des villes ; trois rapports entre fois (entente, mépris, persécution) ; des guerres au nom de la foi ; extinction, réunion, religion à part.
- **En jeu** : ligne « Foi » du bloc « Ville », foi des personnes calculées, secrets donnés au récit.
- **La frise** : genre « Religion », esquisse B prise par le fil (`religions-dans-la-frise/esquisses.html` dans les fichiers du projet).
- **Mesures** sur dix histoires d'Anteau : les deux premières familles réunissent 22 à 39 % des fidèles (borne : 60 %), 29 à 39 courants vivent au présent.
- **Reste ailleurs** : les écarts sur l'intime (V4-49) et sur la magie des lieux (V4-42) s'ajouteront à la fin de la liste ; le temps de calcul est l'affaire de V4-233.
