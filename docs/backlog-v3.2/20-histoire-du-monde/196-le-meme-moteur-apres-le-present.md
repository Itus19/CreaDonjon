# ☐ V3.2-196 — Le même moteur après le présent : pendant l'absence et à chaque année de jeu · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option 2, choisie par l'auteur le 7 décembre. Après le présent, `guerresApres.ts` refait une petite simulation à part, et en cours de partie le monde ne vit plus à l'échelle des années.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Le pas annuel, sans convergence, depuis l'état gardé dans `generated_world`.
- Absence (ADR 0135) : remplace `guerresApres.ts` et la partie « villes » de `soloAnnees.ts` ; `apres.ts` reste.
- En partie : quand l'horloge de la scène franchit une année, un an passe pour le monde ; écriture en une fois (frise, monde généré, villes connues).
- Public quand le personnage peut l'avoir appris, MJ sinon.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une absence de dix ans produit des catastrophes, des migrations et des guerres avec effets (test).
- [ ] Franchir une année de jeu fait passer un an au monde, une seule fois (test).
- [ ] Le pas d'un an tient en quelques millisecondes (mesure).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).
