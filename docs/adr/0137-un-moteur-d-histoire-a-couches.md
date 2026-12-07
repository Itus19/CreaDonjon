# ADR 0137 — Un moteur d'histoire à couches, pas à pas annuel

**Statut** : acceptée (7 décembre 2026, V3.2-185). Choix de l'auteur : présent tenu (A), le wiki reçoit l'histoire avec ses figures (c), le moteur tourne aussi à chaque année de jeu (2) ; `specs/histoire-du-monde.md` §2. Prolonge l'ADR 0109 (la génération du monde démarre) et l'ADR 0135 (le monde vit pendant l'absence).

## Contexte

L'auteur veut une histoire du monde vraiment simulée sur l'âge choisi (300 à 2 000 ans) : montée et chute des États, économie, guerres aux effets réels, migrations, climat, catastrophes. Le simulateur actuel (`history/simulate.ts`) ne tire que des fondations, des guerres sans effet et des fins de règne ; les populations et les frontières ne bougent jamais ; son plafond de 500 événements écarte, à 2 000 ans, toutes les fins de règne et deux tiers des fondations ; ses tirages s'enchaînent dans un seul générateur. Il tourne en 12 ms pour 2 000 ans.

## Options

- **Passé libre, présent tenu (A).** Pas annuel avec des causes ; dans les derniers 15 % de la durée, le hasard est orienté vers le présent de la carte, puis un règlement explicite et daté fait le reste. **Choisie par l'auteur le 7 décembre.**
- **Monde libre (B).** Même pas annuel, sans convergence ; la simulation redessine les États sur le relief d'Azgaar.
- **À rebours (C).** On part du présent et on remonte : le présent est garanti, mais les causes se lisent mal et rien n'est partagé avec l'après-présent.

## Décision

1. Un **état du monde numérique** (régions, villes, États, peuples, fléaux) avance **année par année** ; les couches passent dans un ordre fixe : climat, récoltes, catastrophes, population et migrations, économie, politique et guerre, figures (`lineages.ts`, puis généraux, chefs de révolte, fondateurs, héros, V3.2-200).
2. **Une graine par couche et par année** (`deriveSeed(seed, "history:<couche>", année)`) : une couche ajoutée ne change pas les autres.
3. **Le tamis** choisit ce que la frise garde, avec une couverture par siècle ; le reste se recalcule depuis la graine, jamais stocké. Pas de table nouvelle : la frise et le bloc `generated_world`.
4. **Le même pas** sert après le présent (absence, puis année de jeu), sans convergence ; il remplace `guerresApres.ts`.
5. **TypeScript pur** dans `src/core/worldgen/history/sim/`, exécuté dans un Web Worker à l'import (jamais dans une route) ; budget 3 s pour 2 000 ans sur Anteau.

## Conséquences

- Les chroniques des mondes déjà créés ne changent pas : elles sont figées dans leur frise (ADR 0109). Seuls les mondes créés après V3.2-186 ont la nouvelle histoire.
- `simulateHistory` garde sa signature et son type `Chronicle` pour l'import et le tamis des intrigues ; son contenu change.
- L'import Azgaar lit davantage de la carte (climat, relief, fleuves, volcans, provinces, biens, diplomatie).
- Les fréquences sont des réglages à mesurer, dits dans la spec, pas des constantes figées.

## Précisions du 7 décembre (lignes directrices, spec §12)

- **Fable conçoit, Opus code** (choix de l'auteur) : les règles communes sont au §12 de la spec, les lignes directrices de chaque couche dans son ticket.
- **L'ordre des couches** : climat, catastrophes, récoltes, population, économie, politique, règnes, puis la convergence. Les catastrophes passent avant les récoltes.
- **La capacité d'une ville est 1,15 fois sa population de la carte** : la population croît vers elle, la famine naît quand on la dépasse, et la convergence n'a presque rien à forcer.
- **L'état se sérialise tel quel** (tableaux indexés, ni `Map` ni `Set`) pour reprendre le pas après le présent ; les couches locales avancent d'une fraction d'année pour le rattrapage à la saison.
- **Des États du passé existent dès le départ**, et un État de la carte peut naître en cours d'histoire : sans cela, aucun royaume ne peut avoir disparu.
