# Backlog V3.2 — 13. Les intrigues et la destinée

Question de l'auteur (28 novembre) : faut-il un générateur d'intrigues, à côté de l'histoire du monde à la Dwarf Fortress, pour faire naître des quêtes qui aient de la profondeur sans tomber dans l'excès ? Et faut-il des réglages en début de partie pour doser les intrigues et dire à quel point le personnage a une destinée ?

Proposition acceptée par l'auteur le 28 novembre (fil « Concevoir le générateur d'intrigues ») : des **intrigues à étapes, décrites en données**, dont le moteur choisit les rôles parmi les vrais PNJ et qu'il fait avancer seul ; l'IA les nomme et les raconte. Le document de travail, avec l'inventaire, les jeux étudiés et les trois architectures comparées : https://claude.ai/artifact/KMTZHBYc5eu5L53zZ1MgjR

## Ce qui existe (vérifié le 28 novembre)

- **La place est réservée, vide** : `specs/vie-du-monde.md` §6.1 retient « des intrigues à plusieurs étapes, avec un avancement par semaine, qui éclatent en événement visible » (Crusader Kings), sans les concevoir.
- **Les quêtes** (V3.2-94, 95, en cours) naissent seulement quand l'IA en propose une dans le récit : rien ne les relie à la chronique ni aux envies des PNJ.
- **Les motifs** : les aspirations du bloc `personality` (`src/core/schemas/blocks/personality.ts`) sont du texte libre. Le moteur ne peut pas distribuer un rôle d'après un texte libre.
- **Les briques réutilisables** : la chronique couche 1 (`src/core/worldgen/history/`), les relations et la généalogie, la psyché et `applyDelta` (effets amortis), les découvertes et les indices (V3.2-81 à 87, ADR 0118), le savoir des PNJ (ADR 0122), le modèle « liste fermée choisie par le moteur, l'IA raconte » du moral en combat (ADR 0122), le régime d'une ville (V3.2-33) et les événements (V3.2-34, 35), spécifiés mais pas construits.

## Les décisions de la proposition

- **Une intrigue est un gabarit écrit en données** : des rôles (instigateur, cible, complice, victime), un motif tiré d'une liste fermée, des conditions de distribution des rôles, et trois à cinq étapes. Chaque étape a une durée, des effets bornés et des indices découvrables.
- **Le moteur distribue les rôles** parmi les PNJ qui remplissent les conditions (comme Wildermyth), à graine fixe, puis **fait avancer** l'intrigue d'une étape par semaine (comme les manigances de Crusader Kings), même loin du personnage. Une intrigue que personne n'arrête aboutit.
- **Une quête est le point de contact** entre une intrigue et le personnage : il trouve un indice, ou un PNJ du casting vient chercher de l'aide.
- **L'IA nomme et raconte, rien de plus** : un habillage en JSON à la naissance de l'intrigue, puis la narration. Elle ne décide ni qu'une intrigue existe, ni qu'elle avance (règles 8 et 9, ADR 0104).
- **Deux réglages de partie**, au lancement (V3.2-91) et en cours de route (V3.2-105) : la **densité d'intrigues** (paisible, ordinaire, tumultueuse) et la **destinée** (anonyme, remarquable, héroïque, élu·e). La destinée ne touche jamais aux dés. Un changement vaut pour l'avenir et ne supprime aucune intrigue en cours.

## Ordre recommandé

V3.2-107 (spec et ADR) d'abord. Puis V3.2-108 et 110 (noyau pur, sans base ni IA, testables en millisecondes), qui peuvent commencer tout de suite. V3.2-109 attend le régime d'une ville (V3.2-33). Puis 111 (habillage) et 112 (le contact avec les quêtes, après V3.2-94). V3.2-113 (les réglages) suit l'écran de nouvelle partie. V3.2-114 (le fil rouge) après 108. V3.2-115 attend les couches 2 et 3 de l'histoire.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-107](107-la-spec-des-intrigues-et-son.md) | ☑ | Opus | sans | La spec des intrigues et son ADR |
| [V3.2-108](108-noyau-le-gabarit-le-motif-et.md) | ☑ | Opus | sans | Noyau : le gabarit, le motif et la distribution des rôles |
| [V3.2-109](109-noyau-l-avancement-chaque-semaine-les.md) | ☑ | Opus | sans | Noyau : l'avancement chaque semaine, les effets et les indices |
| [V3.2-110](110-la-banque-des-gabarits-de-depart.md) | ☑ | Opus | sans | La banque des gabarits de départ |
| [V3.2-111](111-l-habillage-d-une-intrigue-par.md) | ☑ | Opus | **avec** | L'habillage d'une intrigue par l'IA |
| [V3.2-112](112-le-contact-une-quete-nee-d.md) | ☑ | Opus | **avec** | Le contact : une quête née d'une intrigue |
| [V3.2-113](113-les-reglages-densite-d-intrigues-et.md) | ☑ | Sonnet | sans | Les réglages « densité d'intrigues » et « destinée » |
| [V3.2-114](114-le-fil-rouge-des-destinees-heroique.md) | ☑ | Opus | **avec** | Le fil rouge des destinées héroïque et élu·e |
| [V3.2-115](115-trouver-des-intrigues-dans-la-chronique.md) | ☑ | Opus | sans | Trouver des intrigues dans la chronique (tamisage) |
| [V3.2-121](121-les-indices-a-portee-des-sens.md) | ☑ | Opus | sans | Les indices à portée des sens |
| [V3.2-144](144-un-chapitre-du-fil-rouge-s.md) | ☑ | Opus | sans | Un chapitre du fil rouge s'ouvre aussi à l'arrivée dans une ville |
| [V3.2-145](145-annuler-ce-tour-defait-ce-que.md) | ☑ | Opus | sans | « Annuler ce tour » défait ce que le moteur a fait vivre pendant le tour |
| [V3.2-146](146-l-histoire-du-monde-figures-maisons.md) | ☑ | Opus | sans | L'histoire du monde : figures, maisons et trahisons (couches 2 et 3) |
