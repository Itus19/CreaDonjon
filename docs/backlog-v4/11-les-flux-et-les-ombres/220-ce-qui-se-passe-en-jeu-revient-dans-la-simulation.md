# ☐ V4-220 — Ce qui se passe en jeu revient dans la simulation du monde · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le pas annuel en cours de partie (V3.2-196) et le rattrapage d'une ville (V3.2-201) repartent de l'instantané de l'histoire. Ce qui s'est passé en jeu n'y entre pas : le personnage tue un seigneur, brûle un grenier, ruine un marchand ou détruit une bande, et l'année suivante le monde l'ignore. De même, les agrégats du régime d'une ville (vie du monde) et la richesse et la stabilité de l'histoire sont deux mesures qui ne se parlent que dans un sens (V3.2-195). Une fois le ticket fait, le monde se souvient de ce que la partie a changé, et l'histoire qui suit en découle.

**À faire.**
- **Une liste fermée de « faits qui pèsent »**, écrits par le moteur au moment où ils arrivent (jamais par l'IA, règle 9) : mort ou fuite d'un souverain ou d'un notable (succession, V4-44), destruction de réserves ou d'une récolte, richesse qui entre ou sort d'une ville (un gros commerce, un vol, une rançon), une bande détruite ou grossie (V4-216), des captifs libérés (V4-219), l'issue d'une intrigue (déjà des deltas du régime), un fléau porté par le personnage (V4-94), un haut fait (V3.2-166).
- **Le passage** : ces faits s'accumulent dans la partie, puis s'appliquent à l'état de la simulation au prochain pas annuel ou au prochain rattrapage de la ville, à graine fixe ; ils entrent au journal avec leur cause (« le personnage »).
- **Une seule source par mesure** : pour chaque mesure partagée (richesse, stabilité, crime, emprise), dire laquelle fait foi et comment l'autre s'en déduit ; les deltas de la vie du monde remontent à l'histoire au pas suivant.
- Le format de l'instantané change peut-être (champ `__v`) ; **s'il faut une migration, s'arrêter et demander**.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.8 ; ADR 0182, points 3 et 4.

*Le format.* `zFaitQuiPese` dans le noyau : `{ id, genre, annee, saison, ville?, etat?, bande?, force, source }`, `genre` dans la liste fermée de huit (§13.8), `source` : `personnage` ou `vie_du_monde`. `id` stable : `genre:année:sujet`. `cumuler(liste, fait)` fusionne deux faits de même identifiant (les forces s'ajoutent) et borne la liste à deux cents, en laissant tomber les plus légers.

*Où gardent les faits en attente.* À côté de l'instantané, jamais dedans : réécrire tout l'instantané à chaque fait coûterait trop (`docs/QUOTAS.md`). Deux rangements sans SQL sont possibles : une clé à part du bloc `generated_world`, ou l'état JSON de la partie. Mesurer la taille de ce que chaque écriture renvoie, choisir le plus léger, et le noter dans `docs/SCHEMA.md`. **Si aucun des deux ne convient, s'arrêter et demander, avec le SQL complet.**

*Qui écrit un fait.* Le serveur, dans la même écriture que le tour qui le cause, par une fonction pure qui décide s'il passe le seuil : `faitDe(evenementDuTour, contexte)` rend un fait ou rien. Les seuils : §13.8. Jamais l'IA (règle 9) : un fait naît d'un résultat du moteur (une mort constatée, un incendie résolu, une vente conclue), pas d'une phrase du récit.

*L'étape `faits`.* `appliquerLesFaits(state, faits, monde, emit)` au début de `avancerDUnAn`, avant le climat : trie par identifiant, applique chaque fait selon la table du §13.8, émet un événement par fait appliqué (cause `personnage` ou `vie_du_monde`), rend la liste vide. Sa graine : `history:faits`, année (seule la succession en a besoin). Le rattrapage d'une ville appelle la même fonction avec un filtre : les faits locaux de cette ville seulement.

*L'héritage vivant.* `heritageDeLHistoire` devient une fonction exportée qui rend un écart (`RegimeValues`) au lieu de modifier l'équilibre ; `ecartDHeritage(avant, après)` est leur différence. Au pas annuel et au rattrapage, pour chaque ville qui a son bloc `regime`, l'équilibre reçoit cet écart, dans l'écriture qui met déjà à jour les pages des villes connues. `initialRegime` garde son résultat d'aujourd'hui, au chiffre près (test).

*Le choc de régime.* Quand un événement `week` ou une étape d'intrigue applique un delta (`applyRegimeEffect`), le serveur cumule le delta de l'année par ville et par agrégat ; au-dessus de 10 points, c'est un fait. Seules la prospérité et la stabilité remontent ; les cinq autres agrégats restent à la vie du monde.

*Pièges.* Un fait appliqué deux fois : la liste se vide dans la même écriture que l'instantané, et un test rejoue le pas pour le vérifier. Un fait sur une ville ruinée ou un État disparu entre-temps se jette, sans erreur. La richesse déplacée est bornée à ±20 % par an : un personnage très riche ne ruine pas une capitale d'un geste. La mort d'un souverain passe par la couche des règnes (et V4-44 quand il existe) : ne pas écrire une seconde succession.

*Tests en plus.* Les deux garanties du §13.8. Un choc de prospérité de −30 cumulé sur l'année baisse la richesse de 3 %.

*Banc.* Un pas avec un jeu de faits d'essai tient les mêmes vérifications qu'un pas sans fait.

*Budget.* L'étape `faits` sous 0,5 ms ; un an de jeu reste sous 5 ms.

*Migration.* Aucune prévue ; voir « Où gardent les faits en attente ».

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le personnage tue le souverain d'un État : au pas annuel suivant, une succession a lieu, avec sa cause au journal (test).
- [ ] Une ville dont le personnage a brûlé les greniers a une disette l'hiver suivant si la récolte est faible (test).
- [ ] Rejouer le même pas avec les mêmes faits donne le même monde (test).
- [ ] Une partie sans fait qui pèse donne le même monde qu'avant ce ticket (test).

**Dépend de.** V3.2-196 et V3.2-201 (faits). Avec V4-44, V4-216, V4-219.

**Ce qui a été fait** (à remplir à la clôture).
