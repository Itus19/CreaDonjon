# V3.2 — 7. La vie du monde

**Spécification :** [`specs/vie-du-monde.md`](../../../specs/vie-du-monde.md) · **Décision :** [ADR 0115](../../adr/0115-la-vie-du-monde-se-calcule.md)

Les gens ont une routine, des goûts et des façades ; la ville vit sans le personnage, selon sa taille et son régime. Tout se calcule à graine fixe, au moment d'une lecture que le jeu fait déjà : aucun tic de fond (`docs/QUOTAS.md`). Demandé le 26 novembre, après la séance où le hall de l'auberge restait le même après dix heures de sommeil.

**Ordre (décision de l'auteur) :** fusionner la PR #17 (ville en agrégat) ; puis V3.2-29 et 30 (noyau pur) ; puis V3.2-31 (la présence calculée dans le solo), V3.2-32 (l'agenda) ; puis la ville (V3.2-33, 34, 35, 39) et les absents (V3.2-38). En parallèle, à tout moment : V3.2-40 (franchise, intérêts, façades), V3.2-36 (le questionnaire), V3.2-37 (l'archétype sur la fiche).

## 1. Les gens

Spécification : `specs/vie-du-monde.md` §3 à §5, §9. Dépend de la PR #17.


## 2. La ville

Spécification : `specs/vie-du-monde.md` §6 à §8.


## 3. La psyché

Spécification : `specs/vie-du-monde.md` §10. Ne dépend pas de la PR #17.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-29](029-archetypes-de-vie-et-position.md) | ☑ | Opus* | sans | Archétypes de vie et `position()` |
| [V3.2-30](030-les-gens-attaches-a-un-lieu.md) | ☑ | Opus* | sans | Les gens attachés à un lieu |
| [V3.2-31](031-la-presence-calculee-dans-le-solo.md) | ☑ | Opus* | sans | La présence calculée dans le solo |
| [V3.2-32](032-l-agenda-exceptions-datees.md) | ☑ | Opus* | sans (avec pour vérifier) | L'agenda : exceptions datées |
| [V3.2-33](033-le-regime-d-une-ville.md) | ☑ | Opus* | sans | Le régime d'une ville |
| [V3.2-34](034-les-evenements-a-l-heure-autour.md) | ☑ | Opus* | sans | Les événements à l'heure autour du personnage |
| [V3.2-35](035-le-rattrapage-et-les-nouvelles-qui.md) | ☑ | Opus* | sans | Le rattrapage et les nouvelles qui voyagent |
| [V3.2-36](036-le-questionnaire-de-psyche-a-la.md) | ☑ | Opus* | sans | Le questionnaire de psyché à la Ultima IV |
| [V3.2-37](037-l-archetype-de-vie-sur-la.md) | ☑ | Sonnet* | sans | L'archétype de vie sur la fiche, déduit du métier |
| [V3.2-38](038-les-absents-temoignages-et-personnalites-publiques.md) | ☑ | Opus* | **avec** | Les absents : témoignages et personnalités publiques |
| [V3.2-39](039-un-evenement-non-remarque-se-decouvre.md) | ☑ | Opus* | sans | Un événement non remarqué se découvre plus tard |
| [V3.2-40](040-franchise-centres-d-interet-normes-et.md) | ☑ | Opus* | sans | Franchise, centres d'intérêt, normes et façades |
| [V3.2-45](045-le-nom-d-une-personne-calculee.md) | ☑ | Opus* | sans | Le nom d'une personne calculée, au premier contact |
| [V3.2-133](133-le-questionnaire-a-la-creation-dans.md) | ☑ | Sonnet* | sans | Le questionnaire à la création, dans tous les modes |
| [V3.2-134](134-la-synthese-de-la-psyche-et.md) | ☑ | Sonnet* | sans | La synthèse de la psyché et du caractère |
| [V3.2-135](135-les-questions-d-intimite.md) | ☑ | Opus* | sans | Les questions d'intimité |
| [V3.2-136](136-une-reponse-de-compromis-a-chaque.md) | ☑ | Opus* | sans | Une réponse de compromis à chaque dilemme |
| [V3.2-137](137-le-recit-tient-compte-de-l.md) | ☐ | Opus* | sans (avec pour vérifier) | Le récit tient compte de l'intimité du personnage |
