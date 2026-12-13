# ☑ V4-114 — Imposer une conduite, tirer sur une table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Onzième du classement de V4-54, environ 55 règles. Les sorts de charme et d'ordre (Injonction, Suggestion, Domination, Renvoi des morts-vivants qui fait fuir) décident de ce que fera la cible ; aujourd'hui ils posent au mieux un état, et le moteur des PNJ ne sait pas qu'on lui a donné un ordre. Plusieurs règles se tirent sur une table (Confusion, Sac à malices, Montée de magie sauvage) : `variants` dit un choix, pas un tirage. Une fois le ticket fait, une conduite imposée remplace le but de combat du PNJ le temps qu'elle dure, et une table se tire par le serveur.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C18, imposer une conduite** : un effet qui dure dont le porteur, à son tour, prend son action dans une liste fermée (approcher, fuir, lâcher, s'arrêter, se prosterner ; « ne vous attaque pas » ; un ordre court tiré d'une liste de gestes du tour). Le moteur des PNJ (`combatMinds.ts`, `npcRolls.ts`) le lit avant son but de combat (ADR 0122) ; le personnage du joueur, lui, voit l'ordre et ses choix réduits. Jamais l'IA pour choisir le geste (règle 8).
- **G4, la table tirée** : une table en données (faces, effets du vocabulaire commun), tirée par le serveur ; une entrée peut être un choix contraint. Remplace « le MJ décide » quand le SRD donne une table.
- Exemples à faire passer en test : Injonction (les cinq ordres), Suggestion, Confusion (table au d10), Sac à malices.

**Sous-tâches Haiku** : lister les sorts du SRD qui donnent un ordre ou se tirent sur une table.

**Critères d'acceptation**
- [x] Un PNJ qui rate sa sauvegarde contre Injonction (« Fuis ») fuit à son tour, quel que soit son but de combat.
- [x] Confusion tire le comportement de la cible sur sa table, par le serveur, à chaque tour.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 ; V4-105 (D10, le lien à la source, pour le charme).

**Ce qui a été fait** (13 décembre 2026).
- **C18, la conduite imposée** (`src/core/rules/conduite.ts`) : une brique `conduct` d'effet qui dure, un ordre FIXÉ dans une liste fermée (`approach`, `drop`, `flee`, `grovel`, `halt`, `no_attack`, et pour Confusion `wander`, `attack_random`, `free`) ou une table tirée au début de chaque tour du porteur. `conduiteDuTour` rend le geste (la direction au d4, la créature frappée au hasard parmi celles au contact, alliées comprises), `ordreDansLaPhrase` lit l'ordre que la phrase nomme (« Fuis ! », « arrête de te battre » avant « arrête »), `faitDeConduite` la phrase du fil. L'ordre se choisit par la variante du sort (`SpellSummary.orders`, `ordresDuSort`) ; `castSpell` prend `variant`.
- **G4, la table tirée** (`src/core/rules/tableTiree.ts`) : un dé jusqu'au d100 et des plages qui couvrent chaque face une seule fois (`erreurDePlages`, vérifié par Zod). Effet `roll_table` du vocabulaire commun : le moteur lance le dé, les effets de l'entrée s'enchaînent dans la foulée ; la table de conduite emploie les mêmes plages.
- **Données SRD** : Injonction (cinq variantes, une cible de plus par niveau), Suggestion (Charmée, « cesse le combat » ou « pars en paix », fin sur dégâts subis), Confusion (table au d10, ni action Bonus ni Réaction, sauvegarde répétée) dans `data/srd/spell-effects-2024.json` ; le Sac à malices (trois sacs en variantes, table au d8 qui convoque la bête, trois usages par aube) dans `data/srd/objets-2024.json`.
- **Solo** : le lancer pose l'effet de conduite sur la ligne de combat de chaque cible ratée ; au tour des PNJ (`soloNpcTurns.ts`), la conduite passe avant le moral et le but de combat (ADR 0122) : la fuite d'Injonction prend le chemin de la fuite du moral (attaque d'opportunité comprise), « À terre » pose l'état, « Approche » mène au contact de la source, Confusion 7-8 frappe au hasard ; un ordre d'un seul tour suivi est retiré ; les restrictions de Confusion sont lues par le profil d'états du PNJ.
- Tests : `conduite.test.ts` (12), `conduiteSrd.test.ts` (7), `soloNpcTurnsConduite.test.ts` (5) ; `srdSpellEffectsData` et `srdObjetsData` suivent.
- **Limites, d'abord en ticket V4-178**, puis faites dans la même PR (l'auteur a demandé de compléter) : le personnage du joueur sous un ordre (son écran : esquisses d'abord), la table du MJ, les PNJ qui lancent ces sorts, l'errance de Confusion qui ne bouge pas encore le jeton, la fin de Suggestion sur tous dégâts (le SRD : ceux du lanceur et de ses alliés), Domination et Renvoi des morts-vivants.
