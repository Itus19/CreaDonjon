# Backlog V3.2 — 17. La réputation du personnage

Demande de l'auteur (6 décembre, fil « Construire une réputation à la Fable ») : une réputation dans l'esprit de *Fable*. Les actes du personnage se savent, se propagent (rumeurs, y compris fausses), et une ville ou une faction le juge en conséquence. On reprend l'idée, pas le contenu ni la jauge unique bien/mal du jeu.

## Ce qui existe

- **Ce qu'un PNJ ressent** envers le personnage : `entity_attitudes` et `attitude_events` (specs/psyche-pnj.md), la façade (ADR 0111) et, depuis V3.2-157, les gestes vus qui changent le ressenti.
- **Ce qu'un PNJ sait** du personnage : `npc_knowledge` (ADR 0122), avec la source (`observation`, `told`, `rumour`), `npc_share` et `npc_rumour`.
- **Les convictions** (bloc `worldview`, attachable à une faction) et les **normes de la ville** (bloc `regime`, V3.2-40).
- **Les rumeurs de la semaine** d'une ville et leur voyage vers d'autres villes (V3.2-35, `scene.rumourWeek`).

## Les règles qui tiennent

- Un PNJ ne sait que ce qu'il a appris (ADR 0122) : une ville n'a pas de jauge que tous ses habitants liraient.
- Les détails émergent d'agrégats, matérialisés par tirage à graine fixe quand on les découvre (ADR 0104) : la rumeur vit au niveau de la ville ; c'est en rencontrant un PNJ qu'on tire s'il l'a entendue.
- L'IA propose, le moteur décide (règles 8 et 9) : un acte notable, un surnom sont des propositions jugées.
- Chaque groupe juge selon **ses** convictions : voler un marchand ne choque pas la guilde des voleurs.

## Proposition (en attente du choix de l'auteur, 6 décembre)

Trois options présentées : (A) **rumeurs par ville et faction, tirées à la rencontre** (recommandée) ; (B) une jauge par ville, comme Fable ; (C) bouche à oreille simulé PNJ par PNJ. Les tickets ci-dessous suivent (A) ; ils se réécrivent si l'auteur en choisit une autre.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-165](165-spec-et-adr-de-la-reputation.md) | ☐ | Opus | sans | Concevoir la réputation : spec et ADR |
| [V3.2-166](166-les-hauts-faits-et-leurs-temoins.md) | ☐ | Opus | **avec** | Les hauts faits du personnage et leurs témoins |
| [V3.2-167](167-ce-qui-se-dit-en-ville.md) | ☐ | Opus | sans | Ce qui se dit en ville : la rumeur grandit, se déforme et voyage |
| [V3.2-168](168-un-pnj-a-peut-etre-entendu-parler.md) | ☐ | Opus | sans | Un PNJ rencontré a peut-être entendu parler de toi |
| [V3.2-169](169-ta-reputation-a-l-ecran.md) | ☐ | Sonnet | sans | Ta réputation à l'écran, telle que tu la connais |
| [V3.2-170](170-un-surnom-et-la-rue-qui-reagit.md) | ☐ | Opus | **avec** | Un surnom, et la rue qui réagit à ton passage |
