# 0149 — La nature en réserves par contrée ; l'espèce naît à la découverte

**Date :** 2026-12-09
**Statut :** acceptée sur ses choix de contenu par l'auteur le 9 décembre 2026 (liste rédigée, plantes cultivées, noms du monde avec rappel ; V4-71) ; lève la limite « biome tempéré » du ticket G-5 de `specs/generation-du-monde.md` et précise sa décision G5 (ADR 0109) pour la faune et la flore.

## Contexte

L'auteur veut une faune et une flore simulées, sur tous les biomes de ses cartes (9 décembre 2026). Aujourd'hui, chercher à manger rend la même « nourriture » partout et en toute saison (`src/core/voyage/cueillette.ts`), les bêtes de la route viennent d'une table par terrain, et aucune plante n'existe. Le cap (`docs/CAP.md`) demande que le moteur simule et que l'IA ne fasse que raconter, sur un ordinateur portable.

## Options

- **A — Simuler les individus** (troupeaux, plants) sur la carte. Refusé : trop de calcul et d'état pour ce qui se voit en jeu.
- **B — Des tables fixes par biome**, sans état. Simple, mais rien ne s'épuise, rien ne répond au climat ni à l'histoire.
- **C — Des réserves par contrée et par famille, calculées ; seule la pression est gardée ; l'espèce se tire à la découverte.** Retenu.

Pour la donnée du catalogue :

- **D1 — Des fiches de règles en base** avec un type « élément du monde » (décision G5 de l'ADR 0109). Demande une migration et un éditeur avant le premier usage.
- **D2 — Des fichiers suivis par Git sous `data/nature/`, lus par le noyau.** Retenu pour commencer.

## Décision

1. **Neuf familles** de réserve (`small_game`, `big_game`, `predators`, `fish`, `fruits`, `roots`, `mushrooms`, `herbs`, `wood`) et **cinq niveaux** (rien, rare, ordinaire, abondant, foisonnant).
2. **La contrée** est le pays autour d'un site de la carte. Son niveau se **recalcule** d'après le biome, le relief, le climat du lieu à la date, la météo récente et l'année de la région (règle 16). **Seule la pression** (ce qui a été prélevé) se garde, et elle s'efface avec le temps.
3. **L'espèce** (plante, gibier) naît au moment où l'on cherche, par tirage à graine fixe dans le catalogue du biome et de la période (ADR 0104). Sa page naît dans le wiki de la partie à la découverte.
4. **Le catalogue couvre les treize biomes** dès le départ. La flore est faite d'espèces réelles : Wikidata donne l'identifiant et les noms (CC0) ; biome, période, usages et signes sont rédigés pour le jeu. La faune est celle du SRD, avec un habitat maison, plus le petit gibier sans fiche de combat.
4 bis. **Les plantes cultivées** entrent au même catalogue : elles nomment ce qu'une région cultive et nourrissent l'économie des denrées (ADR 0150). **Chaque monde donne son nom** à une espèce, tiré à graine fixe dans la langue de nommage du lieu (V4-37) ; la page garde le rappel de la plante réelle, et un réglage de partie permet les vrais noms.
4 ter. **La magie altère, elle n'ajoute pas d'espèces** : chaque contrée a une empreinte magique recalculée d'après le monde et son histoire (sources naturelles, guerres de mages, puissances, artefacts), avec une teinte ; une plante ou une bête y a une petite chance d'être altérée. Propriété fixe par monde et par espèce : le plus souvent l'usage de base en mieux, rarement une propriété tirée dans une table fermée. Les bêtes altérées sont les formes géantes du SRD. Les dinosaures vivent dans des terres perdues ; des fossiles affleurent ailleurs.
5. **La donnée vit sous `data/nature/`** et le noyau la lit ; pas de migration. Le type de fiche « élément du monde » attend le besoin d'éditer une plante à l'écran.
6. **Les chiffres viennent des règles** : un usage pointe une règle existante (nourriture, gabarit de poison, recette d'objet), il ne porte pas ses propres valeurs (règle 8).
7. **L'IA ne nomme ni n'invente** aucune espèce : le moteur lui donne un ou deux détails de nature vrais, selon le cran de la machine (ADR 0148).

## Conséquences

- La cueillette, la chasse et la pêche deviennent des gestes distincts qui puisent dans une réserve ; un lieu surexploité s'épuise et se refait.
- Les rencontres, les étals et le récit lisent la même réserve : une seule source de vérité.
- L'histoire du monde gagne une couche « nature » qui réagit au climat, aux famines et aux guerres.
- Deux tables maison à faire relire par l'auteur : l'abondance de base (13 biomes × 9 familles) et l'habitat des bêtes du SRD.
- La pression se garde dans l'état de la scène de la partie (`prelevements`, V4-75), à côté des ventes récentes (ADR 0186) : par contrée et par famille, seulement quand elle n'est pas nulle, sans migration.
- Détail : `specs/faune-et-flore.md`.
