# ☐ V4-223 — Le banc de cohérence : toutes les couches ensemble, sur vingt graines, et la chaîne des causes · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Le banc passe sur l'histoire actuelle, ou ses écarts sont listés avec le ticket qui les reprend.
- [ ] La chaîne des causes d'une ruine remonte au moins jusqu'à sa cause et à la cause de sa cause (test).
- [ ] Le banc tient en moins d'une minute sur un portable ordinaire.

**Dépend de.** Rien (il lit ce qui existe).

**Ce qui a été fait** (à remplir à la clôture).
