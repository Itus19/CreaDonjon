# ☐ V4-43 — Les lieux d'aventure naissent de l'histoire · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les ruines existent dans la simulation, mais rien ne les relie à ce que le personnage explore. Une fois le ticket fait, chaque lieu d'aventure a une raison d'être là, et ce qu'on y trouve vient de ceux qui y ont vécu.

**À faire.**
- Dans `src/core`, tests d'abord : un lieu d'aventure naît d'un fait de l'histoire (mine épuisée, forteresse tombée, tombeau d'une lignée éteinte, ville vidée par une épidémie, repaire d'une puissance de V4-42, temple d'une religion disparue).
- Son **contenu** se déduit de son histoire, à graine fixe : qui l'a bâti (style, langue des inscriptions, V4-37), pourquoi il est vide, ce qui y est resté (les artefacts de V3.2-199 y ont leur place), ce qui s'y est installé depuis.
- Son **plan** se tire à la demande, comme les autres espaces (ADR 0132).
- Il naît au wiki quand on en entend parler ou qu'on le découvre, avec ce qu'on en dit (rumeur, légende déformée) puis ce qu'on y voit.
- Les dangers et les trésors prennent leurs chiffres dans les règles (règle 8).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Chaque région explorée d'Anteau a un ou deux lieux d'aventure, chacun avec sa cause dans la frise (test).
- [ ] Le même lieu retiré a la même histoire et le même contenu (test).
- [ ] En partie, ce qu'un présent raconte d'une ruine vient de son histoire, déformée ou non (vérification à la main).

**Dépend de.** V4-42 pour les repaires ; sinon rien.

**Ce qui a été fait** (à remplir à la clôture).
