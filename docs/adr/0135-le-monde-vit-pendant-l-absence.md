# ADR 0135 — Le monde vit pendant l'absence : des années entre la mort et la relève

**Statut** : proposée (6 décembre 2026, V3.2-158). Suite de l'ADR 0124 (étape 3) et de l'ADR 0130 (dernière conséquence). Option recommandée à l'auteur : « vie et morts, frontières fixes ».

## Contexte

L'écran de fin propose « Laisser passer des années » avant la relève. Le ticket le faisait attendre la simulation d'histoire (V4, ADR 0109), mais celle-ci ne sait que remonter vers un présent fixé ; elle ne sait pas avancer. Et l'ADR 0109 (G3) la tient hors des routes.

## Options

- **A.** Vie et morts, frontières fixes : le calendrier, les morts naturelles, les successions des souverains, les sentiments qui s'estompent ; les intrigues des villes se rattrapent à l'arrivée comme toujours. Retenue en attendant l'auteur.
- **B.** Tout, guerres et conquêtes comprises : la couche 3 de l'histoire vers l'avant. Gros chantier.
- **C.** Le calendrier seul : le monde semble figé au retour.

## Décision

**A**, appliquée par `laisserPasserLesAnnees` (`src/server/services/soloAnnees.ts`) entre le geste commun de la relève et l'ouverture, pour un nouveau personnage ou un héritier (un compagnon reprend sur-le-champ, sans années). Durées fermées : six mois, un an, trois ans, dix ans, vingt-cinq ans.

- **Le calendrier** : la scène avance d'autant de jours (une année du calendrier du monde par douze mois). Les âges suivent seuls (règle 16).
- **Les morts** (`tirerLesMorts`) : chaque PNJ du monde de la partie, sauf les PJ, le défunt et l'héritier choisi, tire année après année d'après son âge ramené à un âge humain (l'elfe vit huit fois plus, le nain quatre fois…) ; sans âge connu, le risque d'une personne de 45 ans. Graine : celle de la partie, le jour du départ, l'identifiant. Au plus quarante morts. Une mort s'écrit dans l'état de jeu de la partie (trois échecs), sur la fiche (date de mort, quand le calendrier la donne) et en un paragraphe public sur la page.
- **Les règnes** (`history/apres.ts`), pour un monde né d'une carte : on relit la frise (fins de règne, maisons, usurpations), sans relancer le simulateur ; une fin de règne sur vingt par an, une usurpation sur sept successions. Les avènements s'ajoutent à la frise en entrées **publiques** (une nouvelle que tout le monde apprend). Un monde fait à la main n'a pas de règnes : rien n'est inventé.
- **Les sentiments** envers le défunt, quand un héritier reprend : la moitié, puis encore la moitié tous les dix ans.
- **Le récit** : l'ouverture reçoit la durée, les avènements et le seul nombre des morts (`scene.absence`), et les raconte avant la première scène (règle 8). Les morts se découvrent en route, sur les pages du wiki.

## Conséquences

- Aucune migration ; `scene.absence` est un champ facultatif de la scène, sans `__v`.
- Coût : une fois par mort, sur demande. Six lectures, puis trois écritures par mort (au plus quarante) et une de frise.
- Les guerres, les conquêtes, les naissances et la croissance des villes restent à faire (option B), avec la couche 3 vers l'avant.
- Les PNJ ne vieillissent pas sur leur bloc `statblock` : un PNJ sans fiche `character` n'a pas d'âge, il meurt au risque de base.
