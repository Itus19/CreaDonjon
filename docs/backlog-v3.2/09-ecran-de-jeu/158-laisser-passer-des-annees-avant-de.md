# ☑ V3.2-158 — Laisser passer des années avant de reprendre · `L` · **avec modèle IA** (le récit des années) · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Le point 7 de V3.2-78, détaché pour clore ce ticket le 6 décembre 2026 : à l'écran de fin, « Laisser passer des années » est éteint (« Plus tard »). L'auteur le veut (28 novembre) : avant de reprendre avec un nouveau personnage, un héritier ou un compagnon, sauter des mois ou des années ; le monde vit sans le personnage, et la reprise arrive dans un monde changé.

**À faire.**
- Choisir la durée à l'écran de fin, puis faire tourner la simulation d'histoire sur le monde de la partie (V4, ADR 0109, méthode de Dwarf Fortress, pas son contenu) ; le moteur décide, l'IA ne fait que raconter (règle 8).
- La relève (ADR 0130) repart ensuite à la date nouvelle : âges, morts, héritages et souvenirs des PNJ suivent le temps passé.
- Rien ne doit supposer une carte Azgaar fixe : chaque partie a son monde (ADR 0126).

**Sous-tâches Haiku** : planche `ecran-de-fin` du catalogue (le bouton allumé).

**Critères d'acceptation**
- [x] Après une mort, « Laisser passer des années » demande une durée, fait vivre le monde, puis propose la relève à la date nouvelle (test du service).
- [x] Le monde d'une autre partie n'est pas touché (test d'intégration).

**Dépend de.** La simulation d'histoire (V4, ADR 0109) : finalement non, voir ci-dessous.

**Ce qui a été fait** (6 décembre 2026, PR #167, ADR 0135). La simulation d'histoire ne sait que remonter vers le présent : plutôt que l'attendre, trois options ont été proposées à l'auteur, qui a choisi « Tout, guerres et conquêtes comprises ».
- Noyau : `src/core/rules/annees.ts` (durées fermées de six mois à vingt-cinq ans, jours d'après le calendrier, morts et naissances tirées à graine fixe, sentiments qui s'estompent, faits racontés) ; `src/core/worldgen/history/apres.ts` (le règne en cours relu dans la frise, successions et usurpations) ; `src/core/worldgen/history/guerresApres.ts` (guerres entre voisins, villes prises, populations) ; `axesHerites` reçoit les mois passés.
- Serveur : `src/server/services/soloAnnees.ts` (`laisserPasserLesAnnees`), appelé par `passerLaMain` entre la relève et l'ouverture quand la route reçoit `mois` (jamais pour un compagnon) ; il écrit les morts, les enfants (page, fiche, liens), la frise, le monde généré et les pages des villes ; l'ouverture raconte `scene.absence` puis la retire ; l'héritier choisi survit.
- Écran : le bouton est allumé ; sa confirmation demande la durée, puis qui reprend.
- Critère 1 : `soloReleve.test.ts` et `soloAnnees.test.ts` (base simulée). Critère 2 : `soloAnnees.integration.test.ts`, passé sur la vraie base le 6 décembre.
- Reste : le dessin de la carte garde les frontières de l'import ; une défaite ne pousse pas encore à l'usurpation ; la narration d'ouverture est à vérifier avec le modèle local.
