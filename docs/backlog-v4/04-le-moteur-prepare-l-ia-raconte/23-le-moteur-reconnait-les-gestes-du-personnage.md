# ☑ V4-23 — Le moteur reconnaît les gestes du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce qu'un geste change au ressenti d'un présent (`npc_feelings`, V3.2-157), les hauts faits (`pc_deed`, V3.2-166) et le surnom (`pc_title`, V3.2-170) sont aujourd'hui nommés par le récit. Une fois le ticket fait, le moteur les lit sur la phrase et sur le résultat du tour.

**À faire.**
- Dans `src/core`, tests d'abord : un lexique des gestes (rendre, donner, aider, soigner, insulter, menacer, voler, duper, épargner, libérer, profaner…) rattaché aux axes de relation et à la liste fermée des hauts faits, sur le modèle de `INTENT_VERBS_FR`.
- L'ampleur vient du résultat : un vol réussi sans témoin ne change le ressenti de personne ; un jet d'Intimidation réussi pèse plus qu'un raté.
- Le surnom : une table par nature de haut fait, tirée à graine fixe quand la renommée passe le seuil.
- Un geste que le lexique ne lit pas ne change rien. C'est assumé : mieux vaut un geste ignoré qu'un geste inventé.
- Sert les deux rôles (ADR 0148, point 8).

**Sous-tâches Haiku** : recenser les verbes de geste déjà présents dans `src/i18n/fr.ts`.

**Critères d'acceptation**
- [x] « je lui rends sa bourse » puis « je l'insulte » : chacun pose sa cause dans « Ce qui a changé son attitude », sans modèle (tests).
- [x] Un absent n'a rien vu (test).
- [x] « Annuler ce tour » retire la cause, comme aujourd'hui.

**Dépend de.** V4-17.

**Ce qui a été fait** (27 décembre 2026).
- **Dix-neuf gestes** (`src/i18n/gestesFr.ts`) lus dans `src/core/psyche/gestesDuTour.ts`, tests d'abord : rendre, offrir, faire l'aumône, aider, soigner, protéger, épargner, libérer, s'excuser, complimenter, insulter, humilier, gifler, menacer, voler, tromper, escroquer, trahir, profaner. Une négation, une hypothèse, une question, une parole citée ou un geste d'autrui ne se lisent pas ; un « lui » reprend la dernière personne nommée, sinon la seule présente. Sans destinataire sûr, rien ne se passe.
- **Le résultat décide** : une menace, un vol, un mensonge, une escroquerie ou un soin attendent leur jet, encaissé ou sans dé. Un vol réussi ne change le ressenti de personne ; raté, la victime le sait et c'est un haut fait. Un don compte si l'objet a vraiment changé de main, des soins si des points de vie sont vraiment rendus, une vie épargnée si la personne est vraiment vaincue.
- **Le même bienfait redit ne compte qu'une fois** ; annulé, il peut compter de nouveau.
- **Branchement** : `src/server/services/gestesDuTour.ts`, dans la boucle du tour, donc avant le récit et pour les jets encaissés aussi. Le souvenir et le haut fait sont liés à l'événement du tour : « Annuler ce tour » les défait.
- **Le surnom** : une table épicène par nature de haut fait (`src/i18n/surnomsFr.ts`), tirée à graine fixe quand la rumeur passe le seuil (`surnomDeLaVille`). Le fil le dit : « Par ici, on t'appelle désormais… ».
- **Les deux rôles** : `npc_feelings`, `pc_deed` et `pc_title` sortent du schéma, de la consigne et du contexte du rôle complet.
- **Lexique** : « dérober », « chaparder », « lui voler » demandent un Escamotage ; « duper », « escroquer », « arnaquer » une Tromperie.
- Vérifié : tests du noyau et du câblage ; sur la base réelle, rendre puis insulter posent deux causes dans le volet, et l'annulation du tour les retire. Pas encore lu raconté par un modèle.
- **Limites** : seule la personne visée retient un ressenti direct ; les autres présents en retiennent le haut fait, donc le jugent par la réputation. Une escroquerie réussie ne laisse aucune trace, même si la victime comprend plus tard.
