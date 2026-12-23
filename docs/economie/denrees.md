# Les familles de denrées

**Statut :** tables rédigées par Fable le 9 décembre 2026 (V4-83), relues et validées par l'auteur le même jour. Format et calculs : `specs/economie-des-denrees.md`. Ces tables sont la source des données de V4-84 et V4-85.

## 1. Les seize familles

| Clé | En clair | Ce qu'elle contient |
|---|---|---|
| `grain` | Grain | céréales, farine, pain, rations, fourrage |
| `meat` | Viande | viande, gibier, graisse, suif |
| `fish` | Poisson | poisson frais, séché ou salé, coquillages |
| `produce` | Fruits et légumes | fruits, légumes, huile, miel, sucre |
| `salt` | Sel | le sel, et ce qui se conserve grâce à lui |
| `spices` | Épices et herbes | épices, herbes de cuisine, encens |
| `drink` | Boissons | vin, bière, cidre, eau-de-vie, thé |
| `timber` | Bois | bois d'œuvre et de chauffe, poix, objets en bois, bateaux |
| `stone` | Pierre | pierre, marbre, argile, sable |
| `iron` | Métaux communs | fer, cuivre, étain, bronze ; armes, armures, outils |
| `precious` | Métaux précieux | or, argent, gemmes, perles, ambre, ivoire |
| `cloth` | Étoffes | laine, lin, chanvre, coton, cuir, fourrures, cordes |
| `craft` | Ouvrage fin | verre, papier, encre, livres, serrures, instruments |
| `luxury` | Luxe | soie, parfums, beaux habits, teintures rares |
| `livestock` | Bêtes | montures, bétail, bêtes de somme |
| `remedies` | Remèdes | potions, antidotes, poisons, trousses de soin |

## 2. La production de chaque biome

De 0 (rien) à 4 (beaucoup) : ce que la campagne et le sol d'une ville de ce biome produisent, avant le relief, les ressources particulières (V4-40) et le commerce.

| Biome | grain | meat | fish | produce | salt | spices | drink | timber | stone | iron | precious | cloth | craft | luxury | livestock | remedies |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Côtes et mer | 1 | 1 | 4 | 1 | 4 | 0 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 1 | 1 |
| Désert chaud | 1 | 1 | 0 | 2 | 3 | 2 | 0 | 0 | 2 | 1 | 2 | 1 | 1 | 2 | 2 | 1 |
| Désert froid | 1 | 2 | 0 | 1 | 2 | 1 | 0 | 0 | 2 | 2 | 2 | 2 | 1 | 1 | 3 | 1 |
| Savane | 2 | 3 | 1 | 2 | 1 | 2 | 1 | 1 | 1 | 1 | 2 | 2 | 1 | 2 | 3 | 2 |
| Prairie | 4 | 3 | 1 | 3 | 0 | 1 | 3 | 1 | 1 | 1 | 0 | 3 | 2 | 1 | 4 | 2 |
| Forêt tropicale à saison sèche | 3 | 2 | 2 | 3 | 0 | 4 | 2 | 4 | 1 | 1 | 2 | 3 | 2 | 3 | 2 | 3 |
| Forêt tempérée de feuillus | 3 | 3 | 2 | 3 | 0 | 1 | 3 | 4 | 2 | 2 | 1 | 2 | 3 | 1 | 3 | 3 |
| Forêt tropicale humide | 2 | 2 | 3 | 4 | 0 | 4 | 1 | 4 | 0 | 0 | 2 | 1 | 1 | 3 | 1 | 4 |
| Forêt humide tempérée | 2 | 2 | 4 | 2 | 0 | 0 | 2 | 4 | 1 | 1 | 1 | 1 | 2 | 0 | 2 | 2 |
| Taïga | 1 | 3 | 3 | 1 | 0 | 0 | 1 | 4 | 1 | 2 | 1 | 3 | 1 | 1 | 1 | 2 |
| Toundra | 0 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 2 | 0 | 1 | 2 | 1 |
| Glacier | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| Marais et zones humides | 2 | 1 | 4 | 2 | 1 | 1 | 1 | 2 | 0 | 1 | 0 | 2 | 1 | 0 | 1 | 3 |

**Les corrections du relief**

- Côte : `fish` au moins 3, `salt` au moins 3.
- Fleuve : `fish` +1, `grain` +1 ; dans un désert, `produce` +1.
- Collines : `stone` +1, `iron` +1, `drink` +1 (vignes), `livestock` +1.
- Montagne : `stone` +2, `iron` +2, `precious` +1 ; `grain` −2, `produce` −1.
- `craft` et `luxury` suivent aussi la taille et la richesse de la ville, pas seulement le sol : une capitale fabrique ce qu'un hameau achète.
- Les familles sauvages (`meat`, `fish`, `produce`, `spices`, `timber`, `remedies`) sont corrigées par les réserves de la nature (`docs/nature/faune.md` §4).

Le code (V4-84, `src/core/economie/familles.ts`) recopie cette table. La famille `drugs`, ajoutée après elle (V4-213), n'y a pas de colonne : elle prend la valeur des remèdes en attendant le catalogue de la nature (V4-74).

Les plantes cultivées donnent un nom à ces chiffres : la table « Les plantes cultivées » de `docs/nature/flore.md` dit, par biome, ce qui se cache derrière `grain` (blé, riz, millet…), `drink` (vigne, houblon, thé…), `produce` et `cloth`.

## 3. La famille de chaque objet d'équipement du SRD 2024

Les 206 objets de `data/srd/srd-2024.json` ont tous leur famille (vérifié par script le 9 décembre 2026). Un objet composite prend sa matière principale : une épée suit le fer, un arc le bois, une armure de cuir les étoffes.

| Famille | Nombre | Objets (clés du SRD) |
|---|---|---|
| `iron` métaux communs | 61 | `battleaxe`, `flail`, `glaive`, `greataxe`, `greatsword`, `halberd`, `handaxe`, `lance`, `light-hammer`, `longsword`, `mace`, `maul`, `morningstar`, `pike`, `rapier`, `scimitar`, `shortsword`, `sickle`, `spear`, `trident`, `warhammer`, `war-pick`, `dagger`, `dart`, `javelin`, `breastplate`, `chain-mail`, `chain-shirt`, `half-plate-armor`, `plate-armor`, `ring-mail`, `scale-mail`, `splint-armor`, `shield`, `ball-bearings`, `caltrops`, `chain`, `crowbar`, `grappling-hook`, `hunting-trap`, `manacles`, `pot-iron`, `spikes-iron`, `shovel`, `bell`, `rod`, `tinderbox`, `climbers-kit`, `needles`, `bolts`, `bullets-firearm`, `bullets-sling`, `smiths-tools`, `masons-tools`, `carpenters-tools`, `tinkers-tools`, `cobblers-tools`, `leatherworkers-tools`, `cooks-utensils`, `glassblowers-tools`, `woodcarvers-tools` |
| `timber` bois | 33 | `club`, `greatclub`, `quarterstaff`, `longbow`, `shortbow`, `blowgun`, `arrows`, `light-crossbow`, `heavy-crossbow`, `barrel`, `bucket`, `chest`, `ladder`, `pole`, `torch`, `staff`, `wand`, `yew-wand`, `potters-tools`, `weavers-tools`, `cart`, `wagon`, `sled`, `chariot`, `carriage`, `rowboat`, `keelboat`, `longship`, `galley`, `sailing-ship`, `warship`, `ram-portable`, `block-and-tackle` |
| `cloth` étoffes, cuir, fibres | 28 | `padded-armor`, `leather-armor`, `studded-leather-armor`, `hide-armor`, `backpack`, `bedroll`, `blanket`, `clothes-travelers`, `robe`, `costume`, `net`, `pouch`, `sack`, `rope`, `string`, `tent`, `waterskin`, `quiver`, `whip`, `sling`, `saddle-military`, `saddle-riding`, `saddle-exotic`, `case-crossbow-bolt`, `case-map-or-scroll`, `basket`, `component-pouch`, `parchment` |
| `craft` ouvrage fin (verre, papier, mécanismes, instruments) | 45 | `bottle-glass`, `flask`, `vial`, `jug`, `lamp`, `lantern-bullseye`, `lantern-hooded`, `lock`, `magnifying-glass`, `mirror`, `spyglass`, `book`, `spellbook`, `paper`, `ink`, `ink-pen`, `map`, `signal-whistle`, `bagpipes`, `drum`, `dulcimer`, `flute`, `horn`, `lute`, `lyre`, `pan-flute`, `shawm`, `viol`, `dice`, `dragonchess`, `playing-cards`, `three-dragon-ante`, `disguise-kit`, `forgery-kit`, `navigators-tools`, `thieves-tools`, `musket`, `pistol`, `hand-crossbow`, `alchemists-supplies`, `brewers-supplies`, `calligraphers-supplies`, `cartographer-tools`, `jewelers-tools`, `painters-supplies` |
| `precious` métaux précieux et gemmes | 5 | `amulet`, `emblem`, `reliquary`, `crystal`, `orb` |
| `luxury` luxe | 2 | `clothes-fine`, `perfume` |
| `remedies` remèdes, potions, poisons | 9 | `antitoxin`, `healers-kit`, `herbalism-kit`, `potion-of-healing`, `poison-basic`, `poisoners-kit`, `acid`, `alchemists-fire`, `holy-water` |
| `spices` épices et herbes | 1 | `sprig-of-mistletoe` |
| `grain` | 2 | `rations`, `animal-feed-1-day` |
| `meat` viande, graisse | 1 | `candle` |
| `produce` fruits, légumes, huile | 1 | `oil` |
| `livestock` montures et bêtes | 8 | `camel`, `mastiff`, `pony`, `mule`, `elephant`, `warhorse`, `horse-riding`, `horse-draft` |
| lot : la somme de ses objets | 7 | `burglars-pack`, `diplomat-pack`, `dungeoneer-pack`, `entertainers-pack`, `explorers-pack`, `priests-pack`, `scholars-pack` |
| service : hors denrées | 1 | `stabling-1-day` |
| magie : hors marché (voir §6) | 2 | `spell-scroll-cantrip`, `spell-scroll-level-1` |

## 4. Les rubriques de la carte des prix

| Rubrique (`PRICE_LIST_GROUPS`) | Famille |
|---|---|
| `lodging` | service : hors denrées (suit la richesse de la ville, comme aujourd'hui) |
| `starters`, `mains`, `desserts` | celle du plat : `grain`, `meat`, `fish` ou `produce`. À défaut, `grain` |
| `drinks` | `drink` |
| `other` | celle de l'objet (§3) |

Pour que la carte sache d'où vient un plat, chaque offre tirée devra porter sa famille (V4-85).

## 5. Les denrées nommées (gardées par l'auteur le 9 décembre 2026)

Une dizaine pour commencer. Chacune a son propre niveau d'abondance (spec §3.1). Les noms sont génériques : chaque monde donnera le sien.

| Denrée | Famille | Où elle se produit |
|---|---|---|
| Sel | `salt` | côtes, déserts ; quelques mines en montagne, tirées à graine fixe |
| Fer | `iron` | montagnes et collines ; quelques villes minières tirées à graine fixe |
| Un vin réputé | `drink` | une à trois villes de collines, en prairie ou forêt tempérée, tirées par monde |
| Une épice rare | `spices` | forêts tropicales ; une région d'origine tirée par monde |
| Soie | `luxury` | forêt tempérée ou tropicale à saison sèche, là où pousse le mûrier |
| Fourrures | `cloth` | taïga, toundra |
| Ivoire | `precious` | savane, toundra (mammouth, morse) |
| Encens | `spices` | désert chaud, collines |
| Une teinture rare | `luxury` | côtes ou forêt tropicale ; une région d'origine tirée par monde |
| Chevaux | `livestock` | prairie, désert froid |

## 6. Les objets magiques

Choix de l'auteur (9 décembre 2026) : **un marché de connaisseurs, comme l'art** (`specs/economie-des-denrees.md` §6.1). Un objet magique n'appartient à aucune famille : pas de prix affiché, une estimation tirée des règles d'après sa rareté, connue de quelques collectionneurs, sages et marchands d'art par monde. Les parchemins de sort, les fossiles et les pièces des bêtes altérées passent par les mêmes mains.

Les **denrées altérées** (un vin, un fer, un bois touché par la magie) sont des denrées nommées de plus, tirées par monde près des terres à forte empreinte magique (spec §3.2) ; elles ne se listent pas ici.

## 7. Avec une carte d'Azgaar qui porte des biens

Certaines cartes exportent leurs biens ; d'autres non, et les tables ci-dessus suffisent alors. Sur l'export Anteau, à titre d'exemple seulement, 71 biens. Correspondance :

| Famille | Biens d'Azgaar (noms de l'export) |
|---|---|
| `grain` | Grain |
| `meat` | Game, Blubber, Cheese, Candles |
| `fish` | Fish |
| `produce` | Olives, Honey, Dates, Sugar, Oil, Vinegar |
| `salt` | Salt, Preserved food |
| `spices` | Spices, Incense, Tobacco |
| `drink` | Wine, Tea, Beer, Liquor |
| `timber` | Wood, Mahogany, Tar, Barrels, Boats |
| `stone` | Stone, Marble, Clay, White sand |
| `iron` | Iron, Copper, Tin, Bronze, Coal, Tools, Arms, Artillery |
| `precious` | Silver, Gold, Gemstones, Pearls, Amber, Ivory, Jewelry, Coins |
| `cloth` | Hemp, Wool, Furs, Leather, Cloth, Ropes, Sails, Boots, Tack |
| `craft` | Ceramics, Glass, Paper, Ink, Books, Gunpowder, Saltpeter |
| `luxury` | Silk, Dyes, Garments, Perfume, Soap |
| `livestock` | Cattle, Horses, Camels |

Un bien que la table ne connaît pas est ignoré, sans erreur. À l'import (V4-84), le rendement des biens de chaque famille, par biome, est rapporté au biome qui en produit le plus (0 à 4) et gardé dans le monde ; il ne relève la table que là où il la dépasse. L'export contient aussi un bien « Slaves » : il n'entre dans aucune famille. S'il doit exister dans un monde, c'est une affaire de mœurs et de loi (V4-35, V4-47, V4-50), à décider par l'auteur.

## 8. À relire par l'auteur

1. La liste des seize familles : en manque-t-il une, ou deux peuvent-elles fusionner ?
2. La table de production (§2) : c'est elle qui dira « ici, le fer est rare ».
