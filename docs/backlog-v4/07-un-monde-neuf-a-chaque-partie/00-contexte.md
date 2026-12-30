# Backlog V4 — 7. Un monde neuf à chaque partie

But à long terme de l'auteur (8 décembre 2026) : chaque nouvelle partie génère sa carte et des siècles d'une histoire **émergente**, cohérente du point de vue des sociétés et des populations : des régions conformistes, conservatrices ou réactionnaires, des catastrophes écologiques et économiques, des guerres et des paix, des peuples qui se croisent et s'influencent. Le jeu provoque ses propres histoires ; personne ne les écrit.

Ce qui existe (`src/core/worldgen/history/sim/`, `specs/histoire-du-monde.md`) : climat, récoltes, catastrophes, population, migrations, économie, politique, guerres, révoltes, religions, figures et lignées, légendes, artefacts, et le tamis qui choisit ce qui se raconte. Chaque événement a une cause dans une autre couche (spec §12.6).

Ce que ce thème ajoute : les mœurs, des réponses variées aux crises, des langues de nommage, une carte générée, la société (classes, institutions), et le poids du milieu de vie.

## Les règles qui tiennent

- **Émergent, pas scénarisé** : aucune histoire écrite d'avance. Une couche ne lance pas un dé nu : elle réagit à l'état des autres (spec §12.6).
- **Jamais « telle cause, donc tel effet »** : une crise ouvre plusieurs réponses possibles, pondérées par l'état de la société (V4-36).
- **Par populations au loin, par individus de près.** Les trois focales existent déjà : le monde lointain avance par année, une ville se rattrape à la saison quand on y arrive (V3.2-201), la scène vit à l'heure avec ses individus (vie du monde). Ce thème nourrit les trois ; il n'en crée pas une quatrième.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la spec §12.9 tient.
- Les contenus durs (cannibalisme, lois cruelles, violences) et l'intime existent dans l'histoire ; le récit les montre selon les réglages de contenu de la partie. L'intime ne concerne que des adultes.
- **Hors du chemin critique** (`docs/CAP.md` §4) : après le récit pour un petit modèle et les règles jouables, sauf demande de l'auteur. Fable rédige d'abord les lignes directrices de chaque ticket.

## Ordre

V4-35 (mœurs), puis V4-36 (réponses aux crises), V4-37 (noms), V4-39 (société). V4-38 (la carte) est une étude : elle peut se faire à tout moment. Puis, d'après le choix de l'auteur du 8 décembre (« toutes »), dans l'ordre de ce qu'elles apportent au jeu : V4-41 (longévité des espèces), V4-42 (monstres et magie), V4-43 (lieux d'aventure), puis V4-44 à 48. Demande de l'auteur du même jour : l'intime (V4-49) et la violence (V4-50) des sociétés, juste après les mœurs dont ils dépendent. Puis les artefacts jouables (V4-51, après les objets magiques de V4-59) et les courants religieux (V4-52).

**Écarté** : une démographie fine par âge et par sexe, les techniques une à une, les arts (beaucoup de calcul pour peu de choses visibles en jeu).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-35](35-les-moeurs-des-peuples.md) | ☑ | Opus | sans | Les mœurs des peuples : tirées au hasard, elles dérivent et s'influencent |
| [V4-36](36-plusieurs-reponses-a-une-crise.md) | ☑ | Opus | sans | Une crise a plusieurs réponses possibles, selon la société qui la traverse |
| [V4-37](37-une-langue-de-nommage-par-peuple.md) | ☑ | Opus | sans | Une langue de nommage par peuple |
| [V4-38](38-generer-la-carte.md) | ☑ | Opus | sans | Générer la carte du monde sans passer par un import : étude et choix |
| [V4-39](39-classes-et-institutions.md) | ☑ | Opus | sans | La société : classes, institutions et savoirs |
| [V4-40](40-le-milieu-de-vie-pese-sur-l-histoire.md) | ☑ | Opus | sans | Le milieu de vie pèse sur l'histoire d'un peuple |
| [V4-41](41-les-especes-ne-vivent-pas-le-meme-temps.md) | ☑ | Opus | sans | Les espèces ne vivent pas le même temps |
| [V4-42](42-les-monstres-et-la-magie-font-l-histoire.md) | ☑ | Opus | sans | Les monstres et la magie font aussi l'histoire |
| [V4-43](43-les-lieux-d-aventure-naissent-de-l-histoire.md) | ☑ | Opus | sans | Les lieux d'aventure naissent de l'histoire |
| [V4-44](44-les-regles-de-succession.md) | ☑ | Opus | sans | Les règles de succession et de famille |
| [V4-45](45-la-memoire-et-le-mensonge.md) | ☑ | Opus | sans | La mémoire et le mensonge : chaque peuple a sa version |
| [V4-46](46-la-vitesse-des-nouvelles.md) | ☑ | Opus | sans | Les nouvelles voyagent à la vitesse des routes |
| [V4-47](47-la-loi-et-le-crime.md) | ☑ | Opus | sans | La loi et le crime |
| [V4-48](48-la-monnaie-et-la-dette.md) | ☑ | Opus | sans | La monnaie et la dette |
| [V4-49](49-l-intime-dans-les-societes.md) | ☑ | Opus | sans | L'intime dans les sociétés : couples, mariages, désirs et normes |
| [V4-50](50-la-violence-des-societes.md) | ☑ | Opus | sans | La violence des sociétés : admise, punie ou tue |
| [V4-51](51-les-artefacts-deviennent-des-objets-jouables.md) | ☑ | Opus | sans | Les artefacts deviennent des objets jouables, puissants ou seulement convoités |
| [V4-52](52-les-religions-se-ramifient.md) | ☑ | Opus | sans | Les religions se ramifient en courants qui durent |
| [V4-243](243-lire-les-cartes-d-azgaar-1-164.md) | ☑ | Opus | sans | L'import lit les cartes d'Azgaar 1.164 |
| [V4-244](244-embarquer-le-generateur-d-azgaar.md) | ☑ | Opus | sans | Embarquer le générateur de cartes d'Azgaar, isolé dans un cadre |
| [V4-245](245-generer-une-carte-depuis-la-nouvelle-partie.md) | ☐ | Sonnet | sans | « Générer une carte » dans l'écran de nouvelle partie |
| [V4-246](246-regler-la-carte-a-generer.md) | ☐ | Sonnet | sans | Régler la carte à générer : taille, terres, nombre d'États |
| [V4-259](259-remplir-les-generateurs-de-mj.md) | ☑ | Opus | sans | Remplir les générateurs de MJ |
| [V4-318](318-neuf-especes-dans-les-noms.md) | ☑ | Opus | sans | Les neuf espèces dans l'outil « Noms » |
