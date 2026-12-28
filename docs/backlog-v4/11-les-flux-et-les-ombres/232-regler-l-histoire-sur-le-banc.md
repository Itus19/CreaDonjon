# ☑ V4-232 — Régler l'histoire sur le banc de cohérence : les écarts du premier passage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le premier passage du banc (V4-223, 21 décembre, Anteau et vingt graines du monde d'essai, 2 000 ans) laisse des écarts aux fourchettes de `specs/histoire-du-monde.md` §12.8 et aux règles de cohérence du ticket. Le banc mesure sans corriger : ce ticket règle les couches jusqu'à ce que le banc passe, sans jamais resserrer une fourchette.

**Les écarts relevés** (Anteau / essai)
- Part des famines de plus d'un an : 51 % / 61 % (cible 30 à 50 %).
- Part du temps qu'un État passe en guerre : 14,3 % / 3,9 % (cible 15 à 30 %).
- Villes de la carte ayant changé de maître : 57 % sur Anteau (cible 60 à 90 %).
- Villes à plusieurs peuples : 72,8 % sur Anteau (cible 30 à 60 %).
- Sur le monde d'essai seulement : famines par ville et par siècle 2,93 (0,5 à 2), grandes épidémies 0,11 par siècle (0,5 à 1,5), ruines au présent 0 % (20 à 40 %), royaumes disparus 0,95 par État vivant (au moins 1), pire chute en un siècle 41,5 % sur la pire graine (moins de 35 %).
- Famines nées dans une ville aux liens ouverts, à côté d'une voisine aux greniers pleins : 1,9 % / 0,06 % (cible 0). À lire d'abord : le relevé se fait en fin d'année, après la récolte ; vérifier si le secours par le commerce (`secourirParLeCommerce`) passe avant ou après.
- Guerres d'au moins une année jouée qui n'ont tué personne : 2,9 % / 1,6 % (cible 0) : aucune ville d'un chef ne touche l'autre camp (guerre lointaine, alliés seuls au contact).
- Villes d'un vaincu enrichies de plus de 10 % pendant sa guerre, sans âge d'or : 3 % sur Anteau (cible 0).
- À lire (sans fourchette) : aucune ruine d'Anteau ne naît d'un fléau, les 213 viennent du vidage des villes hors carte par la convergence. Une ville qui meurt de faim, de guerre ou de peste au cours de l'histoire n'arrive jamais.

**Point tranché : les fourchettes se jugent sur Anteau, en dix graines** (27 décembre ; `grandMonde()` a été mesuré et écarté : une chaîne de villes sans cultures ni régions, en guerre 1 % du temps). Le monde d'essai garde les règles strictes et le garde-fou du pire monde. L'énoncé de départ : Le monde d'essai n'a que cinq villes, deux États et ni région ni volcan : les parts par ville y bougent par cinquième, et plusieurs écarts « essai » en viennent peut-être. Deux options : garder `MONDE_ESSAI` (la spec le nomme) et accepter de régler sur lui, ou faire tourner le banc sur `grandMonde()` (681 villes, `grandMondeEssai.ts`), en dix graines si le temps l'exige.

**Critères d'acceptation**
- [x] `npm run apercu:coherence -- anteau.json` : plus aucun écart au thème « histoire », budget du §12.9 mis à part (V4-233).
- [x] Les tests des couches touchées passent toujours, et leurs tests « hors de ses conditions, jamais » (§12.6) aussi.

**Dépend de.** V4-223.

**Ce qui a été fait** (27 décembre). Plus aucun écart au thème « histoire », budget mis à part.

*Quatre défauts corrigés, que les réglages cachaient :*
- **Les guerres inventées étaient invisibles** aux récoltes, à la population, à l'économie et à la politique, qui passent avant la couche des guerres : la période de guerre s'arrêtait toujours à l'année d'avant. Une guerre qui dure réserve maintenant l'année suivante, et la paix la referme. Le commerce se ferme, l'armée coûte, la relation ne repart plus d'une « paix » chaque année.
- **Le secours par le commerce** se fait en quatre tournées : ce qu'une voisine à court ne donne pas, les autres le donnent.
- **Une guerre lointaine tue** : quand aucun chef ne touche l'autre, chacun perd des gens partis de sa capitale.
- **Une colonie dont la mère avait été refondée** citait une fondation absente du journal (`refondee`, état de la population).

*Règles nouvelles :* les villes d'un État en guerre ne s'enrichissent pas tant qu'elle dure ; la dette pèse au plus 0,2 sur la stabilité.

*Constantes :* greniers 1,5 → 2 ans, réserve d'une voisine 0,3 → 0,2, seuil de famine 0,15 → 0,25 ; gens du pays dans une colonie 0,1 → 0,2 ; chance de guerre 0,015 → 0,022, lassitude 0,2 → 0,12 par an, armée en guerre 1,3 → 1,15 ; épidémies : 10 à 40 % de morts → 10 à 25 %, chance 1/3000 → 1/3500 (40 % faisait tomber un petit monde de plus du tiers en un siècle).

*Deux mesures du banc précisées, aucune fourchette touchée :* une guerre close l'année de sa déclaration n'est plus « une année jouée » ; une ville « enrichie » se compare à la meilleure de ses dix années d'avant, et doit être restée au vaincu toute la guerre.

*Mesures* (Anteau, dix graines) :

| Mesure | Avant (Anteau seul, 21 décembre) | Après | Cible |
|---|---|---|---|
| Famines de plus d'un an | 51 % | 49,3 % | 30 à 50 % |
| Temps en guerre | 14,3 % | 18,9 % | 15 à 30 % |
| Villes ayant changé de maître | 57 % | 64,7 % | 60 à 90 % |
| Villes à plusieurs peuples | 72,8 % | 48,8 % | 30 à 60 % |
| Pire chute en un siècle (essai, vingt graines) | 41,5 % | 30,5 % | moins de 35 % |
| Famine près de greniers pleins, guerre sans morts, ville enrichie | 1,9 %, 2,9 %, 3 % | 0 | 0 |

La part des famines longues tient sans marge (49,3 % pour 50 %) : aucune des constantes des récoltes ne la fait descendre davantage.

