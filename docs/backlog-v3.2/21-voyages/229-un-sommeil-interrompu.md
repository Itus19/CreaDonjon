# ☐ V3.2-229 — Un bruit, une attaque : le sommeil peut être interrompu · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aujourd'hui, dormir donne toujours huit heures tranquilles. En ville comme dehors, une nuit doit pouvoir être coupée par un événement, avec les règles 2024 du repos.

**À faire.**
- Chaque heure de sommeil tire un événement de nuit : catalogue de ville la nuit (`events.ts`, lieu du personnage) ou catalogue de route (V3.2-226). Le sommeil s'arrête à l'heure tirée.
- Réveil : Perception passive contre la discrétion de l'événement ; échec, le personnage est surpris (combat) ou découvre après coup (vol).
- Règles 2024 : au moins 1 h dormie avant l'interruption, bénéfices d'un repos court ; « je me rendors » reprend le repos long avec 1 h de plus par interruption. Dans `sleepRest.ts`, tests d'abord.
- Une fausse alerte (un bruit sans suite) réveille et coûte l'heure de reprise.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un sommeil coupé à la 3e heure donne un repos court, pas un repos long.
- [ ] Repris aussitôt, il finit avec une heure de plus et vaut un repos long.
- [ ] À graine égale, la même nuit est coupée à la même heure.
- [ ] Le réglage `danger_routes` vaut aussi pour les nuits dehors ; en ville, c'est le régime qui règle.

**Dépend de.** V3.2-218 (repos court en solo), V3.2-226.

**Ce qui a été fait** (à remplir à la clôture).
