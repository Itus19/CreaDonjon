# ☑ V4-223 — Le banc de cohérence : toutes les couches ensemble, sur vingt graines, et la chaîne des causes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Chaque couche de l'histoire a ses tests et ses cibles de réglage (`specs/histoire-du-monde.md` §12.8), mais rien ne vérifie qu'ensemble elles restent plausibles, et chaque thème qui s'ajoute (07, 08, 09, 11) peut en déranger un autre sans qu'on le voie. Une fois le ticket fait, un banc dit en une commande si le monde reste cohérent, et pour tout fait, d'où il vient.

**À faire.**
- **`npm run apercu:coherence`** : l'histoire complète sur Anteau et sur vingt graines du monde d'essai, puis une liste de vérifications, chacune avec un seuil : population conservée par les migrations, chaque événement a une cause, aucune famine dans une ville qui a des voisines pleines et des liens ouverts, une guerre fait des morts, aucune ville ne s'enrichit en guerre perdue sans cause, la part de ruines par région, les fréquences du §12.8, le temps de chaque couche (§12.9).
- **La chaîne des causes** : `chaineDesCauses(journal, id)`, pure, qui remonte un événement jusqu'à trois causes (« la ville est désertée ← la famine ← la sécheresse et la route coupée par la guerre ← la guerre de succession »). Elle sert au banc, aux tests des autres tickets, et plus tard à la page MJ d'un événement.
- Le banc tourne à la main et en test léger (une graine) ; jamais contre la base (`docs/QUOTAS.md`).
- Chaque ticket des thèmes 07, 08, 09 et 11 ajoute ses vérifications au banc.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §12.8, §12.9 et §13.9.

*La chaîne des causes d'abord.* `chaineDesCauses(journal, id, profondeur = 3)` dans `sim/journal.ts` : elle suit `cause.because` d'événement en événement et rend un arbre plat (identifiant, genre, année, profondeur). Elle lit un index `Map` construit une fois par l'appelant, hors du pas annuel. Un identifiant absent du journal (un événement tombé au tamis) arrête la branche sans erreur.

*Le banc.* `scripts/apercu-coherence.ts`, sur le modèle de `apercu:histoire` : Anteau (si l'export est là) et vingt graines du monde d'essai, 2 000 ans. Une vérification est un objet `{ cle, libelle, mesure(simulation), min?, max? }` dans une liste par thème (`sim/coherence/`) : chaque ticket des thèmes 07, 08, 09 et 11 y ajoute les siennes, sans toucher au script. La sortie : une ligne par vérification, la valeur, la fourchette, et « écart » le cas échéant ; un code de sortie non nul s'il y a un écart.

*Les vérifications de départ.* Celles du ticket, plus les lignes du §12.8 ; les cibles du §13.9 arrivent avec leur ticket. « Chaque événement a une cause » : la part des événements sans `cause`, par genre, avec la liste fermée des genres qui ont le droit de ne pas en avoir (une fondation du plan, un tirage du climat).

*Le temps.* Une minute au plus pour le banc entier. Si les vingt graines ne tiennent pas, passer à dix graines à 2 000 ans et dix à 300 ans, et le dire. Le test léger (une graine, 300 ans) entre dans `npm run test:core`. Jamais contre la base.

*Pièges.* Le banc mesure, il ne corrige pas : un écart se note dans ce ticket avec le ticket qui le reprend, on ne retouche pas une couche ici. Les fourchettes sont celles des specs, jamais resserrées pour faire passer le banc.

*Migration.* Aucune.

**Sous-tâches Haiku** : lancer le banc et résumer les écarts.

**Critères d'acceptation**
- [x] Le banc passe sur l'histoire actuelle, ou ses écarts sont listés avec le ticket qui les reprend.
- [x] La chaîne des causes d'une ruine remonte au moins jusqu'à sa cause et à la cause de sa cause (test).
- [x] Le banc tient en moins d'une minute sur un portable ordinaire (6 à 7 s dans le conteneur de Claude ; à confirmer sur le portable, ligne en fin de backlog).

**Dépend de.** Rien (il lit ce qui existe).

**Ce qui a été fait** (21 décembre).
- `chaineDesCauses(index, id, profondeur = 3)` et `indexDuJournal(journal)` dans `sim/journal.ts`, pures : l'événement d'abord (profondeur 0), chaque cause après celle qu'elle explique ; un identifiant absent arrête sa branche.
- Les causes qui manquaient pour que la chaîne serve : la paix (`war_end`) a pour cause sa guerre, à l'écriture ; les ruines et les exodes sont reliés, après la simulation, au fléau dont le moteur notait déjà le genre (`relierLesCauses` : la famine, l'épidémie, la catastrophe de la ville ou de la région, la guerre de son État ; une ville vidée par la convergence a pour cause le plan, `limite`). Aucun tirage, aucune constante ni aucun comportement de couche ne change.
- Le banc : `src/core/worldgen/history/sim/coherence/` (`banc.ts` : `passer`, le relevé année par année, `evaluer` ; `histoire.ts` : les vérifications du thème ; `index.ts` : la liste par thème, où les thèmes 07, 08, 09 et 11 ajoutent la leur) et `npm run apercu:coherence -- [carte.json] [graines] [années]`. Deux ajouts au modèle des lignes directrices : une mesure rend un compte sur un total (`{ compte, total }`), pour agréger les vingt graines par Σ compte / Σ total (ou par le pire monde, `agregat: "max"`, pour le garde-fou de la pire chute) ; `court` et `long` donnent les fourchettes « 300 ans » et « 2 000 ans » du §12.8. Une vérification `invariant` (migrations, causes introuvables) est exigée par le test léger.
- Les racines sans cause admises, liste fermée : sécheresse, tempête, séisme, éruption, sauterelles, âge du climat, fin de règne, fondations de la première année, guerres de la carte.
- Le test léger (`coherence/banc.test.ts`, une graine, 300 ans) et les tests de la chaîne (`sim/causes.test.ts`) entrent dans `npm run test:core`.

**Écarts du premier passage**, chacun repris par un ticket : les faits politiques sans cause (`state_birth`, `state_fall`, `uprising`, `capital_moved`, `state_religion`, `schism`) → V4-231 ; les fourchettes du §12.8 (famines longues, temps en guerre, changements de maître, villes mêlées, et plusieurs lignes du monde d'essai à cinq villes), les famines près de greniers pleins, les guerres sans morts, les villes enrichies en guerre perdue, l'absence de ruines nées d'un fléau → V4-232 ; le budget du §12.9 dans le conteneur → V4-233.
