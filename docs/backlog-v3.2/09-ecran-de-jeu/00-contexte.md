# V3.2 — 9. L'écran de jeu : rail de jeu, volet de consultation, personnes, combat

**Décision :** [ADR 0120](../../adr/0120-l-ecran-de-jeu-rail-volet-et-personnes.md)

Demandé le 26 novembre après la partie test avec Mabelle ; maquettes validées le 27 : écran entier <https://claude.ai/artifact/PVTf6Lvj167TpHx43vFzPA>, volet d'une personne et matrice <https://claude.ai/artifact/WBb2ad4MJytXezSDnQmUzs>.

**Ordre :** lot 1 (V3.2-55 à 58) et lot 3 (V3.2-59), sans migration ; les petits correctifs (V3.2-69 à 71) ; lot 2 (V3.2-60 à 65), après V3.2-15 et V3.2-49 pour ce qui en dépend ; lot 4 (V3.2-66 à 68), après son ADR.

---

## Lot 1 — Le rail de jeu et le volet de consultation


## Lot 3 — La date


## Lot 2 — Le volet d'une personne


## Lot 4 — Le combat


## Petits correctifs vus pendant la partie test

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-55](055-en-jeu-le-rail-devient-le.md) | ☑ | Opus | sans | En jeu, le rail devient le rail de jeu |
| [V3.2-56](056-le-volet-de-consultation.md) | ☑ | Opus | sans | Le volet de consultation |
| [V3.2-57](057-les-fiches-et-les-regles-se.md) | ☑ | Opus | sans | Les fiches et les règles se lisent en entier dans le volet |
| [V3.2-58](058-les-notes-dans-le-volet.md) | ☑ | Sonnet | sans | Les notes dans le volet |
| [V3.2-59](059-la-date-et-la-saison-dans.md) | ☑ | Opus | sans | La date et la saison, dans le bandeau et pour l'IA |
| [V3.2-60](060-le-volet-d-une-personne-portrait.md) | ☑ | Opus | sans | Le volet d'une personne : portrait, état, humeur |
| [V3.2-61](061-envers-toi-barres-continues-avec-zone.md) | ☑ | Opus | sans | « Envers toi » : barres continues avec zone floue |
| [V3.2-62](062-fiche-inventaire-et-magie-decouverts.md) | ☑ | Opus | sans | Fiche, inventaire et magie découverts |
| [V3.2-63](063-la-psyche-decouverte.md) | ☑ | Opus | sans | La psyché découverte |
| [V3.2-64](064-ce-que-l-ia-observe-le.md) | ☑ | Opus | **avec** | Ce que l'IA observe, le moteur l'enregistre |
| [V3.2-65](065-l-orientation-dans-la-personnalite.md) | ☑ | Opus | sans | L'orientation dans la personnalité |
| [V3.2-66](066-adr-le-moteur-ouvre-un-combat.md) | ☑ | Opus | sans | ADR : le moteur ouvre un combat en solo |
| [V3.2-67](067-le-combat-dans-le-rail.md) | ☑ | Opus | sans | Le combat dans le rail |
| [V3.2-68](068-l-initiative-dans-le-fil.md) | ☑ | Opus | sans | L'initiative dans le fil |
| [V3.2-69](069-demande-honoree-ne-sort-plus-dans.md) | ☑ | Sonnet | sans | « Demande honorée » ne sort plus dans la ligne du tour |
| [V3.2-70](070-une-attaque-demande-sa-cible-l.md) | ☑ | Opus | sans | Une attaque demande sa cible ; l'attaque à mains nues existe |
| [V3.2-71](071-l-outil-de-des-ne-s.md) | ☑ | Sonnet | sans | L'outil de dés ne s'ouvre plus après le résultat |
| [V3.2-72](072-la-page-wiki-d-un-pj.md) | ☑ | Opus | sans | La page wiki d'un PJ montre sa fiche, pas des titres vides |
| [V3.2-73](073-le-tour-d-un-pnj-en.md) | ☑ | Opus | **avec** | Le tour d'un PNJ en combat |
| [V3.2-74](074-moral-et-fin-du-combat.md) | ☑ | Opus | sans | Moral et fin du combat |
| [V3.2-75](075-le-personnage-a-terre-jets-contre.md) | ☑ | Opus | sans | Le personnage à terre : jets contre la mort, un allié qui stabilise |
| [V3.2-76](076-le-sort-de-qui-tombe-et.md) | ☑ | Opus | sans | Le sort de qui tombe, et la fin de la partie solo |
| [V3.2-77](077-le-butin-passe-chez-le-voleur.md) | ☑ | Opus | sans | Le butin passe chez le voleur, le capturé est enfermé |
| [V3.2-78](078-fin-de-partie-et-continuer-dans.md) | ☑ | Opus | **avec** | Fin de partie, et continuer dans le même monde |
| [V3.2-99](099-le-titre-bretteur-sans-record-de.md) | ☑ | Sonnet | sans | Le titre « Bretteur » sans record de dégâts |
| [V3.2-103](103-les-signes-distinctifs-en-liste-sur.md) | ☑ | Opus | sans | Les signes distinctifs, en liste sur la fiche |
| [V3.2-147](147-les-sorts-d-un-pnj-vus.md) | ☑ | Opus | sans | Les sorts d'un PNJ, vus puis nommés |
| [V3.2-154](154-l-aveu-d-un-pnj-et.md) | ☑ | Opus | **avec** | L'aveu d'un PNJ, et ce qui a changé son attitude |
| [V3.2-157](157-ce-que-le-personnage-fait-devant.md) | ☑ | Opus | **avec** | Ce que le personnage fait devant un PNJ change ce qu'il ressent |
| [V3.2-158](158-laisser-passer-des-annees-avant-de.md) | ☐ | Opus | **avec** | Laisser passer des années avant de reprendre |
| [V3.2-161](161-un-pnj-lance-un-sort.md) | ☑ | Opus | sans | Un PNJ lance un sort de sa fiche en combat |
| [V3.2-162](162-le-sort-de-zone-d-un-pnj.md) | ☑ | Opus | sans | Le sort de zone d'un PNJ touche tous ceux qui s'y trouvent |
| [V3.2-164](164-les-allies-dans-un-sort-de-zone.md) | ☑ | Opus | sans | Un PNJ compte ses alliés avant un sort de zone, et l'évocateur les épargne |
| [V3.2-214](214-la-carte-scene-ne-double-plus-le-bandeau.md) | ☑ | Sonnet | sans | La carte « Scène » ne double plus le bandeau |
| [V3.2-215](215-la-saison-une-seule-fois-dans-le-bandeau.md) | ☑ | Sonnet | sans | La saison une seule fois dans le bandeau |
| [V3.2-216](216-le-volet-personnage-ouvert-garde-son-cadre.md) | ☑ | Sonnet | sans | Le volet personnage ouvert garde son cadre et sa jauge de charge |
