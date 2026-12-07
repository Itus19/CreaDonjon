# ☑ V3.2-229 — Un bruit, une attaque : le sommeil peut être interrompu · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aujourd'hui, dormir donne toujours huit heures tranquilles. En ville comme dehors, une nuit doit pouvoir être coupée par un événement, avec les règles 2024 du repos.

**À faire.**
- Chaque heure de sommeil tire un événement de nuit : catalogue de ville la nuit (`events.ts`, lieu du personnage) ou catalogue de route (V3.2-226). Le sommeil s'arrête à l'heure tirée.
- Réveil : Perception passive contre la discrétion de l'événement ; échec, le personnage est surpris (combat) ou découvre après coup (vol).
- Règles 2024 : au moins 1 h dormie avant l'interruption, bénéfices d'un repos court ; « je me rendors » reprend le repos long avec 1 h de plus par interruption. Dans `sleepRest.ts`, tests d'abord.
- Une fausse alerte (un bruit sans suite) réveille et coûte l'heure de reprise.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un sommeil coupé à la 3e heure donne un repos court, pas un repos long.
- [x] Repris aussitôt, il finit avec une heure de plus et vaut un repos long.
- [x] À graine égale, la même nuit est coupée à la même heure.
- [x] Le réglage `danger_routes` vaut aussi pour les nuits dehors ; en ville, c'est le régime qui règle.

**Dépend de.** V3.2-218 (repos court en solo), V3.2-226.

**Ce qui a été fait.**
- `src/core/rules/sleepInterrupt.ts` (pur, testé) : `premierReveil` parcourt la nuit heure par heure, s'arrête au premier événement que la Perception passive perçoit (ou à l'attaque, qui réveille toujours, surpris) ; `valeurReposCourt` (≥ 1 h dormie) ; `minutesPourReprendre` (8 h + 1 h par interruption). `decideLongRest` accepte une durée requise.
- Route : `imprevuALHeure(..., dort: true)` ne tire que les imprévus hostiles et le nouveau `bruit_nocturne` (fausse alerte, DD 10), avec `danger_routes`. Ville : les événements de nuit de `events.ts` réglés par le régime, perçus ou non (`src/server/services/sommeil.ts`).
- `turnLoop` : le sommeil s'arrête à l'heure du réveil, `scene.sommeilCoupe` garde heures dormies et interruptions ; « je me rendors » reprend avec l'heure de plus. Une bête ou des brigands la nuit ouvrent le combat, le personnage surpris.
- Écart : le repos court appliqué ne dépense aucun dé de vie (`takeShortRest` sans dés) ; le choix des dés viendra avec V3.2-218 (PR #194).
