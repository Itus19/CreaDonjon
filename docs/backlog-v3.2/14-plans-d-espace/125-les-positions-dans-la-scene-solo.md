# ☑ V3.2-125 — Les positions dans la scène solo · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le personnage et les présents ont une position dans le plan de la pièce où ils se trouvent (état de scène). À l'entrée : près de la sortie empruntée ; les présents, sur un repère qui va avec leur archétype (le tavernier au comptoir).
- Se déplacer vers un repère ou une personne : le moteur calcule la distance et le temps.
- Les zones `engaged`, `near`, `far` deviennent une lecture des distances (ADR 0077). Sans plan, elles restent celles d'aujourd'hui.

**Critères d'acceptation**
- [x] Une scène sans plan se joue exactement comme avant.
- [x] « Je m'approche du comptoir » met le personnage au contact du tavernier.

**Fait (5 décembre).** Noyau : `src/core/rules/scenePositions.ts` (`placeActors`, `approach`, `zoneBetween`, `readApproach`, `landmarkFor`) et `scenePlacement.ts` (`refreshPositions`), avec leurs tests. La scène garde `positions` (lieu, pièce, un point par acteur), champ facultatif sans changer `__v`. Serveur : `src/server/services/scenePlan.ts` tire le plan de la pièce courante (gabarit d'après le nom de la pièce, ou d'après le genre du lieu pour l'espace principal ; une pièce ouvre sur l'espace principal, l'espace principal sur dehors et sur chaque pièce), applique les retouches, puis tient les positions à jour dans le tour solo (`turnLoop.ts`, avant l'écriture de la scène, jamais en combat). Un verbe de déplacement (`APPROACH_VERBS_FR`) suivi d'un repère ou d'un présent déplace le personnage ; la phrase (« Le personnage se déplace près du comptoir (6 m). ») part dans les faits du tour pour la narration.

Les zones : à l'entrée dans une pièce, les positions font foi et réécrivent la zone de chaque présent ; ensuite, une zone changée par un effet ou par le récit fait foi, et la personne est reposée dans cette zone. Une scène sans `positions` (ou en combat) garde ses zones telles quelles.

Coût (`docs/QUOTAS.md`) : une lecture de blocs par tour hors combat, plus une lecture des noms des présents quand la phrase contient un verbe de déplacement.

**Écarts** : la distance est à vol d'oiseau (le chemin autour des meubles viendra avec la vue, V3.2-139) ; le repère d'un métier n'est connu que pour les PNJ du wiki reliés au lieu (`works_at` avec archétype), pas pour les occupants calculés ; le personnage entre par la sortie de la pièce d'où il vient, mais une pièce n'a qu'une sortie (vers l'espace principal) tant que le bloc « Pièces » ne dit pas quelles pièces se touchent.

**Dépend de.** V3.2-122, 123.
