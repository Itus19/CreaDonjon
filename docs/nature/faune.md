# La faune, biome par biome

**Statut :** liste rédigée par Fable le 9 décembre 2026 (V4-73), relue et validée par l'auteur le même jour. Ce document est la source de `data/nature/faune.json` et `abondance.json` (V4-74). Le SRD ne donne aucun habitat : tout ce qui suit est du contenu maison.

## 1. Les bêtes du SRD 2024

Le champ `xp` de `faune.json` (V4-78) recopie les points d'expérience de la fiche du SRD, ou de la fiche modèle ; un test les compare.

Les clés sont celles de `data/srd/srd-2024.json`. Les 91 bêtes et nuées y sont, ce qu'un test vérifie (V4-74) : six manquaient à la liste du 9 décembre (allosaure, ankylosaure, archélon, hippopotame, mouche géante, ptéranodon).

| Clé du SRD | Nom | Rôle | Biomes | Relief | Viande (kg) | Peau à vendre |
|---|---|---|---|---|---|---|
| `allosaurus` | Allosaure | `predator` | terres perdues |  | 0 | non |
| `ankylosaurus` | Ankylosaure | `big_game` | terres perdues |  | 1500 | oui |
| `ape` | Grand singe | `big_game` | forêt tropicale humide, forêt tropicale à saison sèche |  | 40 | non |
| `archelon` | Archélon | `big_game` | côtes et mer ; terres perdues |  | 600 | oui (écaille) |
| `baboon` | Babouin | `big_game` | savane | collines | 8 | non |
| `badger` | Blaireau | `small_game` | forêt tempérée, prairie |  | 4 | oui |
| `bat` | Chauve-souris | `vermin` | grottes, tous biomes sauf glacier |  | 0 | non |
| `black-bear` | Ours noir | `predator` | forêt tempérée, forêt humide tempérée, taïga |  | 70 | oui |
| `blood-hawk` | Faucon de sang | `predator` | tous sauf glacier, côtes et mer | collines, montagne | 0 | non |
| `boar` | Sanglier | `big_game` | forêt tempérée, prairie, forêt tropicale à saison sèche, marais, savane |  | 40 | oui |
| `brown-bear` | Ours brun | `predator` | forêt tempérée, taïga, forêt humide tempérée, toundra |  | 120 | oui |
| `camel` | Chameau | `mount` | désert chaud, désert froid |  | 150 | oui |
| `cat` | Chat | `domestic` | villes et fermes |  | 0 | non |
| `constrictor-snake` | Serpent constricteur | `predator` | forêt tropicale humide, forêt tropicale à saison sèche, marais (chaud) |  | 8 | oui |
| `crab` | Crabe | `fish` | côtes et mer | côte | 0,2 | non |
| `crocodile` | Crocodile | `predator` | marais (chaud), forêt tropicale humide, savane | eau douce | 60 | oui |
| `deer` | Cerf | `big_game` | forêt tempérée, prairie, forêt tropicale à saison sèche, forêt humide tempérée, taïga |  | 35 | oui |
| `dire-wolf` | Loup sanguinaire | `predator` | taïga, toundra, forêt tempérée | collines | 0 | oui |
| `draft-horse` | Cheval de trait | `domestic` | villes et fermes |  | 0 | non |
| `eagle` | Aigle | `predator` | tous sauf glacier | montagne, collines | 0 | non |
| `elephant` | Éléphant | `big_game` | savane, forêt tropicale à saison sèche, forêt tropicale humide |  | 1500 | oui (ivoire) |
| `elk` | Élan | `big_game` | taïga, forêt humide tempérée, forêt tempérée, toundra |  | 150 | oui |
| `frog` | Grenouille | `small_game` | marais, forêt tropicale humide, forêt tempérée | eau douce | 0,1 | non |
| `giant-ape` | Singe géant | `predator` | forêt tropicale humide |  | 0 | non |
| `giant-badger` | Blaireau géant | `predator` | forêt tempérée, prairie |  | 15 | oui |
| `giant-bat` | Chauve-souris géante | `predator` | grottes ; forêt tropicale humide, forêt tropicale à saison sèche |  | 0 | non |
| `giant-boar` | Sanglier géant | `big_game` | forêt tempérée, taïga, forêt humide tempérée |  | 200 | oui |
| `giant-centipede` | Mille-pattes géant | `vermin` | forêt tropicale humide, forêt tropicale à saison sèche, grottes |  | 0 | non |
| `giant-constrictor-snake` | Serpent constricteur géant | `predator` | forêt tropicale humide, marais (chaud) |  | 40 | oui |
| `giant-crab` | Crabe géant | `predator` | côtes et mer | côte | 10 | non |
| `giant-crocodile` | Crocodile géant | `predator` | marais (chaud), forêt tropicale humide, côtes et mer (chaud) | eau douce, côte | 300 | oui |
| `giant-fire-beetle` | Scarabée de feu géant | `vermin` | grottes ; forêt tropicale humide |  | 0 | non |
| `giant-fly` | Mouche géante | `domestic` | hors nature |  | 0 | non |
| `giant-frog` | Grenouille géante | `predator` | marais, forêt tropicale humide |  | 10 | non |
| `giant-goat` | Chèvre géante | `big_game` | tous sauf côtes et mer, glacier | collines, montagne | 80 | oui |
| `giant-hyena` | Hyène géante | `predator` | savane, désert chaud |  | 0 | oui |
| `giant-lizard` | Lézard géant | `mount` | désert chaud, savane, forêt tropicale humide |  | 60 | oui |
| `giant-octopus` | Pieuvre géante | `predator` | côtes et mer |  | 40 | non |
| `giant-poisonous-snake` | Serpent venimeux géant | `predator` | forêt tropicale humide, forêt tropicale à saison sèche, marais (chaud), savane |  | 0 | oui |
| `giant-rat` | Rat géant | `vermin` | villes, marais, grottes |  | 0 | non |
| `giant-scorpion` | Scorpion géant | `predator` | désert chaud, désert froid |  | 0 | non |
| `giant-sea-horse` | Hippocampe géant | `mount` | côtes et mer |  | 0 | non |
| `giant-shark` | Requin géant | `predator` | côtes et mer |  | 800 | non |
| `giant-spider` | Araignée géante | `predator` | forêt tempérée, forêt tropicale humide, forêt tropicale à saison sèche, forêt humide tempérée |  | 0 | non |
| `giant-toad` | Crapaud géant | `predator` | marais, forêt tropicale humide |  | 0 | non |
| `giant-wasp` | Guêpe géante | `predator` | forêt tropicale à saison sèche, forêt tropicale humide, forêt tempérée |  | 0 | non |
| `giant-weasel` | Belette géante | `predator` | forêt tempérée, taïga, prairie |  | 5 | oui |
| `giant-wolf-spider` | Araignée-loup géante | `predator` | prairie, savane, désert chaud |  | 0 | non |
| `goat` | Chèvre | `big_game` | tous sauf côtes et mer, glacier (sauvage) ; fermes | collines, montagne | 15 | oui |
| `hawk` | Faucon | `vermin` | tous sauf glacier |  | 0 | non |
| `hippopotamus` | Hippopotame | `big_game` | savane, forêt tropicale à saison sèche, marais (chaud) | eau douce | 800 | oui (ivoire) |
| `hunter-shark` | Requin chasseur | `predator` | côtes et mer |  | 150 | non |
| `hyena` | Hyène | `predator` | savane, désert chaud |  | 0 | oui |
| `jackal` | Chacal | `predator` | savane, désert chaud, désert froid |  | 0 | oui |
| `killer-whale` | Orque | `predator` | côtes et mer (froid) |  | 0 | non |
| `lion` | Lion | `predator` | savane, prairie (chaud) |  | 0 | oui |
| `lizard` | Lézard | `small_game` | désert chaud, savane, forêt tropicale humide, forêt tropicale à saison sèche |  | 0,2 | non |
| `mammoth` | Mammouth | `big_game` | toundra, taïga |  | 2000 | oui (ivoire) |
| `mastiff` | Molosse | `domestic` | villes et fermes |  | 0 | non |
| `mule` | Mule | `domestic` | villes et fermes |  | 0 | non |
| `octopus` | Pieuvre | `fish` | côtes et mer | côte | 1 | non |
| `owl` | Chouette | `vermin` | forêt tempérée, taïga, forêt humide tempérée, forêt tropicale à saison sèche, prairie |  | 0 | non |
| `panther` | Panthère | `predator` | forêt tropicale humide, forêt tropicale à saison sèche, forêt humide tempérée ; désert froid | montagne (CD) | 0 | oui |
| `piranha` | Piranha | `fish` | marais (chaud), forêt tropicale humide | eau douce | 0,2 | non |
| `plesiosaurus` | Plésiosaure | `predator` | côtes et mer ; terres perdues |  | 0 | non |
| `poisonous-snake` | Serpent venimeux | `predator` | désert chaud, savane, prairie, marais, forêt tropicale à saison sèche, forêt tropicale humide, forêt tempérée |  | 0 | oui |
| `polar-bear` | Ours polaire | `predator` | toundra, glacier, côtes et mer (froid) | côte | 200 | oui |
| `pony` | Poney | `mount` | prairie, désert froid (sauvage) ; fermes |  | 0 | non |
| `pteranodon` | Ptéranodon | `predator` | terres perdues |  | 0 | non |
| `rat` | Rat | `vermin` | partout où vivent des gens |  | 0,1 | non |
| `raven` | Corbeau | `vermin` | tous sauf glacier |  | 0 | non |
| `reef-shark` | Requin de récif | `predator` | côtes et mer (chaud) | côte | 40 | non |
| `rhinoceros` | Rhinocéros | `big_game` | savane, forêt tropicale à saison sèche |  | 600 | oui (corne) |
| `riding-horse` | Cheval de selle | `mount` | prairie, désert froid (hardes sauvages) ; fermes |  | 0 | non |
| `saber-toothed-tiger` | Tigre à dents de sabre | `predator` | toundra, taïga, désert froid |  | 0 | oui |
| `scorpion` | Scorpion | `vermin` | désert chaud, savane, désert froid |  | 0 | non |
| `sea-horse` | Hippocampe | `vermin` | côtes et mer |  | 0 | non |
| `spider` | Araignée | `vermin` | partout sauf glacier |  | 0 | non |
| `swarm-of-bats` | Nuée de chauves-souris | `vermin` | grottes, tous biomes sauf glacier |  | 0 | non |
| `swarm-of-insects` | Nuée d'insectes | `vermin` | marais, forêt tropicale humide, forêt tropicale à saison sèche, savane, forêt tempérée |  | 0 | non |
| `swarm-of-piranhas` | Banc de piranhas | `predator` | marais (chaud), forêt tropicale humide | eau douce | 0 | non |
| `swarm-of-rats` | Nuée de rats | `vermin` | villes, marais |  | 0 | non |
| `swarm-of-ravens` | Nuée de corbeaux | `vermin` | tous sauf glacier |  | 0 | non |
| `swarm-of-venomous-snakes` | Nuée de serpents venimeux | `predator` | marais (chaud), forêt tropicale humide, désert chaud |  | 0 | non |
| `tiger` | Tigre | `predator` | forêt tropicale à saison sèche, forêt tropicale humide, taïga |  | 0 | oui |
| `triceratops` | Tricératops | `big_game` | terres perdues (voir plus bas) |  | 3000 | oui |
| `tyrannosaurus-rex` | Tyrannosaure | `predator` | terres perdues (voir plus bas) |  | 0 | non |
| `vulture` | Vautour | `vermin` | désert chaud, savane, désert froid | montagne | 0 | non |
| `warhorse` | Cheval de guerre | `domestic` | villes et fermes |  | 0 | non |
| `weasel` | Belette | `vermin` | forêt tempérée, taïga, prairie |  | 0 | oui |
| `wolf` | Loup | `predator` | forêt tempérée, taïga, toundra, prairie, désert froid, forêt humide tempérée |  | 0 | oui |

Rôles : `big_game` gros gibier, `small_game` petit gibier, `predator` prédateur ou danger, `fish` poisson et coquillages, `mount` monture qu'on peut capturer, `vermin` sans intérêt pour la chasse, `domestic` hors nature. La viande est un ordre de grandeur de ce qu'une personne en tire, à ajuster ; 0 veut dire « ne se chasse pas pour sa viande ».

**Les terres perdues et les fossiles** (choix de l'auteur, 9 décembre 2026). Les dinosaures (allosaure, ankylosaure, archélon, plésiosaure, ptéranodon, tricératops, tyrannosaure) ne vivent que dans une région marquée « terres perdues » (une île, une vallée fermée, un plateau), tirée à la création du monde ; un monde peut n'en avoir aucune. Ailleurs, leurs **os fossiles** affleurent dans certains coins (falaises, carrières, déserts, berges ravinées) : les peuples voisins y voient des dragons ou des géants, et les connaisseurs les achètent (`specs/faune-et-flore.md` §3.9).

### Les bêtes altérées

Choix de l'auteur (9 décembre 2026) : comme les plantes, une bête peut avoir une forme altérée par une longue exposition à la magie (`specs/faune-et-flore.md` §3.8). Le SRD a déjà les fiches : aucune n'est inventée. Ces formes vivent surtout dans les contrées à empreinte magique ; leurs biomes restent ceux de la table ci-dessus.

| Bête ordinaire | Forme altérée (clé du SRD) |
|---|---|
| Loup | `dire-wolf` ; sous une empreinte `cold` : `winter-wolf` ; sous `shadow` : `worg` |
| Sanglier | `giant-boar` |
| Blaireau | `giant-badger` |
| Belette | `giant-weasel` |
| Chèvre | `giant-goat` |
| Hyène | `giant-hyena` |
| Grand singe | `giant-ape` |
| Chauve-souris | `giant-bat` |
| Rat | `giant-rat` |
| Araignée | `giant-spider`, `giant-wolf-spider` |
| Scorpion | `giant-scorpion` |
| Mille-pattes, scarabée, guêpe | `giant-centipede`, `giant-fire-beetle`, `giant-wasp` |
| Grenouille | `giant-frog`, `giant-toad` |
| Lézard | `giant-lizard` |
| Serpent venimeux | `giant-poisonous-snake` |
| Serpent constricteur | `giant-constrictor-snake` |
| Crocodile | `giant-crocodile` |
| Crabe | `giant-crab` |
| Pieuvre | `giant-octopus` |
| Hippocampe | `giant-sea-horse` |
| Requin | `giant-shark` |
| Vautour | `giant-vulture` |
| Ours | `owlbear`, validé par l'auteur |

Les autres bêtes (cerf, élan, lion, tigre…) n'ont pas de fiche altérée au SRD : elles attendent les traits tirés des fiches de créatures standard (V4-60). Une bête altérée laisse une peau, des os ou un organe recherchés par les connaisseurs.

## 2. Les monstres sauvages de la route

Ceux que la table `FAUNE` de `src/core/voyage/rencontre.ts` connaît déjà ; aucun ne se perd. Ils comptent dans la famille `predators` pour les rencontres, pas pour la chasse.

| Clé du SRD | Nom | Biomes | Relief |
|---|---|---|---|
| `worg` | Worg | forêt tempérée, taïga, prairie | collines |
| `goblin-warrior` | Gobelin | forêt tempérée, prairie, taïga, forêt humide tempérée | collines |
| `hobgoblin-warrior` | Hobgobelin | prairie, forêt tempérée | collines |
| `bugbear-warrior` | Gobelours | forêt tempérée, taïga | collines |
| `owlbear` | Ours-hibou | forêt tempérée, taïga, forêt humide tempérée | |
| `stirge` | Stirge | marais, forêts tropicales, forêt tempérée | côte |
| `ankheg` | Ankheg | prairie, savane | |
| `gnoll` | Gnoll | savane, désert chaud, prairie | |
| `ogre` | Ogre | prairie, taïga | collines, montagne |
| `harpy` | Harpie | tous sauf glacier | collines, montagne, côte |
| `griffon` | Griffon | tous sauf glacier et mer | collines, montagne |
| `manticore` | Manticore | désert chaud, désert froid | montagne |
| `basilisk` | Basilic | désert chaud | montagne |
| `giant-vulture` | Vautour géant | désert chaud, savane | |
| `will-o-wisp` | Feu follet | marais | |
| `ghoul` | Goule | marais, ruines | |
| `zombie` | Zombi | marais, ruines | |
| `winter-wolf` | Loup arctique | toundra, glacier, taïga | |
| `ice-mephit` | Méphite de glace | glacier, toundra | |

Les brigands (`bandit`, `scout`, `tough`, `bandit-captain`) restent partout pareils (ADR 0139).

## 3. Le gibier ordinaire, absent du SRD

Sans fiche de combat : on ne se bat pas contre une perdrix. Pour une **traque** de gros gibier (V4-78), la colonne « Fiche modèle » dit quelle fiche du SRD sert. Les noms sont réels ; chaque monde tirera le sien (spec §3.7).

### Petit gibier

| Nom | Biomes | Relief | Viande (kg) | Peau ou plumes à vendre |
|---|---|---|---|---|
| Lièvre | prairie, forêt tempérée, forêt humide tempérée, taïga, toundra, désert froid, désert chaud | | 1,5 | oui |
| Lapin | prairie, forêt tempérée | | 0,8 | oui |
| Perdrix | prairie, désert froid | collines | 0,3 | non |
| Caille | prairie, savane | | 0,1 | non |
| Faisan | forêt tempérée, forêt tropicale à saison sèche | | 0,8 | oui |
| Pigeon ramier | forêt tempérée, prairie | | 0,3 | non |
| Tétras | taïga, forêt humide tempérée | | 2 | non |
| Lagopède | toundra, bords du glacier | montagne | 0,4 | non |
| Canard | marais, côtes | eau douce | 0,8 | oui |
| Oie sauvage | marais, toundra (l'été), prairie | | 2,5 | oui |
| Écureuil | forêt tempérée, taïga, forêt humide tempérée | | 0,2 | oui |
| Marmotte | désert froid | montagne | 3 | oui |
| Castor | marais, taïga, forêt tempérée | eau douce | 10 | oui (recherchée) |
| Gerboise | désert chaud, désert froid | | 0,05 | non |
| Lemming | toundra | | 0,03 | non |
| Pintade | savane | | 1 | non |
| Outarde | savane, prairie, désert froid | | 6 | non |
| Agouti | forêt tropicale humide, forêt tropicale à saison sèche | | 3 | non |
| Perroquet | forêt tropicale humide, forêt tropicale à saison sèche | | 0,3 | oui (plumes) |
| Petit singe | forêt tropicale humide, forêt tropicale à saison sèche | | 3 | non |
| Tortue | marais (chaud), côtes (chaud) | | 5 | oui (écaille) |

### Gros gibier

| Nom | Biomes | Relief | Viande (kg) | Peau | Fiche modèle |
|---|---|---|---|---|---|
| Chevreuil | forêt tempérée, prairie | | 15 | oui | `deer` |
| Gazelle | désert chaud, savane, désert froid | | 12 | oui | `deer` |
| Antilope | savane | | 60 | oui | `deer` |
| Saïga | désert froid | | 20 | oui | `deer` |
| Renne | toundra, taïga | | 80 | oui | `elk` |
| Phacochère | savane | | 40 | oui | `boar` |
| Pécari | forêt tropicale humide, forêt tropicale à saison sèche | | 15 | oui | `boar` |
| Tapir | forêt tropicale humide | eau douce | 120 | oui | `boar` |
| Chamois | tous sauf mer et glacier | montagne | 25 | oui | `goat` |
| Mouflon | désert froid, prairie | collines | 30 | oui | `goat` |
| Zèbre | savane | | 150 | oui | `pony` |
| Buffle | savane, marais (chaud) | | 300 | oui | `giant-boar` |
| Aurochs | prairie, forêt tempérée | | 300 | oui | `giant-boar` |
| Bœuf musqué | toundra | | 150 | oui (laine) | `giant-goat` |
| Phoque | côtes (froid), glacier, toundra | côte | 60 | oui (et graisse) | `boar` |
| Morse | glacier, toundra | côte | 500 | oui (ivoire) | `giant-boar` |

### Poisson et coquillages

| Nom | Où | Climat |
|---|---|---|
| Truite | rivières de montagne et de forêt | tempéré, froid |
| Saumon | rivières de la forêt humide tempérée et de la taïga, à la remontée | tempéré, froid |
| Omble chevalier | lacs et rivières froides de la toundra, du glacier et de la taïga, sous la glace (ajouté le 27 décembre 2026, V4-76) | froid |
| Carpe, brochet | marais, lacs, rivières lentes | tempéré |
| Anguille | marais, estuaires | tempéré, chaud |
| Poisson-chat, tilapia | marais et fleuves | chaud |
| Écrevisse | ruisseaux | tempéré |
| Hareng, morue | mer | froid, tempéré |
| Dorade, thon | mer | tempéré, chaud |
| Saupe des rêves (*Sarpa salpa*, Q1130118 ; V4-217) | côtes des mers chaudes | chaud |
| Moules, huîtres, coques | côtes, à marée basse | tous |

### Les bêtes dont on tire une drogue (V4-217)

Liste de l'auteur, `docs/economie/substances.md` §2. Leur rôle est `vermin` : on ne les chasse pas, et aucune rencontre ne les tire.

| Nom | Espèce | Wikidata | Biomes | Relief |
|---|---|---|---|---|
| Crapaud du désert | *Incilius alvarius* | Q10534901 | désert chaud |  |
| Abeille du rhododendron | maison |  | forêt humide tempérée | montagne |
| Mouche cantharide | *Lytta vesicatoria* | Q624996 | prairie, forêt tempérée de feuillus |  |

## 4. L'abondance de base, par biome et par famille

De 0 (rien) à 4 (foisonnant), avant la saison, la météo, l'année et la pression (spec §4.3).

| Biome | Petit gibier | Gros gibier | Prédateurs | Poisson | Fruits | Racines et pousses | Champignons | Herbes | Bois |
|---|---|---|---|---|---|---|---|---|---|
| Côtes et mer | 1 | 0 | 1 | 4 | 0 | 3 | 0 | 1 | 0 |
| Désert chaud | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 0 |
| Désert froid | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 2 | 1 |
| Savane | 3 | 4 | 3 | 1 | 2 | 1 | 1 | 2 | 1 |
| Prairie | 3 | 3 | 2 | 1 | 2 | 2 | 2 | 3 | 1 |
| Forêt tropicale à saison sèche | 3 | 3 | 3 | 2 | 3 | 2 | 2 | 3 | 4 |
| Forêt tempérée de feuillus | 3 | 3 | 2 | 2 | 3 | 2 | 4 | 3 | 4 |
| Forêt tropicale humide | 3 | 2 | 3 | 3 | 4 | 3 | 2 | 4 | 4 |
| Forêt humide tempérée | 2 | 3 | 2 | 4 | 3 | 2 | 4 | 2 | 4 |
| Taïga | 3 | 3 | 3 | 3 | 3 | 1 | 3 | 2 | 4 |
| Toundra | 2 | 2 | 2 | 2 | 2 | 1 | 1 | 2 | 1 |
| Glacier | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| Marais et zones humides | 3 | 1 | 2 | 4 | 2 | 3 | 1 | 3 | 2 |

**Les corrections du relief**

- Eau douce (fleuve, oasis) : poisson +1, petit gibier +1 ; dans un désert, fruits et racines +1.
- Côte : poisson au moins 3 ; racines et pousses +1 (algues, plantes du rivage).
- Collines : rien ne change.
- Montagne : tout −1, sauf le gros gibier et les herbes.

## 5. À relire par l'auteur

1. La table des bêtes altérées (§1) : en particulier, faut-il que les formes géantes ne vivent **que** dans les terres marquées, ou seulement qu'elles y soient plus nombreuses ? Proposé : plus nombreuses, et rares ailleurs. C'est ce que V4-100 a codé (une rencontre de bêtes sur vingt dans un pays ordinaire).
2. Les fiches modèles du gros gibier (§3) : simples, mais un phoque avec la fiche d'un sanglier peut te gêner.
3. La table d'abondance (§4) : c'est elle qui fera dire au jeu « ici, le gibier foisonne ».
