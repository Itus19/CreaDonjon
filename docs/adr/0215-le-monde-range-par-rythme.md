# 0215 — Le monde généré rangé par rythme d'écriture : la carte, ses pages, sa saison

**Date :** 2026-12-30
**Statut :** acceptée (V4-285). Prolonge les ADR 0109 (le bloc `generated_world`) et 0133 (la géométrie à part).

## Contexte

Tout le monde simulé tenait dans un bloc `generated_world` de la fiche de la frise : la carte, le résumé de l'histoire et l'instantané de la simulation. *Mesuré le 30 décembre* sur Anteau à 2 000 ans : **1 350 ko**, dont le monde abstrait 689 ko, le résumé 432 ko (son présent 181 ko) et l'instantané compressé 223 ko. Chaque saison rattrapée, chaque page née et chaque année de jeu récrivaient ces 1,35 Mo pour changer quelques octets (audit `docs/audit/2026-12-30-moteur-de-simulation.md` §4.2).

Le ticket pensait que la carte ne change jamais après l'import. Ce n'est pas le cas : le passage d'année récrit `world` (population et climat des villes, maîtres des États). Il y a donc trois rythmes, pas quatre : l'année, la page qui naît, la saison.

## Options

- **Un rangement par l'interface de stockage** (règle 24) : un fichier par partie. Il faut une migration et un nouveau chemin d'écriture, et cela sort la carte de la RLS des blocs. C'est trop pour gagner des octets.
- **Une table par partie du monde** : il faut une migration, et la copie d'une partie, la sauvegarde et l'export l'oublieraient.
- **Trois blocs de la même fiche** (retenue) : il ne faut ni migration (`block_type` n'est pas contraint en base) ni nouveau chemin. La copie, la sauvegarde, l'export et la RLS suivent d'office.

## Décision

1. **`generated_world`** garde le monde abstrait et le résumé de l'histoire **sans son présent**. Il s'écrit à l'import et au passage d'année. Il garde `places: []` et `factions: []`, si bien que son schéma ne change pas.
2. **`world_pages`** (« Pages du monde ») garde ce qui a déjà sa page : `places`, `factions`, `roads` (avec leurs relais), `ruinPages`, `fallenStates`, `figurePages`, `artefactPages`, `placePages`, `storyPages`. Il s'écrit seul quand une page naît.
3. **`world_season`** (« Saison du monde ») garde le présent de l'histoire (`present`) et l'instantané compressé (`simulation`). Il s'écrit seul à chaque saison rattrapée.
4. Les deux nouveaux blocs sont réservés au MJ (`GM_ONLY_BLOCK_TYPES`), hors palette et écartés des liens de partage.
5. **Lire** : les services lisent toujours le monde rassemblé, de la même forme qu'avant. `carteDesBlocs` (`src/server/services/carteDuMonde.ts`) le rassemble à partir des trois blocs lus en une requête, et `rangementDuMonde.ts` (noyau) range et rassemble. Quand un bloc des pages ou de la saison existe, c'est lui qui fait foi pour sa partie. La carte du joueur (`worldMap`) ne lit pas la saison.
6. **Un monde rangé à l'ancienne** n'a que `generated_world`, entier, et il se lit tel quel. À sa première écriture, les pages et la saison naissent d'abord, puis la carte se vide de ce qu'elles portent, sous sa version. Si la carte a changé entre-temps, les blocs nés s'effacent et le geste relit. Il n'y a pas de conversion en masse.
7. **L'ordre au passage d'année** : la saison d'abord, puis la carte. Son instantané dit l'année vécue, et il sert de verrou : un second onglet est refusé à cette écriture et ne fait pas passer l'année deux fois.
8. **Le marché** garde son calcul selon la version des trois blocs, puisqu'une famine change les prix à la saison.

## Conséquences

- Une saison écrit environ **404 ko** au lieu de 1 350, et une page qui naît environ **5 ko** au lieu de 1 350. L'année écrit toujours tout, soit 940 ko plus 404, une fois par année de jeu.
- Les lectures pèsent toujours autant : le moteur a besoin du monde entier pour presque chaque geste. La V5 (base sur le poste) lira ces blocs sans réseau.
- La cible de **150 ko** du résumé est récrite. Le résumé hors présent pèse 251 ko, dont 151 ko pour les 886 villes d'Anteau. Il ne s'écrit plus qu'une fois par an, et n'est plus récrit à chaque saison. Le présent, 181 ko, vit à part. Le revoir sous 150 ko demanderait de rogner la mémoire des villes : ce serait un autre ticket, à ouvrir quand une mesure de lecture le demandera.
- Deux rangements concurrents d'un même monde à l'ancienne peuvent laisser deux blocs de la saison le temps d'un effacement. Le plus ancien fait foi.
