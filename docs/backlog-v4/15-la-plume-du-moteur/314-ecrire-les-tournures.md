# ☐ V4-314 — Écrire les tournures, lot par lot, jusqu'à tenir trois cents heures · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §14 · ADR 0198.

**Objectif.** Une grammaire sans tournures ne raconte rien. Une fois le ticket fait, chaque situation du compteur (V4-312) a assez de tournures, dans chaque registre, pour que le banc de lecture tienne la cible de répétition sur trois cents heures. C'est le travail d'écriture : il se fait pendant le développement, pas sur le poste de la personne qui joue.

**À faire.**
- Un lot par PR, dans l'ordre : la scène et ses touches sensibles ; les jets et les gestes ; le combat ; les répliques par manière de parler ; le voyage, le repos et le temps long ; le commerce et la fabrication ; les rappels (V4-311).
- Chaque lot part de la liste des situations pauvres du compteur et se termine par un passage du banc : les chiffres avant et après vont dans le ticket.
- Le ton suit les lignes directrices de V4-302 et le réglage « Récit » de l'auteur. L'auteur relit la page de lecture de V4-312 à chaque lot et peut refuser un ton.
- Aucune tournure n'ajoute un fait. Le vérificateur de V4-312 passe avant chaque fusion.
- Les tournures restent enrichissables : un fichier par famille dans `src/i18n/plume/`, et une note dans la spec sur la façon d'en ajouter.

**Sous-tâches Haiku** : lancer le compteur et le banc avant et après chaque lot.

**Critères d'acceptation**
- [x] Aucune situation du compteur sous les seuils de la spec §12 (12 textes distincts, 40 pour les situations fréquentes).
- [x] Le banc de lecture tient la cible de répétition sur trois cents heures.
- [ ] Chaque lot a été relu par l'auteur sur la page de lecture.

**Dépend de.** V4-312 ; chaque lot attend la brique qu'il nourrit (V4-307, 313, 315).

## Ce qui a été fait

### Lot 1 — la scène (30 décembre 2026)

665 tournures ajoutées à `src/i18n/plume/sceneFr.ts` : 63 lots complétés (toujours **à la fin** du lot, pour que les identifiants `lot:rang` déjà mémorisés restent justes) et 12 lots neufs, qui disent le même geste selon l'heure (`geste-aube`, `geste-air-soir`…). Les situations nées de V4-306 (l'arrivée et son heure, le compte des gens et un geste, la venue et un geste) sont complétées aussi. Aucune tournure ne nomme un objet, un bruit ou une odeur que le moteur n'a pas décidé, ni une cause (« mais », « car ») ; le vérificateur passe. Le test doré de la scène a été relevé, comme son en-tête le prévoit.

Banc de lecture (`npm run plume:banc`, 12 000 tours, soit 300 heures), sur master après V4-306 :

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Moules de phrase | 1 478 | 2 152 | |
| Situations sous leur cible | 289 sur 291 | 225 sur 303 | 0 |
| Situation fréquente la plus pauvre | 6 moules | 40 moules | 40 |
| Phrase relue à moins de 20 tours | 451 sur 19 824 | 160 sur 20 132 | jamais |
| Phrase relue au mot près en dix heures | 20,2 % | 9,7 % | moins de 5 % |
| Même moule relu en dix heures | 76 à 78 % | 65 à 70 % | |
| Temps d'un tour | 0,12 ms | 0,11 ms | moins de 5 ms |

### Lot 1, suite — là où l'on relit encore (30 décembre 2026)

Mesure faite phrase par phrase sur la partie d'essai : après le lot 1, les relectures au mot près venaient du décor d'un lieu où l'on revient (238), des départs et des venues d'une seule personne (232 et 214), des images toutes faites d'une touche sensible (pénombre, fumée : 219), du temps passé (107) et du salut courant (61). 201 tournures de plus, toujours en fin de lot : le décor, un départ et une venue passent à 40 moules, le temps passé à 30, la touche à 9 (six moules de plus qui combinent un nom et un verbe du champ, ce qui ramène les images toutes faites d'un tiers à un neuvième des touches), la lumière et le compte des gens à une vingtaine ; six sortes de répliques du niveau courant ont un second lot de six (`saluer:courant:2`…), dans l'ordre que le test exige.

| Mesure | Après le lot 1 | Après la suite | Cible |
|---|---|---|---|
| Moules de phrase | 2 152 | 2 383 | |
| Phrase relue à moins de 20 tours | 160 sur 20 132 | 72 sur 20 132 | jamais |
| Phrase relue au mot près en dix heures | 9,7 % | 4,8 % | moins de 5 % |
| Même moule relu en dix heures | 65 à 70 % | 59 à 63 % | |

La cible des dix heures est tenue **sur la partie d'essai du banc** (une seule graine, la 7) : une autre partie, un autre climat ou un lieu où l'on reste plus longtemps donneront un autre chiffre.

**Ce qui reste.** 280 situations sur 366 sont encore sous leurs 12 moules, presque toutes des répliques (par niveau de langue et par manière de parler) : c'est le lot 2. Restent aussi 72 phrases relues à moins de vingt tours, que l'écriture seule ne supprimera pas : un temps qui dure ou une lumière qui ne change pas se redisent, et c'est au moteur de les taire (plan du récit, V4-306).

### Lot 2, première moitié — les répliques par niveau de langue (30 décembre 2026)

348 répliques de plus dans `src/i18n/plume/niveauxFr.ts` : chaque sorte de réplique reçoit, à chacun des quatre niveaux (populaire, courant, soigné, soutenu), un second lot de six (`sorte:niveau:2`), dans l'ordre que le test exige (deux qui tutoient, deux qui vouvoient, deux sans adresse). Six de ces lots étaient déjà partis avec la suite du lot 1. Aucune réplique n'ajoute un fait ni ne laisse entendre un mensonge ; aucune n'est accordée en genre.

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Situations sous leur cible | 280 sur 366 | 158 sur 366 | 0 |
| Phrase relue au mot près en dix heures | 4,8 % | 4,7 % | moins de 5 % |

**Ce qui reste.** Les 158 situations pauvres sont les répliques par manière de parler (3 moules pour 12) et les croisements d'un niveau et d'une manière (2 moules) : seconde moitié du lot 2.

### Lot 2, seconde moitié — les répliques par manière de parler (30 décembre 2026)

720 répliques de plus dans `src/i18n/plume/repliquesFr.ts` : neuf par sorte de réplique et par manière (brève, familière, bavarde, posée, hésitante), en fin de lot, ce qui porte chaque lot de 3 à 12. La manière familière tutoie ou ne s'adresse à personne, les autres ne tutoient jamais ; aucune n'est accordée en genre. Le test doré des répliques a été relevé.

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Moules de phrase | 2 479 | 2 732 | |
| Situations sous leur cible | 158 sur 366 | 79 sur 376 | 0 |
| Phrase relue à moins de 20 tours | 71 sur 20 132 | 70 sur 20 132 | jamais |
| Phrase relue au mot près en dix heures | 4,7 % | 4,5 % | moins de 5 % |

**Ce qui reste.** 79 situations sous leurs 12 moules, que la partie d'essai ne lit presque jamais : les croisements d'un niveau de langue et d'une manière (2 moules), l'attitude montrée d'un mot (3), et des situations nées d'autres tickets pendant ce lot (`geste.deux`, `revoir.saison`). Lots suivants, dans l'ordre du ticket : les jets et les gestes, le combat (V4-313), le voyage et le temps long (V4-315), le commerce, les rappels (V4-311) ; chacun attend la brique qu'il nourrit.

### Lot 3 — la première vue et l'attitude (30 décembre 2026)

390 tournures de plus : dans `premiereVueFr.ts`, la sorte d'une créature (huit de plus pour chacune des quatorze sortes, vraies de toute la sorte), sa taille par comparaison, ce que son corps laisse deviner, la sorte d'un lieu (huit de plus pour chacun des onze), la place qu'il y a, le lieu revu à une autre saison, ce qui a changé chez une personne revue ; dans `repliquesFr.ts`, l'attitude montrée d'un mot (neuf de plus par ton) ; dans `sceneFr.ts`, deux gestes à la suite. Règles tenues : `{nom}` sans genre ni préposition qui s'élide, ni vêtement, ni bruit, ni lumière, ni jugement.

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Situations de la scène et des répliques sous leur cible | 79 sur 376 | 0 sur 376 | 0 |
| Phrase relue au mot près en dix heures | 4,5 % | 4,4 % | moins de 5 % |

Ces situations ne sont presque jamais jouées par la partie d'essai (aucune lecture) : le banc dit qu'elles ont leurs douze moules, pas comment elles se lisent en partie.

**Ce qui reste.** Le combat a son propre compteur (`npm run plume:banc -- toutes`, second tableau) : 115 situations sur 122 sous leur cible (blessure, coup porté ou reçu, état, garde…). C'est le lot 4. Viendront ensuite le voyage et le temps long (V4-315), le commerce, les rappels (V4-311), quand leurs briques seront là.

### Lot 4 — le combat (30 décembre 2026)

515 tournures de plus dans `src/i18n/plume/combatFr.ts`, en fin de lot : la parade, le coup critique et le coup raté du tout au tout, ce que fait le coup, la gravité et la façon d'encaisser, tomber, mourir, fuir, se rendre, tenir, se relever, approcher, les dix états (pour une créature et pour le personnage), la sauvegarde contre un sort, le soin, les coups groupés, la fin du combat. Règles tenues : rien de chiffré, aucune partie du corps, une chute n'est pas une mort, pas de sang hors du réglage cru, les trois personnes du récit.

| Mesure (second tableau de `npm run plume:banc -- toutes`) | Avant | Après | Cible |
|---|---|---|---|
| Situations du combat sous leur cible | 115 sur 122 | 38 sur 122 | 0 |

**Deux leçons de ce lot.**
- Les 38 situations qui restent sont le coup porté ou reçu selon sa marge. Un test (`combat.test.ts`) veut qu'un coup manqué de peu et un coup manqué de loin n'aient que trois tournures en commun : on ne les enrichit donc pas par les tournures sans marge, il faut en écrire pour chaque marge. À faire dans un lot à part.
- Une tournure ajoutée peut casser un test loin d'elle : le lot 3 avait ajouté à la vue en gris une phrase sans le mot « gris », qu'un test de `presentsDuTour` attend (corrigé ici), et le lot 2 une entrée en matière qu'un test de conversation n'attendait pas (assoupli par V4-311). Avant chaque fusion d'un lot : `npx vitest related <fichiers changés> --run --project unit`, et non les seuls tests de la plume.

**Ce qui reste.** Le coup selon sa marge (38 situations), et quatre situations nées de V4-311 (`rappel.personne`, `rappel.lieu`, `premiere.neige`, `premiere.mort`).

### Lot 5 — le coup selon sa marge (30 décembre 2026)

240 tournures de plus dans `src/i18n/plume/combatFr.ts`, écrites pour chaque marge (de justesse, net, haut la main ; de peu, net, de loin), jamais dans les lots sans marge : le coup du personnage porté ou manqué, le coup reçu ou évité, le coup manqué entre deux créatures, et la façon dont un coup passe une garde entre deux créatures.

| Situation (moules) | Avant | Après | Cible |
|---|---|---|---|
| Coup du personnage, porté ou manqué, par marge | 9 | 25 | 40 |
| Coup reçu ou évité par le personnage, par marge | 9 | 25 | 40 |
| Coup qui passe la garde entre deux créatures (la plus relue) | 12 | 37 | 40 |
| Situations du combat sous leur cible | 38 sur 122 | 37 sur 122 | 0 |

Le compte des situations bouge peu parce que la cible du combat est de 40 moules : chaque situation a gagné seize moules sans l'atteindre encore.

**Ce qui reste pour le combat.** Quinze moules par marge pour atteindre 40 ; le coup critique et le coup raté du tout au tout (12 sur 40) ; le tir et le sort (7 sur 40) ; le coup manqué « net » entre deux créatures, qui n'a pas de lot à lui (5 moules) ; les situations sans marge (3 moules), que le test ne laisse pas enrichir : au moteur de toujours donner une marge.

### Lot 6 — la scène aux registres âpre et soutenu (30 décembre 2026)

Signalé par V4-308 : les deux registres relisaient plus que le sobre. 363 tournures de plus dans `src/i18n/plume/registres/sceneFr.ts`, en fin de lot, sur onze lots : l'arrivée, le départ et la venue d'une personne, le décor, la lumière faible, puis le temps qui passe, le lieu vide, le noir, la nuit et les présences.

| Phrase relue au mot près en dix heures (300 heures, graine 7) | Avant | Après | Cible |
|---|---|---|---|
| Sobre | 3,9 % | 3,9 % | 5 % |
| Âpre | 5,6 % | 4,4 % | 5 % |
| Soutenu | 7,1 % | 5,7 % | 5 % |

Le soutenu reste au-dessus de la cible. Les plus relus y sont encore la lumière faible, le décor, l'arrivée, le départ et la venue d'une personne, et la nuit. `npm run plume:banc` ne mesure que l'âpre : le chiffre du soutenu vient d'un script jetable.

### Relecture de l'auteur, 31 décembre 2026 — la blessure imprécise

L'auteur a relevé « L'attaque du loup atteint son but et entame un peu » : entame un peu quoi ? Dix-huit fins de phrase de blessure attendaient un complément ou ne nommaient pas leur effet (« entame », « se fait sentir », « porte », « compte », « coûte cher »). Elles sont remplacées, à la même place dans leur lot, par des fins complètes (« laisse une blessure légère », « laisse une douleur sourde »). Les registres âpre et soutenu n'avaient qu'une ou deux fins par gravité, relues sans cesse : 42 de plus. La règle est ajoutée en tête de `combatFr.ts`. Dire qui est blessé et si le coup tranche, perce ou écrase demande une case que le moteur ne donne pas : ticket V4-386.

### Lot 7 — tout le reste du compteur (1er janvier 2027)

740 tournures de plus, toujours en fin de lot (un lot neuf : le coup manqué « net » entre deux créatures, `coup-rate-net`).

- **Le combat**, 586 : chaque marge du coup donné, reçu, évité et entre deux créatures ; le coup parfait, la maladresse, la parade ; le tir et le sort, qui n'avaient que trois ou quatre phrases à eux ; le bouclier, l'armure, l'abri.
- **La scène**, 53 : le corps d'un mort (connu ou non, récent ou ancien, avec ou sans sa plaie), le rappel d'un lieu et d'une personne, la première neige et la première mort.
- **Le ton soutenu**, 101 : la lumière faible et le noir, les moments du jour, le temps qui passe, les gestes, le lieu vide.

**Dans le moteur.** Un coup contre une défense que la table ne connaît pas n'avait pas de marge : la plume n'avait alors que trois phrases. Il se dit maintenant « net », ni de justesse ni de loin (`situationDuCoup`). Un coup touché ou manqué a donc toujours sa marge, et le compteur ne compte plus la situation sans marge, qui n'existe pas en jeu : il prend la marge la plus pauvre.

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Situations de la scène sous leur cible | 22 sur 620 | 0 sur 620 | 0 |
| Situations du combat sous leur cible | 103 sur 356 | 0 sur 357 | 0 |
| Phrase relue à moins de 20 tours | 0 | 0 | jamais |

Le banc mesure maintenant les trois tons, sur deux parties. Relevé sur quatre parties de trois cents heures (graines 7, 11, 23, 42), phrases relues au mot près en dix heures, pour une cible de 5 % :

| Ton | Avant | Après |
|---|---|---|
| Sobre | non mesuré | 3,6 à 4,1 % |
| Âpre | 4,2 % (une partie) | 3,8 à 4,2 % |
| Soutenu | 4,7 à 5,3 % | 4,3 à 4,7 % |

**Ce qui reste.** La relecture de l'auteur, qui peut refuser un ton. Au soutenu, une tranche de cent heures dépasse encore un peu la cible sur une des quatre parties (5,4 %), quand la moyenne la tient. Le combat ne se mesure que sur des combats contre des loups, à l'arme : le tir et le sort ont leurs quarante moules, mais aucun combat d'essai ne les joue.

**Relecture de l'auteur** : à faire sur la page de lecture, lots 1 à 7.

**À enrichir après V4-386.** Les lots `blesse-<slashing|piercing|bludgeoning>-<gravité>` ont six textes chacun (trois dans les registres) : en viser douze. Chacun écrit sa cible, `{lui:cible}` ou `{cod:cible}`, et reste dans les mots de son type (test `combat.test.ts`).

**À enrichir après V4-390.** Les lots à `{plaie}` et `{atteinte}` (`blesse-ou…`, `abat-plaie…`, `allie-tombe-plaie…`, `pc-tombe-plaie…`, `mort-plaie…`, `vue-corps…`, `vue-mort-sans-nom…`) ont deux à six textes : en viser douze. Les mots des plaies sont dans `violenceFr.ts`, un par zone et par arme : une deuxième façon de dire chacune éviterait la redite. Une tournure n'y écrit jamais la zone elle-même.
