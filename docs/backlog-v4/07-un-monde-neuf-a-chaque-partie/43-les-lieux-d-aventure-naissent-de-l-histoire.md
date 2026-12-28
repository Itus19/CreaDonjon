# ☑ V4-43 — Les lieux d'aventure naissent de l'histoire · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les ruines existent dans la simulation, mais rien ne les relie à ce que le personnage explore. Une fois le ticket fait, chaque lieu d'aventure a une raison d'être là, et ce qu'on y trouve vient de ceux qui y ont vécu.

**À faire.**
- Dans `src/core`, tests d'abord : un lieu d'aventure naît d'un fait de l'histoire (mine épuisée, forteresse tombée, tombeau d'une lignée éteinte, ville vidée par une épidémie, repaire d'une puissance de V4-42, temple d'une religion disparue).
- Son **contenu** se déduit de son histoire, à graine fixe : qui l'a bâti (style, langue des inscriptions, V4-37), pourquoi il est vide, ce qui y est resté (les artefacts de V3.2-199 y ont leur place), ce qui s'y est installé depuis.
- Son **plan** se tire à la demande, comme les autres espaces (ADR 0132).
- Il naît au wiki quand on en entend parler ou qu'on le découvre, avec ce qu'on en dit (rumeur, légende déformée) puis ce qu'on y voit.
- Les dangers et les trésors prennent leurs chiffres dans les règles (règle 8).
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Chaque région explorée d'Anteau a un ou deux lieux d'aventure, chacun avec sa cause dans la frise (test).
- [x] Le même lieu retiré a la même histoire et le même contenu (test).
- [ ] En partie, ce qu'un présent raconte d'une ruine vient de son histoire, déformée ou non (vérification à la main).

**Dépend de.** V4-42 pour les repaires ; sinon rien.

**Ce qui a été fait** (27 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §19, écrite par Opus et non par Fable.
- **La naissance** (`history/lieuxAventure.ts`) : huit genres de lieux, un ou deux par région, chacun né d'un fait gardé dans la frise. Mesuré sur la vraie carte d'Anteau à 200, 500, 1 000 et 2 000 ans : aucune des 149 régions n'est vide, aucun lieu n'est sans cause. La carte n'étant pas dans le dépôt, le test passe sur un grand monde de 681 villes et 137 régions.
- **Le contenu** (`history/pagesDesLieux.ts`), déduit à graine fixe : bâtisseurs, inscriptions, restes, occupants, pièces, piège, artefacts.
- **En partie** (`server/services/lieuxAventure.ts`) : on en entend parler, on y va par la route, on y entre, on fouille et on prend ce qu'on a trouvé.
- **Critère à la main** : ce qu'un présent raconte vient de l'histoire du lieu, déformée ou non (testé dans le moteur) ; à relire en partie, avec les essais de l'auteur en fin de backlog.
- **Reste à d'autres tickets** : les repaires des puissances (V4-42) et les noms dans la langue du peuple (V4-37). Une créature qu'on a fuie ne garde pas le lieu pour une seconde visite.
