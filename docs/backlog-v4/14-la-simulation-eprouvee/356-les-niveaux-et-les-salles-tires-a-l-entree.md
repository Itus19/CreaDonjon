# ☑ V4-356 — Les niveaux et les salles tirés à l'entrée (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner une profondeur aux lieux d'aventure, d'après la conception [V4-291](291-concevoir-les-donjons-profonds.md) (`specs/histoire-du-monde.md` §32.2, §32.3, ADR 0210).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `profondeurDe(lieu, histoire, reglages)` : la table par genre, plafonnée par le réglage ; déduite, jamais gardée.
2. `niveauDe(lieu, rang)` : un graphe de cinq à neuf salles à graine fixe (une entrée, une descente, une boucle dès six salles, une seconde descente dès sept). Le niveau 1 garde les pièces fixes d'aujourd'hui.
3. Les vingt bâtisseurs, en données ; le contenu d'une salle d'après les trois questions ; les cinq rôles posés sur le graphe.
4. Les écarts, gardés avec la partie : leur format, leur relecture. **S'arrêter et demander** si cela exige un changement de schéma.
5. Le plan de chaque salle reste celui de l'ADR 0130 : ne rien doubler.
6. **Mesurer** le temps de tirage d'un niveau et l'écrire ici.

À ne pas faire : tirer un niveau avant qu'on y entre ; garder un niveau ; toucher aux sept valeurs gardées par lieu.

**Critères d'acceptation**
- [x] En réglage `plats`, un lieu est exactement celui d'aujourd'hui.
- [x] Deux entrées dans le même niveau donnent le même graphe ; les écarts s'y reposent.
- [x] Le temps de tirage est mesuré et écrit.

**Dépend de.** V4-43 (fait). À lire avec V5-10.

**Ce qui a été fait** (31 décembre). Rien au schéma SQL, aucune migration.
- **La profondeur** (`src/core/worldgen/history/donjons/profondeur.ts`) : `niveauxDeLHistoire` lit la table du §32.2, `profondeurDe` la plafonne d'après deux réglages du monde, `profondeur` (`plats` par défaut) et `lieuxProfonds` (`ordinaires` par défaut).
- **Le niveau** (`donjons/niveau.ts`) : `niveauDe(lieu, rang)` tire cinq à neuf salles, leurs passages (ouverts, fermés, cachés), les descentes et les cinq rôles. Le niveau 1 garde les pièces fixes, leur identifiant et leur piège.
- **Les vingt bâtisseurs** (`donjons/batisseurs.ts`), en données, et leurs phrases (`src/i18n/donjonsFr.ts`). Une salle dit qui l'a bâtie (portes, motifs, inscriptions, morts), pourquoi le lieu est tombé, et qui s'y est installé. Dans un niveau, une trace ne se dit qu'une fois et deux salles du même genre ne se décrivent pas pareil.
- **Ce qui est caché le reste** : `piecesDuNiveau` ne dit que ce qu'on voit. Le piège, un passage caché, l'occupant et le rôle d'une salle restent dans le `Niveau`, côté serveur (règle 5).
- **Les écarts** (`src/core/rules/donjonsEtat.ts`), dans `scene.donjons`, un champ facultatif de la scène : porte, passage, descente, salle vidée, occupant, énigme, piège, chose laissée. `avecLesEcarts` les repose sur le niveau retiré ; annuler un tour les défait.

**Mesuré** (Anteau, trois histoires de 1 000 ans, réglages `profonds` et `nombreux`, 950 niveaux) : un niveau et ses phrases se tirent en **0,06 ms** en médiane, 0,25 ms pour 99 niveaux sur 100, 2,1 ms au pire. Sur 587 lieux, 261 n'ont qu'un niveau par nature (camps, villages), 57 forteresses sur 62 n'en ont qu'un aussi : elles tombent jeunes.

**À savoir.**
- **Rien ne se voit encore en jeu** : descendre, la réglette de niveaux et les deux réglages à l'écran sont V4-359. D'ici là, ces réglages ne se posent qu'à la main dans le bloc du monde.
- Un lazaret a deux niveaux quand l'épidémie de cette année-là compte parmi les pires fléaux gardés de la ville : le nombre de morts n'est pas dans le résumé de l'histoire. Presque tous les lazarets d'Anteau en ont donc deux.
- Un niveau garde au plus 40 choses laissées (choix maison) ; au-delà, l'écart est refusé.
- L'énigme et l'occupant ont déjà leur écart ; ce qui les pose vient avec V4-357 et V4-358.
