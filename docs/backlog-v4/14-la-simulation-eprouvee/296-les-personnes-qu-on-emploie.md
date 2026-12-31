# ☑ V4-296 — Les personnes qu'on emploie : embaucher, payer, former, perdre · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les ouvriers, commis, gardes et domestiques du personnage sont de vraies personnes : un talent, des gages, une humeur, une loyauté, une vie. On les embauche, on les forme, on les renvoie ; elles tombent malades, volent, partent, demandent une hausse ou cessent le travail.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Engager quelqu'un à gages existe (V4-97 : portage, garde, guide, artisan, payés à minuit, qui partent si on ne paie pas ou si l'attitude tombe) ; les compagnons existent (V4-177) ; l'attitude et la réputation existent (V3.2-157, 165 à 170) ; les formes de servitude existent (V4-219). Le fil de vie est conçu par V4-273. Il manque : l'emploi durable, la loyauté, la formation, le conflit du travail.

**Travail.**
- Étendre l'engagement de V4-97 à un emploi à la saison, sans le doubler : mêmes personnes, mêmes gages, une durée en plus.
- Humeur et loyauté lues de l'attitude existante, des gages comparés à ceux du lieu (V4-288), des conditions et des valeurs de la personne (V4-269).
- Former : le talent monte avec le temps passé auprès de quelqu'un de meilleur.
- Les événements du fil de vie (V4-274) atteignent l'employeur : maladie, départ, vol, demande, arrêt du travail (l'échelle de contestation de V4-276, à l'échelle d'un atelier).
- Ce que la loi du lieu permet : salariat, apprentissage, servitude ; rien que le monde ne permette déjà aux PNJ.

**Critères d'acceptation.**
- [x] Une personne mal payée pendant trois saisons part ou vole, avec une cause lisible.
- [x] Un patron PNJ perd et gagne des bras par les mêmes règles (test).
- [x] Les contenus durs suivent les réglages de la partie.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.2 (`employer`) ; la loyauté de §11.7 ; le fil de vie, `specs/vie-du-monde.md` §20. ADR 0213.

**Dépend de.** V4-293, V4-274, V4-288 (conception).

**Ce qui a été fait** (31 décembre).
- `src/core/fonctions/employer.ts` : qui accepte de venir, le talent, la loyauté (0 à 100, les seuils du §11.7), ce qui fait réclamer, partir ou voler, l'arrêt de travail, l'apprentissage. L'argent reste celui de `compteDeSaison`. Une équipe de PNJ se déduit en rejouant ses deux dernières années par la même règle (`equipeDUnPnj`) : elle perd des bras, et en retrouve.
- En jeu : `services/emploi.ts`, une phrase fermée, et la carte **« Tes gens »** du volet « Ta réputation ». « J'embauche Mira à la saison » est un emploi ; « J'engage Mira » reste une journée à gages (V4-97). La même personne n'est jamais payée deux fois.
- Il faut une échoppe à soi, ici, qui ne soit pas louée : six établis chacune. Là où la loi décide, il faut le droit de commercer, et être reçu dans le métier s'il est fermé.
- La vie des gens (V4-274) les atteint : qui meurt, part ou va en prison ne vient plus ; être embauché ou renvoyé pèse sur leur vie. Leur attitude envers le personnage compte.
- Chaque départ dit sa cause : gages impayés, gages trop bas, travail trop dur, plus d'établi, maladie, meilleure place, et ce que la vie leur a fait.
- Mesuré sur 200 équipes de six, dans une ville modeste : au gage d'usage, un départ tous les trois ans et 309 po nets par saison ; mal payée, six départs et demi par an, dont deux avec la caisse, et moins de gain ; choyée, presque aucun départ, et 70 po. Une saison d'équipe prend 0,03 ms.

**Un compte de V4-293 corrigé.** Ce que retient qui emploie paie d'abord l'outil et la matière, la moitié : sans cela, une échoppe se remboursait en moins d'un an.

**Choix maison.** Les seuils et les poids de la loyauté ; trois saisons mal payées font partir, quoi qu'on pense de qui emploie ; un tiers des gens dans la gêne vole, sauf ligne rouge écrite ; un an pour savoir le métier, trois de plus pour y exceller, auprès de quelqu'un de meilleur ; un arrêt coûte trois dixièmes de la saison.

**Contenus durs.** Le personnage n'embauche ni enfant, ni personne tenue par quelqu'un : elle le dit en une phrase sobre, à tous les réglages. Louer ou posséder quelqu'un n'est pas offert au personnage ; c'est un choix de l'auteur s'il en veut.

**Limites, portées par d'autres tickets.** Les gardes et les domestiques restent des gages à la journée (V4-97) ; confier un bien à quelqu'un vient avec V4-297. Produire et vendre vient avec V4-295. Pas encore joué dans une vraie partie.
