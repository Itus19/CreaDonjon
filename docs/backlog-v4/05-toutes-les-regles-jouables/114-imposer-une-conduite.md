# ☐ V4-114 — Imposer une conduite, tirer sur une table · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un PNJ qui rate sa sauvegarde contre Injonction (« Fuis ») fuit à son tour, quel que soit son but de combat.
- [ ] Confusion tire le comportement de la cible sur sa table, par le serveur, à chaque tour.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 ; V4-105 (D10, le lien à la source, pour le charme).

**Ce qui a été fait** (à remplir à la clôture).
