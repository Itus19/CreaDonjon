# ☑ V5-81 — Partir de rien : les peuples naissent de la terre, sans États ni fois de la carte · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Choix de l'auteur du 1er janvier 2027 : une émergence entière. Une fois le ticket fait, l'histoire d'un monde généré ne part plus des peuples, des États et des religions que le générateur avait placés : des peuples naissent à des berceaux, s'étendent avant la chronique, et tout le reste sort de la simulation (`specs/histoire-du-monde.md` §36, ADR 0233).

**À faire.**
- Tests d'abord, dans le noyau : le choix des berceaux, la terre de chaque peuple, le peuplement de départ (§36.2, §36.4).
- Le monde abstrait d'une carte générée : nos peuples (langue de noms, parenté, espèce, berceau), une foi populaire par peuple, aucun État, aucune guerre datée.
- L'état de départ de la simulation lit le peuplement ; les États naissent par la règle des États du passé.
- L'écran « Nouvelle partie » montre nos peuples pour le choix des espèces.
- Les bancs rejoués sur dix cartes du générateur ; invariants remplacés (§36.6).

**Lignes directrices (Fable).** À lire d'abord : §36 en entier, §35.6, §35.11, §34.5, §16.1, §22.2, §25.7 ; ADR 0233, 0227, 0214.

*Ordre de travail.*
1. **Les berceaux et les terres**, purs, dans `worldgen/terreDeLaCarte.ts` (l'effort et la propagation y sont depuis V5-17, les emplacements depuis V5-68). La mer se traverse ici, à quatre fois la distance : un paramètre de la propagation, pas une seconde fonction. Tests sur une petite carte à la main : deux plaines séparées par une chaîne donnent deux peuples, et la frontière suit la crête.
2. **Le monde abstrait** (`world.ts`) : `cradleSiteId` facultatif sur `zWorldCulture`. Le remplissage (`azgaar/import.ts`, le chemin `terreLibre` de V5-68) n'écrit plus ni États, ni `anchors`, ni religions de carte ; chaque emplacement reçoit le peuple de sa terre et la foi de ce peuple. La lecture par cellule de V5-68 disparaît de ce chemin.
3. **Les noms et les langues** : une base de noms par peuple (`baseDeNoms`), tirée à graine fixe sans remise ; `parentId` d'après le §36.3. Vérifier que `languesInitiales` et les langues de nommage (§16) ne supposent pas un peuple « de la carte ».
4. **Les espèces** (`azgaar/especesDesPeuples.ts`) : la liste des peuples montrée à l'écran est calculée avec la carte, avant l'histoire ; le tirage par présence voulue ne change pas. Les mœurs de départ : `moeursInitiales` avec les penchants, le berceau donnant les cinq emplacements lus.
5. **Le départ de la simulation** : `planPopulation` (`sim/population.ts`) reçoit, pour un monde à berceaux, les emplacements habités au départ et leur population (§36.4) à la place de son propre plan de départ ; les autres s'ouvrent aux fondations sur toute l'histoire. `planPolitique` (`sim/politique.ts`) part sans État de carte : vérifier que la boucle des « États du passé » suffit à en faire naître, et que les tableaux par État grandissent (`assurerTaillePolitique`). `religionsInitiales` : une foi par peuple, centre au berceau.
6. **Ce qui lit encore la société de la carte** : chercher `world.states`, `anchors`, `religions`, `regionId`, `notable`, `mapPopulation` dans `sim/` et `history/`, et dire dans ce ticket ce que chacun devient. **Si une couche ne peut pas démarrer sans État de carte, s'arrêter et demander** plutôt que d'en inventer un.
7. **Le banc** : dix cartes du générateur, 300 et 1 000 ans ; les invariants du §36.6 dans `sim/coherence/present.ts` ; `npm run test:lent`. Régler d'abord le rayon du peuplement (400 km) et le nombre de peuples, ensuite seulement les taux. Une histoire de 300 ans doit tenir le premier invariant du §35.8 : c'est le risque principal.
8. **Le garde-fou** : au troisième échec, l'ancien départ (la société de la carte générée), et l'écran le dit.

*Repères mesurés sur Anteau* (`carte-routes-et-accueil/prototype-berceaux.mjs`, hors dépôt) : 15 peuples, de 40 à 108 emplacements chacun ; effort médian d'un emplacement à son berceau 331 km, 598 pour le dixième le plus loin. Un ordre de grandeur, pas une cible.

*À ne pas faire.* Ajouter une couche à `COUCHES` ou simuler le peuplement année par année. Toucher à une carte importée ou à un monde existant (test à l'octet près). Donner un nom d'État, de dieu ou de ville qui vienne de la carte.

**Critères d'acceptation**
- [x] Dans un monde généré, aucun peuple, aucun État, aucune foi et aucun nom ne vient de la carte (un test le vérifie sur l'export d'essai) ; seules la terre et les bases de noms sont lues.
- [x] La même graine rend les mêmes peuples, les mêmes berceaux et la même histoire.
- [x] Sur dix cartes du générateur, à 300 et à 1 000 ans, les invariants des §34.5 (tels que remplacés), §35.8 et §36.6 tiennent, ou l'écart est expliqué et accepté par l'auteur.
- [x] Une carte importée et un monde créé avant rendent le même journal, à l'octet près.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-17, V5-68. V5-18 vient après.

**Ce qui a été fait** (2 janvier 2027, sans migration).
- **Les berceaux et les terres** : `berceauxDe` et `partagerLesPeuples` (`worldgen/terreDeLaCarte.ts`), une seule propagation, la mer à quatre fois la distance.
- **Le monde abstrait** : `azgaar/nosEmplacements.ts` n'écrit plus que nos peuples et leurs fois. Un test donne une tout autre société à la même terre et obtient le même monde, à l'octet près.
- **Le départ** : `planPopulation` peuple les emplacements à moins de 400 km d'effort du berceau, ouvre les autres aux colons et garde 8 % de terres sauvages.
- **L'écran** : le résumé d'un monde neuf compte des lieux où bâtir et des peuples à leurs berceaux ; la liste des peuples et de leurs espèces s'y montre aussi, et reste modifiable. « Celui de la carte » garde les peuples de la carte. Le message de repli dit que peuples, villes et frontières sont ceux de la carte.
- **La frise et la page d'une ville** disent qu'un berceau est plus vieux que la chronique.
- **Les bancs** : tableau au §36.6. Quarante créations sur quarante sortent de l'histoire. Deux cartes à 1 000 ans demandent un deuxième essai (un État qui tient 77 % des villes ; 86 % de villes passées d'un maître à un autre).

**Ce qui lisait la société de la carte** (point 6) :

| Donnée | Ce qu'elle devient |
|---|---|
| `world.states` | vide au départ. `initialState` ne garde que les États du passé ; le présent les réécrit (`mondeDuPresent`), et figures, récits et pages lisent ce présent |
| `anchors` | vide : aucune guerre imposée, et la durée demandée n'est plus allongée |
| `religions` | une foi populaire par peuple, centre au berceau ; courants et hérésies en naissent comme avant |
| `regionId` | les régions de 300 km de V5-68, inchangé |
| `notable` | un lieu sur douze, les plus grands ; le présent le recalcule avec les capitales |
| `mapPopulation` | absent au départ : la terre décide des tailles ; le présent y écrit la population atteinte |

Aucune couche n'a besoin d'un État de la carte pour démarrer.
