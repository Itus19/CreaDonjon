# ☐ V3.2-201 — Arriver dans une ville rattrape ce qu'elle a vécu depuis la dernière simulation · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Demande de l'auteur (7 décembre) : loin du personnage, le monde n'avance qu'à l'année (V3.2-196). Quand le personnage arrive dans une ville, la simulation doit rattraper le temps écoulé depuis la dernière simulation de cette ville jusqu'au jour de l'arrivée, et montrer ce qui a changé. Un brouillard de guerre de la simulation : détaillé près du personnage, grossier ailleurs.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) §8 · ADR 0137.

**À faire.**
- Un pas saisonnier des couches locales (climat de la région, récoltes, catastrophes, population et migrations) pour une ville seule, graine par ville, couche et saison.
- À l'arrivée (`setScene`, à côté du rattrapage hebdomadaire de V3.2-35), rattraper de la date de dernière simulation de la ville jusqu'au jour présent ; garder cette date par ville dans `generated_world`.
- Les faits du monde (guerres, frontières, règnes) restent annuels : le rattrapage les lit sans les décider.
- Le pas annuel suivant part de ce que le rattrapage a écrit pour cette ville, sans le retirer.
- Ce qui a changé depuis la dernière visite passe au récit de l'arrivée, dans la limite des sens du personnage (règles 5 et 11).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Même ville, même date d'arrivée : même rattrapage, et revenir le lendemain ne retire rien (test).
- [ ] Une épidémie partie d'une ville voisine peut avoir atteint la ville à l'arrivée, à la bonne saison (test).
- [ ] L'année suivante du monde ne contredit pas ce que le rattrapage a écrit pour la ville (test).
- [ ] Le récit de l'arrivée reçoit les changements visibles depuis la dernière visite (test du contexte du tour).

**Dépend de.** V3.2-196 (et les couches 187 à 189).

**Ce qui a été fait** (à remplir à la clôture).
