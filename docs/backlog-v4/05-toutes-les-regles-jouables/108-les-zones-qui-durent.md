# ☐ V4-108 — Les zones qui durent et les effets de chaque tour · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Cinquième du classement de V4-54, environ 105 règles, parmi les sorts les plus joués : Esprits gardiens, Toile d'araignée, Mur de feu, Ténèbres, Nappe de brouillard, Rayon de lune. Aujourd'hui une zone n'existe qu'à l'instant où on la pose ; rien ne reste au sol, rien n'agit sur qui y entre ou y commence son tour, rien ne change la vue ni le terrain. Un effet qui dure ne sait pas non plus infliger des dégâts à chaque tour de son porteur (embrasement, régénération). Une fois le ticket fait, une zone qui dure est un effet posé sur un lieu, et le moteur l'applique à chaque tour.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **D5, la zone qui agit** : un effet qui dure posé sur une zone (fixe, qui suit sa source, ou qu'on déplace avec D7 de V4-107) ; à l'entrée d'une créature, au début ou à la fin de son tour dans la zone : sauvegarde, dégâts, état. Une fois par tour et par créature, comme le dit le SRD. Sur un plan, par les positions (ADR 0132) ; sans plan, par la lecture des zones que tranche V4-61.
- **D6, la zone qui change la scène** : obscurité (magique ou non), lumière, silence, brouillard (vue gênée ou nulle), terrain difficile, mur qui bloque le passage ou la vue. Lue par la perception (`perception.ts`, `planSight.ts`), les chemins (`planPaths.ts`) et le budget de déplacement.
- **D11, l'effet périodique** : dans l'effet qui dure d'une créature, des dégâts ou des soins au début ou à la fin de chacun de ses tours (embrasement de l'élémentaire, Flèche acide, Régénération).
- Exemples à faire passer en test : Esprits gardiens, Toile d'araignée, Mur de feu, Ténèbres, Élémentaire du feu.

**Sous-tâches Haiku** : compter les sorts du SRD dont le texte parle d'entrer dans la zone ou d'y commencer son tour.

**Critères d'acceptation**
- [ ] Esprits gardiens blesse une créature qui entre dans la zone ou y commence son tour, une fois par tour, et suit le lanceur.
- [ ] Ténèbres empêche de voir à travers, vision dans le noir comprise ; Toile d'araignée rend le terrain difficile.
- [ ] Un effet qui dure peut infliger des dégâts au début de chaque tour de son porteur.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 (zone géométrique sans plan) ; D7 de V4-107 pour déplacer une zone. Prépare V4-55 (sorts).

**Ce qui a été fait** (à remplir à la clôture).
