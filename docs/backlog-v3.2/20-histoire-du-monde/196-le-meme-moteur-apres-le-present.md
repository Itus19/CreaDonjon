# ☑ V3.2-196 — Le même moteur après le présent : pendant l'absence et à chaque année de jeu · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option 2, choisie par l'auteur le 7 décembre. Après le présent, `guerresApres.ts` refait une petite simulation à part, et en cours de partie le monde ne vit plus à l'échelle des années.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Le pas annuel, sans convergence, depuis l'état gardé dans `generated_world`.
- Absence (ADR 0135) : remplace `guerresApres.ts` et la partie « villes » de `soloAnnees.ts` ; `apres.ts` reste.
- En partie : quand l'horloge de la scène franchit une année, un an passe pour le monde ; écriture en une fois (frise, monde généré, villes connues).
- Public quand le personnage peut l'avoir appris, MJ sinon.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §8.

- **L'instantané.** `zSimSnapshot` (Zod, champ `__v`) sérialise `WorldSimState` tel quel (§12.2), dans `generated_world`. Le mesurer sur Anteau et le noter dans `docs/QUOTAS.md` (cible : moins de 200 Ko ; les tableaux de nombres arrondis à trois chiffres utiles). Une partie créée avant ce ticket n'a pas d'instantané : on le reconstruit en rejouant l'histoire depuis la graine (principe 3), une fois, dans le navigateur.
- **Une seule fonction** : `avancerDUnAn(instantané, monde, année)` rend le nouvel instantané et les événements de l'année. C'est le même pas que l'histoire, convergence coupée. L'absence de dix ans l'appelle dix fois.
- **Quelle année ?** Quand l'horloge de la scène passe de l'année `Y` à `Y + 1`, on simule **l'année `Y`**, celle qui vient de finir. Pendant l'année en cours, le monde lointain n'a donc pas encore bougé ; seule la ville où est le personnage est à jour (V3.2-201).
- **Une seule fois** : l'instantané porte `derniereAnnee`. L'action serveur relit cette valeur dans la transaction et ne fait rien si l'année est déjà passée ; deux onglets ou un double envoi ne font pas passer deux ans.
- **Où il tourne** : un an tient en moins de 5 ms, donc dans la route du tour (ADR 0109 l'interdit seulement pour les longues simulations) ; une absence de plus de vingt ans se calcule dans le navigateur (V3.2-197), puis s'écrit en une fois.
- **L'écriture** : une transaction (instantané, entrées de frise, résumé des villes touchées, segments « Histoire » des pages **déjà nées** seulement). Dire le nombre de requêtes dans `docs/QUOTAS.md`.
- **Qui le sait.** Chaque événement d'après le présent reçoit sa visibilité par une fonction pure : public si le personnage peut l'avoir appris (il touche l'État où il se trouve, une ville qu'il connaît à moins de trois liens, ou il vaut 8 et plus en importance : une guerre, un avènement, une chute), réservé au MJ sinon. Un événement public passe au récit comme une nouvelle qui arrive, pas comme un fait su à l'instant.
- **Ce qui est remplacé** : `guerresApres.ts` et la partie « villes » de `soloAnnees.ts` sont supprimés, pas doublés ; `apres.ts` (règnes) reste et lit les États de l'instantané. Les tests de ces fichiers sont repris un à un sur le nouveau pas (on ne remplace pas un test par un plus faible).
- **Le wiki l'emporte** : si le MJ a modifié à la main une ville ou un État (population, maître), le pas part de la valeur du wiki, pas de celle de l'instantané.

*Tests.* Ceux du ticket, plus : `avancerDUnAn` appliqué à l'instantané du présent donne la même année que si l'histoire avait continué un an de plus sans convergence ; sérialiser puis relire l'instantané ne change pas le résultat de l'année suivante ; la visibilité d'une guerre lointaine et mineure est `gm`.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Une absence de dix ans produit des catastrophes, des migrations et des guerres avec effets (test).
- [x] Franchir une année de jeu fait passer un an au monde, une seule fois (test).
- [x] Le pas d'un an tient en quelques millisecondes (mesure).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).

*PR 1 sur 3 (7 décembre), le noyau* : `avancerDUnAn(instantané, monde, année)` et `avancerDesAnnees(instantané, monde, n)` (`sim/pas.ts`) rejouent le pas de l'histoire, convergence coupée, avec des tableaux de travail recalculés depuis l'état ; appliqué à l'état du présent, un an donne exactement ce que l'histoire aurait fait en continuant (test). `versInstantane` et `depuisInstantane` (`sim/instantane.ts`, `zSimSnapshot`) écrivent et relisent l'état. `visibiliteApres` (`sim/journal.ts`) dit qui sait un événement d'après le présent. Mesures dans `docs/QUOTAS.md` : le pas lui-même prend 1 à 5 ms par an sur Anteau, mais un appel coûte ≈ 27 ms avec la mise en route. Écarts : l'instantané fait ≈ 310 ko en clair, au-dessus de la cible de 200 ko, et sera gardé compressé (≈ 70 ko) ; il repart d'une mémoire des fléaux vide et ne garde que le dernier maître de chaque ville, la dernière capitale de chaque État et le dernier siècle du climat (le résumé garde le reste). Reste : PR 2, l'absence (remplace `guerresApres.ts` et la partie « villes » de `soloAnnees.ts`) et l'instantané gardé dans le monde ; PR 3, l'année de jeu qui passe une seule fois.

*PR 2 sur 3 (7 décembre), l'absence* : `vivreLAbsence` (`history/absence.ts`) fait vivre au monde les années d'une absence par le pas de l'histoire, depuis l'instantané, avec la graine de la partie (deux parties du même monde divergent). Elle rend le nouvel instantané, les entrées de frise (tamis, ≈ 3 par an ; publiques si le personnage a pu les apprendre, MJ sinon), le monde généré à jour (maîtres, populations, capitales, fin des guerres de la carte, revalidé) et ce que l'ouverture raconte (seules les guerres et les conquêtes publiques). `guerresApres.ts` est supprimé ; ses tests sont repris dans `absence.test.ts` (déterminisme, guerre de la carte finie une seule fois, monde valide, populations). Le wiki l'emporte : la population de la page d'une ville et l'État de la carte dont elle fait partie remplacent ceux de l'instantané (`appliquerLeWiki`). L'instantané est gardé compressé (gzip, base64) dans `generated_world.simulation`, posé à l'import par le navigateur (`azgaarFileToWorldExportAvecInstantane`). Après le présent, une guerre de la carte qui durait encore finit comme les autres (`guerres.ts`) ; la population de la carte reste dans `mapPopulation`, que la capacité des villes lit toujours. Écarts : un monde créé avant ce ticket n'a pas d'instantané, et ses absences ne font passer que les règnes (la reconstruction dans le navigateur viendra avec V3.2-197) ; une ville tenue par un État né hors de la carte devient libre dans le monde généré (la frise dit qui la tient) ; un État de la carte qui n'a plus aucune ville garde sa capitale ; la première année après le présent compte beaucoup d'exodes (≈ 55 sur Anteau), la population quittant la fenêtre de convergence.

*PR 3 sur 3 (7 décembre), l'année de jeu* : quand un tour fait passer un jour, `faireVivreLAnneeDeJeu` (`src/server/services/mondeApresLePresent.ts`) relit le calendrier ; si l'année a changé, le monde vit l'année qui vient de finir (et rattrape celles qui manqueraient). L'absence et l'année de jeu passent par le même chemin, `faireVivreLesAnnees` : le monde généré s'écrit d'abord, avec la version lue, donc deux onglets ou un double envoi ne font passer l'année qu'une fois (tests `mondeApresLePresent.test.ts`) ; puis la frise, les pages des villes déjà nées (population, présent, climat, État) et la section « Histoire » des pages déjà nées que les entrées nouvelles citent (`ajouterAuBlocHistoire`). Le résumé suit (`resumeApres`) : son présent (famines, épidémies, réfugiés, stabilité, climat), l'écart global du climat et les maîtres nouveaux des villes ; les rumeurs, les prix et la météo le lisent déjà. Les règnes passent aussi à chaque année de jeu (`successionsApres`). Écarts : un fléau fini juste avant les années vécues sort du présent (le journal ne couvre que ces années) ; « Annuler ce tour » ne défait pas une année du monde ; un monde sans état gardé ne bouge pas en cours de partie ; un événement public ne passe au récit que par les rumeurs du présent (V3.2-195), pas encore comme un fait de l'ouverture.
