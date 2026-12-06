# ☑ V3.2-80 — Ce que les PNJ savent du personnage · `L` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste les détails du corps (tatouage)**

Thème : [08-fiche-pnj](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Demande de l'auteur, 27 novembre : « les PNJ ne connaissent pas non plus mon équipement ou mes stats et peuvent de leur côté faire des jets pour découvrir les différentes choses de mon personnage… gérer, de manière invisible, ce que savent les PNJ de moi… un PNJ peut partager des infos sur moi à d'autres ou faire courir des rumeurs fausses. »

- Le miroir de V3.2-50 : une table (ou une extension de `entity_facet_discoveries`) des facettes du personnage joué connues de chaque PNJ, invisible à la personne qui joue. Les PNJ font leurs jets d'observation (moteur, V3.2-52) quand l'occasion se présente.
- La narration reçoit, dans la partie réservée au MJ (ADR 0117), ce que chaque PNJ présent sait du personnage, et le fait agir en conséquence.
- Transmission : un PNJ peut raconter ce qu'il sait à un autre (proposition structurée, validée par le moteur) ; une rumeur peut être fausse, et garde sa source et sa véracité.
- Le personnage aussi peut cacher (second retour de l'auteur, même jour) : un bandage sur un tatouage, une arme sous la cape. Le moteur en tire un DD de dissimulation, et seule une approche précise (fouiller, défaire le bandage) peut le découvrir. Même règle que pour les PNJ : un échec et une absence se disent pareil.
- Migration à prévoir : à concevoir dans un ADR avant de coder.

**Fait, 28 novembre (ADR 0122).** Table `npc_knowledge` (migration `20261128100000_savoir_des_pnj`, **à appliquer**), réservée au MJ. Noyau : `src/core/rules/npcKnowledge.ts` (ce qui se voit, partage, rumeur, ligne pour la narration). Service : `src/server/services/npcKnowledge.ts`.
- `observePcAtSight`, à chaque tour : les PNJ à fiche de la pièce retiennent ce que le personnage porte à découvert.
- `npc_check` avec `target: pc` (repérer, fouiller, jauger, soigner) : jet secret, sans verdict pour la personne qui joue ; sur une réussite, `learnFromNpcCheckOnPc` choisit ce que le PNJ apprend par `facetsRevealedByCheck` (le DD secret d'un objet caché vaut aussi pour le personnage).
- `npc_share` et `npc_rumour`, proposés par la narration : `shareNpcKnowledge`, `spreadRumour` (toujours fausse).
- `knowledgeSecrets` : la narration reçoit, dans `secrets-du-mj`, ce que chaque présent sait du personnage.

**Le geste de cacher, 28 novembre.** « je cache ma dague sous ma cape » : le jet de Discrétion ou d'Escamotage que le moteur lance déjà, réussi, cache l'objet nommé du sac ; son total devient le DD secret pour le trouver, comme l'action Se cacher de 2024 (`gesteDeDissimulation`, `src/core/rules/pcConcealment.ts` ; `applyPcConcealment`, `src/server/services/pcConcealment.ts`, avant que les PNJ regardent). « je sors la lettre » la remet en vue, sans jet. « dissimuler » propose un jet d'Escamotage.

**Reste :** les détails du corps sont traités par V3.2-81. « Annuler ce tour » ne retire pas ce qu'un PNJ a appris, comme pour les indices.

**Critères d'acceptation**
- [x] Un PNJ qui a réussi un jet de Perception sur le personnage sait qu'il porte une épée ; un autre ne le sait pas, tant que le premier ne le lui a pas dit (`src/server/services/npcKnowledge.test.ts`).
- [x] Une rumeur fausse circule et se distingue, côté MJ, d'un fait vrai (même fichier).
- [ ] En jouant, après application de la migration.
