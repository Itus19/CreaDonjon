# ☐ V4-96 — Les pièges : les remarquer, les désamorcer, les subir · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Aucun piège n'existe dans le moteur. Une fois le ticket fait, un lieu peut porter des pièges, cachés au personnage ; le moteur les fait remarquer ou non, désamorcer ou non, et applique leur effet. Les huit pièges d'exemple du SRD sont en donnée, avec leurs chiffres par tranche de niveaux.

**Ce ticket ne refait pas** : les lieux d'aventure nés de l'histoire (V4-43), qui **poseront** des pièges avec ce ticket ; les plans d'espace (ADR 0132), où un piège prend place ; les passages dissimulés et leur DD de secret (V3.2-81), dont il reprend la mécanique de découverte ; la chute (V4-92) et les poisons (V4-94), que certains pièges appliquent.

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- Les parties d'un piège : gravité selon le niveau, déclencheur, durée, détection et désamorçage (compétence ou outil, DD), effet. L'effet s'écrit dans le vocabulaire commun (V4-61).
- Les huit exemples en donnée : toit qui s'effondre, filet, statue cracheuse de feu, fosse cachée, fléchettes empoisonnées, aiguille empoisonnée, pierre qui roule, fosse à pieux.
- Un piège est un secret du MJ : `visibility_level`, filtré côté serveur (règles 5 et 6) ; chaque piège dit comment on le remarque (souvent l'action Étudier ou Chercher, avec son DD) et comment on le neutralise.
- En solo : le moteur déclenche le piège quand le geste du personnage touche son déclencheur. Un échec de fouille et l'absence de piège donnent la même réponse.
- À la table : le MJ pose un piège sur un lieu ou une pièce, et le déclenche d'un geste.
- Esquisses d'abord pour la saisie d'un piège par le MJ.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] Les huit pièges du SRD se lisent depuis les données, avec les bons chiffres aux niveaux 1 à 4 et 11 à 16 (tests).
- [x] Un piège non remarqué n'apparaît nulle part dans ce que reçoit le navigateur de la personne qui joue (test).
- [x] La fosse cachée se remarque par un test d'Investigation DD 15 et se neutralise comme sa fiche le dit ; un désamorçage raté déclenche le piège quand sa fiche le dit (tests).
- [x] En solo, ouvrir un coffre piégé sans l'avoir fouillé déclenche l'aiguille : sauvegarde lancée par le serveur, dégâts et poison appliqués.
- [x] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [x] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. V4-92 et V4-94 pour la fosse et les pièges à poison, s'ils sont faits ; sinon ces deux effets attendent.

**Ce qui a été fait** (PR 397, migration `20261217200000_pieges_au_pas`).
- Données : `data/srd/pieges-2024.json` (huit fiches, quatre tranches de niveaux), validées par `src/core/rules/piegesSrd.ts`. Noyau : `src/core/rules/pieges.ts` (palier, effet dans le vocabulaire commun, remarquer, neutraliser, déclencher, réarmer, vue de la personne qui joue) et `piegesDuPlan.ts` (cases du plan, passage d'un jeton, cases repérées).
- Bloc `traps` réservé au MJ (`GM_ONLY_BLOCK_TYPES`, hors partage public) ; ce que la personne qui joue a remarqué vit dans ses facettes `trap:<id>--<chose>`.
- Solo : `piegesSolo.ts` après le tour (entrer, ouvrir, désarmer, caler, couper, boucher, effacer, se libérer) ; la fouille (`checkClues.ts`) remarque les pièges. Un échec de fouille et l'absence de piège répondent pareil.
- Table, esquisse C choisie par l'auteur le 17 décembre 2026 : bloc « Pièges » sur la page du lieu (`TrapsBlockEditor.tsx`, route `/api/campaigns/[id]/pieges`) ; outil « Pièges » de l'écran de bataille (`usePiegesDuPlan.ts`, route `…/combats/[id]/pieges`) : peindre les cases, un personnage joueur qui y entre le déclenche, les cases d'un piège repéré ou qui a joué deviennent des obstacles `trap` vus de toute la table.
- Complété à la demande de l'auteur (« Compléter d'abord », 17 décembre 2026) : une créature du MJ qui entre sur un piège du plan le déclenche (sauvegarde par son bloc de stats, `frapperAvecLePiege`), « Déclencher » vise aussi les lignes du combat ; la pierre qui roule continue (`course` dans sa fiche, gestes `rouler` et `arreter`).
- 2e « Compléter d'abord » (17 décembre 2026) : en solo, la pierre balaie aussi les créatures du combat puis s'arrête ; le piège du plan joue au pas du jeton, au serveur, même écran du MJ fermé (choix de l'auteur, ADR 0178, migration `20261217200000_pieges_au_pas` : `engine_read_combat_traps`, `engine_spring_trap`, `piegesAuPas.ts` appelé par `moveParticipant`).
- Limite : la compétence de fouille n'est pas encore choisie par le moteur (les deux comptent) ; elle attend `turnIntent.ts` (PR 381).
