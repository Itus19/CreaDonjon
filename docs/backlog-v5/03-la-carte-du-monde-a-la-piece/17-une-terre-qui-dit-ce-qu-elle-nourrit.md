# ☑ V5-17 — Une terre qui dit ce qu'elle nourrit : la capacité d'accueil par cellule · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, la fertilité d'un endroit est un croisement de champs (à la manière de Dwarf Fortress), avec un drainage déduit de la pente et de l'eau, et c'est elle qui dit où l'on vit nombreux.

**À faire.**
- Tests d'abord, dans `src/core/worldgen/milieu.ts` : la capacité d'une cellule d'après V5-9 et les lignes directrices de V5-16.
- L'histoire, les réserves de nature, la production des denrées et la contrée lisent cette seule mesure.
- Dans un monde généré, les fondations et la croissance des villes la suivent. Une carte dessinée par l'auteur garde ses villes.
- Banc de cohérence relancé ; écarts dits.

**Critères d'acceptation**
- [x] Un marais, une plaine à blé et un versant sec de même biome n'ont pas la même capacité.
- [x] Les fourchettes du banc tiennent, ou l'écart est expliqué et accepté par l'auteur.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Lignes directrices (Fable, V5-16).** À lire d'abord : `specs/histoire-du-monde.md` §35.1, §35.3, §35.4, §35.5, §35.8, §35.9 ; ADR 0227.

*Ordre de travail.*
1. **Mesurer avant de coder** : rejouer le prototype (`carte-routes-et-accueil/prototype-anteau.mjs`, fichiers du projet) sur trois cartes du générateur de l'app. Si la capacité médiane d'un emplacement sort de 3 000 à 7 000, régler la constante de la bonne terre (12,5), et le dire.
2. **La mesure pure**, tests d'abord (`milieu.test.ts`) : `Lieu` gagne `relief`, `eauVoisine`, `marais` (facultatifs) ; `fertiliteDe` rend le point 6 du §35.3 quand `relief` est là, et **l'ancien calcul exactement** sinon (un test compare à des valeurs figées d'aujourd'hui). Une fonction de plus, `accueilDe(lieu)`, en personnes par km² (point 7). La table `SOL` ne sert plus qu'à l'ancien calcul. Les six exemples du tableau du §35.3 sont des tests, à 0,5 près.
3. **Les champs et les pays**, dans un fichier neuf du noyau (`worldgen/terreDeLaCarte.ts`), depuis `MapGeometryBlockData` : les champs par cellule (le voisinage se déduit des sommets partagés, comme pour la côte dans `climatDeLaCarte.ts`), l'effort d'un pas (§35.6 ; il servira aussi à V5-18 : l'exporter), la propagation depuis tous les emplacements à la fois, le terroir de chacun. Un tas binaire écrit à la main suffit ; aucune dépendance. Budget : 50 ms sur une carte de 5 000 cellules.
4. **Le monde abstrait** (`world.ts`) : `land` facultatif sur `zWorldSite` et `zWorldFreeSite` (`relief`, `eauVoisine`, `marais`, `terroir`), et le drapeau `terreLibre` (littéral `true`, facultatif). L'import (`azgaar/import.ts`, `geometry.ts`) écrit `land` pour toute carte qui garde son climat par cellule ; le choix des emplacements libres lit l'accueil à la place de `cell.pop`. `terreLibre` se pose là où `presentLibre` se pose, et nulle part ailleurs. Le monde abstrait est gardé dans un bloc JSON : **aucune migration attendue** ; si l'une se révèle nécessaire, s'arrêter et demander.
5. **La simulation** (`sim/monde.ts`, `indexerMonde`) : avec `terreLibre`, `capacite[i] = terroir ÷ 6` pour toute ville et tout emplacement libre ; sous 300, l'emplacement ne se fonde pas. Le classement et le glissement du §17.2 ne tournent pas (ils ne tournent déjà plus au présent libre pour le glissement : vérifier). La règle de la capitale va dans `plafondDeLaVille` (`sim/population.ts`), derrière le drapeau.
6. **Les lecteurs** : la réserve de nature, la production des denrées et `contree/sol.ts` lisent `fertiliteDe` et suivent sans rien changer d'autre que le `Lieu` qu'ils construisent. `partagerLesRuraux` (`contree/monde.ts`) est remplacé par la règle des campagnes du §35.4.
7. **Le banc** : les trois premières lignes du tableau du §35.8 entrent dans `sim/coherence/` ; « la plus grande ville sur la médiane » rejoint `INVARIANTS_DU_PRESENT`. Relancer `npm run apercu:coherence` et `npm run apercu:present`, dire les écarts dans ce ticket.

*À ne pas faire.* Lire la géométrie dans le pas annuel. Garder la capacité ou la fertilité (seul `terroir` est un fait gardé, ADR 0227 point 4). Toucher aux routes (V5-18). Changer une partie existante : un test rejoue un monde sans `land` et compare son journal à l'octet près, comme V4-266.

*S'arrêter et demander* si une fourchette du §12.8 ou du §34.5 ne tient plus après deux réglages, ou si la règle de la capitale ne suffit pas à tenir « 4 à 25 fois la médiane ».

*Choix de l'auteur (1er janvier 2027) : B.* Les emplacements seront les nôtres (V5-68, juste après ce ticket). Ce ticket se fait sur les emplacements d'aujourd'hui, sans toucher au choix des emplacements libres (le point 4 n'écrit que `land` et le drapeau) : V5-68 remplace leur source et règle le banc. Ne pas passer de temps à régler ici ce que V5-68 rejouera : tenir les fourchettes, dire les écarts.

**Dépend de.** V5-9, V5-16 (fait, oui de l'auteur donné le 1er janvier 2027), et le banc de partie entière (V4-262).

**Ce qui a été fait** (1er janvier 2027, sans migration).
- **La mesure** : `fertiliteDe` croise les champs quand la pente est connue, sinon l'ancien calcul (valeurs figées dans un test) ; `accueilDe` en tire des personnes par km². Les six exemples du §35.3 sont des tests.
- **La carte** : `terreDeLaCarte.ts` (champs, effort d'un pas, pays, terroir) ; 40 à 85 ms sur Anteau, 70 ko de plus dans le monde abstrait. `land` est écrit par `azgaar/mondeDeLaCarte.ts`, `terreLibre` avec `presentLibre`.
- **La simulation** : capacité = terroir ÷ 6, rien sous 300 personnes, et la capitale nourrie par ses villes. Cette dernière règle vit dans `terres.ts` et non dans `plafondDeLaVille` : posée sur le seul plafond, elle affamait la capitale chaque année.
- **Les lecteurs** : réserve de nature, denrées, contrée (sol, métiers, campagnes), savoirs, ville ajoutée par le MJ.
- **Mesure préalable** : la constante 12,5 est gardée. Sur les emplacements d'Azgaar, la capacité médiane va de 282 à 7 689 selon l'échelle de la carte ; avec ceux de V5-68, de 2 905 à 7 509.
- **Le banc** : chiffres au §35.8. Un seul réglage (qui existe à l'an zéro). Écarts restants, tous laissés à V5-68 : à 1 000 ans, trois mondes sur quinze juste sous 0,35 de remplissage et une graine d'Anteau à 41 fois la médiane (baisser le plafond de la capitale de quatre à trois fois n'y change rien) ; une carte d'un kilomètre par unité, trop peu agitée. Le garde-fou les rejoue.
- **Rien ne bouge ailleurs** : sur le monde d'essai, le grand monde et Anteau sans `land`, avec et sans présent libre, 600 ans d'histoire ont la même empreinte que `master` ; de même pour la contrée.
- **À savoir** : une plaine plate au bord d'un fleuve sous une pluie forte est noyée, donc moins nourricière que sa voisine sans fleuve ; c'est la règle du §35.3.
