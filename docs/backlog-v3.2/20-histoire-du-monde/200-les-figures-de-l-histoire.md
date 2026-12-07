# ☐ V3.2-200 — Les figures de l'histoire : généraux, chefs de révolte, fondateurs, héros · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option c, choisie par l'auteur le 7 décembre : au-delà des souverains (V3.2-146), l'histoire fait naître des figures quand un événement en appelle une, et elles ont leur page. Une bataille décisive a son général, une révolte son chef, une ville son fondateur.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) §5.7 et §7.3 · ADR 0137.

**À faire.**
- `sim/figures.ts` : une figure naît d'un événement (bataille décisive, révolte, fondation d'une ville ou d'un État, catastrophe, migration), avec un nom tiré de son peuple, une maison quand elle en a une, ses dates, ses événements. Jamais de vie simulée au jour le jour.
- Le tamis garde les figures les plus marquantes ; la frise les nomme.
- Leur page naît à la découverte (bloc `character` avec naissance et mort, `relations` vers maison, État, batailles), réservée au MJ (règle 5).
- Une figure vivante au présent devient un PNJ de sa ville (fiche allégée, ADR 0118).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une bataille décisive a un général nommé dans le journal, du peuple de son État (test).
- [ ] Une figure vivante au présent est rattachée à une ville existante (test).
- [ ] La page d'une figure est réservée au MJ et absente de la vue publique (test de visibilité).

**Dépend de.** V3.2-191, V3.2-194.

**Ce qui a été fait** (à remplir à la clôture).
