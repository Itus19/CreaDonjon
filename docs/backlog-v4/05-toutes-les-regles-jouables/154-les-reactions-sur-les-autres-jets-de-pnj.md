# ☐ V4-154 — Réagir aux sauvegardes des coups et sorts de PNJ en solo, et aux jets de monstres à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-153. Les fenêtres de réaction s'ouvrent sur la sauvegarde qu'une capacité de PNJ impose en solo, et sur la sauvegarde ratée d'un allié à la table. Restent des jets qui se font d'un trait.

**À faire.**
- **Solo** : la sauvegarde qu'impose la touche d'une attaque de PNJ (`resoudreAttaquePnj`, un venin, une goule qui paralyse) ouvre la fenêtre du personnage, comme `fenetreSurSauvegardeDuPj` pour une capacité ; et les sorts de PNJ qui imposent un état (Terreur, Charme-personne), que `sortDuTour` écarte encore : décider quand un PNJ les lance, puis poser leur état par l'exécuteur (V4-120) avec la même fenêtre.
- **Table** : les capacités à sauvegarde d'un monstre sur un PJ (`monstresALaTable.ts`) passent par une demande de sauvegarde (ou une fenêtre) plutôt que d'un trait ; un test de monstre lancé par le moteur ouvre la fenêtre des PJ (Mots cinglants).

**Critères d'acceptation**
- [ ] En solo, un barde que la griffe d'une goule touche peut jouer Contre-charme ou Indomptable sur la sauvegarde qu'elle impose.
- [ ] En solo, un PNJ lance Terreur sur le personnage ; sa sauvegarde ratée ouvre la fenêtre.
- [ ] À la table, le souffle d'un monstre sur un PJ laisse sa joueuse réagir sur sa sauvegarde.
- [ ] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-153, V4-120.
