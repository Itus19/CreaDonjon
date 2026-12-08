# Backlog V4 — 7. Un monde neuf à chaque partie

But à long terme de l'auteur (8 décembre 2026) : chaque nouvelle partie génère sa carte et des siècles d'une histoire **émergente**, cohérente du point de vue des sociétés et des populations : des régions conformistes, conservatrices ou réactionnaires, des catastrophes écologiques et économiques, des guerres et des paix, des peuples qui se croisent et s'influencent. Le jeu provoque ses propres histoires ; personne ne les écrit.

Ce qui existe (`src/core/worldgen/history/sim/`, `specs/histoire-du-monde.md`) : climat, récoltes, catastrophes, population, migrations, économie, politique, guerres, révoltes, religions, figures et lignées, légendes, artefacts, et le tamis qui choisit ce qui se raconte. Chaque événement a une cause dans une autre couche (spec §12.6).

Ce que ce thème ajoute : les mœurs, des réponses variées aux crises, des langues de nommage, une carte générée, la société (classes, institutions), et le poids du milieu de vie.

## Les règles qui tiennent

- **Émergent, pas scénarisé** : aucune histoire écrite d'avance. Une couche ne lance pas un dé nu : elle réagit à l'état des autres (spec §12.6).
- **Jamais « telle cause, donc tel effet »** : une crise ouvre plusieurs réponses possibles, pondérées par l'état de la société (V4-36).
- **Par populations au loin, par individus de près.** Les trois focales existent déjà : le monde lointain avance par année, une ville se rattrape à la saison quand on y arrive (V3.2-201), la scène vit à l'heure avec ses individus (vie du monde). Ce thème nourrit les trois ; il n'en crée pas une quatrième.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la spec §12.9 tient.
- Les contenus durs (cannibalisme, lois cruelles) existent dans l'histoire ; le récit les montre selon les réglages de contenu de la partie.
- **Hors du chemin critique** (`docs/CAP.md` §4) : après le récit pour un petit modèle et les règles jouables, sauf demande de l'auteur. Fable rédige d'abord les lignes directrices de chaque ticket.

## Ordre

V4-35 (mœurs), puis V4-36 (réponses aux crises), V4-37 (noms), V4-39 (société). V4-38 (la carte) est une étude : elle peut se faire à tout moment.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-35](35-les-moeurs-des-peuples.md) | ☐ | Opus | sans | Les mœurs des peuples : tirées au hasard, elles dérivent et s'influencent |
| [V4-36](36-plusieurs-reponses-a-une-crise.md) | ☐ | Opus | sans | Une crise a plusieurs réponses possibles, selon la société qui la traverse |
| [V4-37](37-une-langue-de-nommage-par-peuple.md) | ☐ | Opus | sans | Une langue de nommage par peuple |
| [V4-38](38-generer-la-carte.md) | ☐ | Opus | sans | Générer la carte du monde sans passer par un import : étude et choix |
| [V4-39](39-classes-et-institutions.md) | ☐ | Opus | sans | La société : classes, institutions et savoirs |
| [V4-40](40-le-milieu-de-vie-pese-sur-l-histoire.md) | ☐ | Opus | sans | Le milieu de vie pèse sur l'histoire d'un peuple |
