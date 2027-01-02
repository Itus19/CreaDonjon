# Un générateur d'images léger dans l'app : étude et propositions

**Date :** 30 décembre 2026 · **Ticket :** V5-53 · **Rédaction :** Fable · documentation seule, aucun code.

**Demande de l'auteur** (30 décembre, fil « Étudier un générateur d'images léger ») : que demanderait un générateur d'images dans l'app ? Quelque chose de léger, qui tourne facilement sur un ordinateur portable, qui rende assez bien : paysages, images de fond, peut-être portraits, le tout dans un style cohérent.

**Réponse courte.** C'est faisable, et plus léger qu'attendu : sur une machine sans carte graphique (4 cœurs, 16 Go, proche de la Surface), un petit modèle rend un paysage ou un portrait convaincant en **6 à 15 secondes**. Il faut bien une IA, mais une IA d'images vieille de trois ans, distillée pour aller vite. Le style tient d'une image à l'autre si l'on fixe le modèle et une phrase de style. Ce que cela coûte : 4,5 Go de disque, environ 8 Go de mémoire pendant qu'une image se fait (donc jamais en même temps que le modèle de texte sur 16 Go), et une brique nouvelle à installer avec l'app.

Les images d'essai sont dans les fichiers du projet, dossier `generateur-d-images/` : `comparaison-des-modeles.jpg`, `serie-meme-style.jpg`, `mesures.json`. Elles ne sont pas dans le dépôt.

---

## 1. Ce qui a été essayé

Machine d'essai : la session en nuage de ce fil, 4 cœurs Xeon à 2,3 GHz, 15 Go de mémoire, **aucune carte graphique**. C'est le même ordre de grandeur que la Surface (i5-1145G7, 4 cœurs, 16 Go), mais ce n'est pas elle : les temps sont à refaire sur la Surface (V5-54).

Quatre sujets, la même phrase de style ajoutée à chacun (« dark fantasy oil painting, painterly brushwork, muted earthy palette, dramatic warm light ») : une vallée avec une tour de guet, une salle d'auberge, une aubergiste, un forgeron nain.

| Modèle | Moteur | Pas | Paysage | Portrait | Mémoire au plus haut | Disque |
|---|---|---|---|---|---|---|
| SD 1.5 + LCM (DreamShaper) | OpenVINO | 4 | 768×512 en 8 à 10 s | 512×512 en 6 s | 7,4 Go | 4,0 Go |
| SD 1.5 + LCM (DreamShaper) | OpenVINO | 8 | 13 à 18 s | 10 s | 7,4 Go | 4,0 Go |
| SD Turbo | OpenVINO | 2 | 6 à 7 s | 4 s | 8,7 Go | 4,9 Go |
| **SDXL Turbo, quantifié sur 8 bits** | OpenVINO | 4 | 10 à 15 s | 6 à 7 s | 8,2 Go | 4,5 Go |
| SDXL Lightning, quantifié sur 8 bits | OpenVINO | 2 | 1024×768 en 11 à 14 s | 768×768 en 8 à 11 s | 8,9 Go | 4,5 Go |
| SD 1.5 + LCM (DreamShaper) | stable-diffusion.cpp | 6 | 320 à 340 s | 175 s | 4,7 Go | 2,3 Go |

Le chargement du modèle ajoute 3 à 17 secondes, une fois par série.

**Ce que disent les images.**

- **SDXL Turbo suit le mieux la consigne** : la tour est là, la tresse est rousse, le style « peinture à l'huile » est tenu. C'est aussi lui qui tient le mieux le style sur une série (huit sujets, `serie-meme-style.jpg` : port, route, marché, crypte, elfe, noble, demi-orque, enfant).
- **SD 1.5 + LCM tire vers la photographie**, ignore « peinture » et rajeunit tout le monde. Il faudrait un autre modèle de base ou un complément de style (LoRA).
- **SDXL Lightning** rend plus grand et plus lisse, un rendu d'illustration numérique.
- **Les défauts vus** : un détail sur trois ou quatre est ignoré (les oreilles de l'elfe sous la capuche, les défenses de la demi-orque devenues des cornes, une femme rendue en homme, le nain sans rien de nain), et une fausse signature apparaît parfois dans un coin. Aucun de ces modèles ne sait écrire un mot lisible.

**Le moteur d'exécution compte plus que le modèle.** Le même modèle met trente fois plus de temps avec stable-diffusion.cpp, tel qu'il s'installe par sa liaison Python, qu'avec OpenVINO, la bibliothèque d'Intel pour ses propres processeurs. La compilation essayée n'était peut-être pas optimisée, et stable-diffusion.cpp sait employer une carte graphique (Vulkan), ce qui n'a pas pu être essayé ici. Sur un portable Intel sans carte graphique, OpenVINO est le premier candidat.

**Ce qui n'a pas été mesuré.**

- La Surface elle-même, et sa puce graphique Iris Xe, qu'OpenVINO sait employer et qui pourrait aller plus vite que le processeur.
- La mémoire quand LM Studio garde un modèle de texte chargé.
- Les modèles récents plus gros (Z-Image Turbo, FLUX.2 klein 4B, 4 à 6 milliards de paramètres) : bien meilleurs pour suivre une consigne, mais personne ne publie de temps sur processeur seul. L'essai de Z-Image Turbo lancé ici avec stable-diffusion.cpp n'avait pas rendu une seule image 768×512 après vingt-cinq minutes, et a été arrêté. FastSD CPU annonce environ 90 secondes par image 1024×1024 pour un modèle de 3 milliards de paramètres sur un processeur de bureau à 12 cœurs : compter plusieurs minutes sur la Surface.

## 2. Ce que l'app possède déjà

- **Les traits physiques tirés par le moteur** (V4-31) : couleur des cheveux et des yeux, âge, corpulence, signes particuliers, dans un vocabulaire fermé. C'est exactement ce qu'il faut pour écrire la consigne d'un portrait sans IA : une table fait correspondre chaque trait à ses mots anglais.
- **Les lieux connus du moteur** : biome, sorte de lieu, saison, météo, heure. Même chose pour un paysage ou un intérieur.
- **Les images du wiki** : portraits, images de blocs, fonds de page, avec `uploadAsset`, la table `assets` et l'effet de brume au chargement (`ImageRevelee`).
- **La file des requêtes locales** (V4-26) : un seul appel à la fois par serveur d'IA local.
- **Le stockage derrière une interface** (règle 24) et l'app installée sur le poste (V4-5).

Il manque : le moteur d'images lui-même, la consigne écrite par le moteur, et les endroits de l'écran où l'image se voit.

## 3. Les contraintes du projet

- **Le cap** (`docs/CAP.md`) dit que le graphisme n'est pas une priorité et range « toute nouveauté graphique » en attente. Ce chantier s'en écarte : il part d'une demande de l'auteur, reste hors du chemin critique, et ne doit rien retarder. La refonte graphique (backlog V6, direction « la scène d'abord ») lui donnerait sa place : un fond de scène par lieu.
- **L'image est un décor, jamais une donnée** (règles 8 et 9, ADR 0148) : rien de ce que l'image montre ne revient dans le moteur. Si l'image montre une épée que le personnage n'a pas, c'est l'image qui a tort.
- **Le moteur écrit la consigne** : pas d'IA de texte pour décrire l'image à produire. Même graine, même consigne, même image : une page retrouve son image si on la refait.
- **La consigne est bornée par l'audience** (règle 11) : le portrait qu'une personne qui joue peut voir ne reçoit que les traits qu'elle peut voir. Un tatouage caché sous un bandage n'entre pas dans la consigne.
- **Tout appel passe par `src/server/ai/`** et s'écrit dans `ai_usage_log` (règles 12 et 13).
- **La mémoire** : 8 Go pour l'image, 5 à 6 Go pour le modèle de texte, 16 Go en tout. Les deux ne tiennent pas ensemble sur la Surface. Les images se font donc hors du tour de jeu : à la demande, à la création du monde, ou pendant que la personne lit.
- **Le stockage en ligne** (`docs/QUOTAS.md`) : 1 Go de fichiers et 5 Go de sortie réseau par mois, partagés par toute la table. Une image 768×512 pèse 600 Ko en PNG, à convertir et réduire avant envoi. Les images d'une partie solo jouée sur le poste devraient rester sur le disque du poste.
- **Une dépendance nouvelle** (`docs/SECURITE.md` §6), à valider par l'auteur avant tout code : OpenVINO (Apache 2.0, quelques centaines de Mo) et un modèle de 4,5 Go téléchargé à part, jamais dans l'installateur.
- **Les licences des modèles** : SD Turbo et SDXL Turbo sont sous la licence communautaire de Stability AI (usage personnel libre), SDXL Lightning et DreamShaper sous OpenRAIL. Aucune ne gêne un outil personnel qui n'est pas vendu. À relire au moment de choisir.
- **Les contenus matures** : ces modèles peuvent produire de la nudité ou du sang. La consigne suit les réglages de la partie, avec une liste de mots écartés par défaut.

## 4. Tenir un style cohérent

Le style ne vient pas du hasard, il se fixe. La « charte d'image » d'un monde tient en cinq réglages :

1. **Un seul modèle** pour toute la partie. Changer de modèle change le trait.
2. **Une phrase de style** ajoutée à toutes les consignes, choisie une fois par monde (peinture à l'huile sombre, encre et lavis, enluminure, aquarelle). L'essai montre qu'elle suffit à tenir une série avec SDXL Turbo.
3. **Un cadrage par sorte d'image** : paysage en 3:2 sans personnage, intérieur en plan large, portrait en buste sur fond sombre.
4. **Une graine tirée de la page** (son identifiant et la graine du monde) : la même page redonne la même image.
5. **Une liste de mots écartés** (texte, signature, cadre, photographie).

Plus tard, un complément de style entraîné sur une vingtaine d'images choisies (LoRA) donnerait un trait vraiment propre au jeu. Ce n'est pas nécessaire pour commencer.

**La limite à connaître.** Un petit modèle ne sait pas redessiner la même personne dans une autre pose. Le but réaliste est **un portrait par personne**, fait une fois et gardé.

## 5. Trois propositions

### A. L'atelier d'images, à la demande

Un bouton « Illustrer » sur une page du wiki (un lieu, une personne). Le moteur écrit la consigne d'après la page, le poste rend quatre essais en moins d'une minute, on en garde un, qui devient l'image de la page comme une image envoyée à la main.

- Pour : sert tout de suite la table de l'auteur comme le solo ; aucune concurrence avec le modèle de texte, puisque c'est un geste voulu ; les images ratées ne restent pas ; peu d'écran nouveau.
- Contre : rien n'apparaît tout seul en jouant.

### B. Les images viennent seules en solo

Quand le personnage découvre un lieu ou rencontre quelqu'un, le moteur met une image en file. Elle se fait après le récit, quand le modèle de texte se tait, et se garde pour toujours. Le lieu devient le fond de la scène.

- Pour : c'est l'effet le plus fort en jeu, et il va avec la refonte graphique.
- Contre : il faut décharger le modèle de texte ou attendre sa pause, ce qui est délicat sur 16 Go ; personne ne trie les images ratées ; il faut l'écran de la V6 pour les montrer.

### C. Une bibliothèque toute faite, sans IA sur le poste

Quelques centaines d'images faites à l'avance dans le style du jeu (paysages par biome, saison et heure ; intérieurs par sorte de lieu ; portraits par espèce, âge et allure) et livrées en paquet. Le moteur pioche par étiquettes, à graine fixe.

- Pour : rien à installer, immédiat, marche sur n'importe quelle machine et sans IA.
- Contre : un portrait ne correspond pas aux traits exacts de la personne ; les images reviennent sur une longue partie ; le paquet pèse (300 images en WebP : environ 30 Mo).

### Recommandation

**Mesurer d'abord sur la Surface** (V5-54, une heure), puis **A**, avec SDXL Turbo et OpenVINO. B attend la refonte graphique et réemploie tout ce que A construit. C sert de repli pour un poste trop petit, à la manière des crans du récit : aucune image, bibliothèque, images générées.

## 6. Ce qu'il faudrait construire

| Brique | Ticket | Taille |
|---|---|---|
| Mesurer sur la Surface, processeur et Iris Xe, avec et sans LM Studio | V5-54 | S |
| Concevoir : moteur d'exécution, charte d'image, où vivent les fichiers, ADR | V5-55 | S |
| Le moteur écrit la consigne d'image (noyau pur, tests d'abord) | V5-56 | M |
| Le fournisseur d'images derrière une interface, dans la file locale | V5-57 | M |
| L'app installée télécharge et lance le moteur d'images | V5-58 | M |
| « Illustrer » une page à la demande (proposition A) | V5-59 | M |
| En solo, les lieux et les gens découverts s'illustrent seuls (proposition B) | V5-60 | L |
| Une bibliothèque d'images toute faite (proposition C) | V5-61 | M |

Trois moteurs d'exécution sont à départager dans V5-55 :

- **OpenVINO Model Server**, un programme à part qui répond à une adresse locale au format d'OpenAI, comme LM Studio le fait pour le texte. C'est le plus proche de ce que l'app sait déjà faire. À vérifier : son service d'images sous Windows.
- **OpenVINO GenAI lancé par l'app**, la bibliothèque essayée ici, embarquée dans l'app installée. Rien d'autre à installer, mais un module natif de plus dans l'installateur.
- **stable-diffusion.cpp** (`sd-server`, licence MIT), un seul exécutable qui ouvre aussi les modèles récents. Trop lent sur processeur dans cet essai ; à réessayer avec la puce graphique. Sur Iris Xe, un défaut connu demande l'option `--diffusion-fa`.

## 7. Les espèces : ce qui rend un portrait fidèle (essai du 31 décembre)

Demande de l'auteur : des portraits fidèles aux espèces de Donjons et Dragons. Onze espèces essayées (humain, elfe, drow, nain, halfelin, gnome, orc, drakéide, tieffelin, aasimar, goliath), deux genres, deux graines, trois modèles, environ 130 portraits de 512×512 en 6 secondes chacun. Planches dans les fichiers du projet, `generateur-d-images/especes-*.jpg` ; les consignes exactes sont dans `especes.py` et `affine.py` du même dossier.

**Trois façons d'écrire la consigne, sur SDXL Turbo.**

| Façon | Exemple | Résultat |
|---|---|---|
| Le nom seul | « dwarf blacksmith » | L'espèce est là, mais le modèle prend son cliché : toujours un homme, le gnome de jardin, la barbe blanche |
| La description sans le nom | « a very short stocky woman with a wide square face… » | L'espèce disparaît : on obtient des humains, sauf les cornes |
| **Le nom, le genre, puis les traits** | « female dwarf blacksmith, short and stocky, wide square face, big nose, thick braided red hair… » | La meilleure : l'espèce, le genre et la plupart des traits |

**Par espèce, avec la troisième façon.**

| Espèce | Tenue | Ce qu'il faut écrire, ce qui résiste |
|---|---|---|
| Humain, elfe, drow, tieffelin | Bonne | Elfe : « long pointed ears clearly visible », cheveux « behind the ears ». Tieffelin : « skin entirely deep crimson red », sinon la peau reste humaine |
| Nain | Bonne | « short and stocky, wide square face, big nose, broad shoulders, half-body shot ». La petite taille ne se voit pas dans un buste |
| Orc | Bonne après réglage | Écrire « hornless », sinon des cornes poussent une fois sur deux. Pour une femme, « woman, feminine face ». Les défenses restent discrètes |
| Gnome | Moyenne | Écrire « bare head without hat » pour sortir du gnome de jardin. La couleur de la barbe est souvent ignorée |
| Halfelin | Moyenne | Ne jamais écrire « the size of a child » : le modèle peint un enfant. Écrire l'âge et « mature adult face, hobbit ». Le résultat se lit comme une personne humaine joviale |
| Drakéide | Bonne sans genre, mauvaise avec | « dragonborn, humanoid dragon head, scales, reptile snout, no hair ». Avec « female », le modèle peint un visage humain sous des écailles : ne pas écrire le genre |
| Aasimar | Moyenne | « glowing golden halo ring floating above the head » donne le halo. Le mot « angel » ajoute des ailes. Les yeux lumineux ne viennent pas |
| Goliath | Faible | Le crâne nu et les marques viennent, la peau grise jamais |

**Les deux autres modèles sont moins bons ici.** SDXL Lightning peint des nains et des halfelins enfants et ajoute des cornes partout. SD 1.5 LCM donne des visages lisses et jeunes à tout le monde, un bambin pour le halfelin, et rate le drakéide.

**Ce que cela change pour la consigne du moteur (V5-56).**

- Une **fiche de mots par espèce** : le nom anglais, les mots qui la font venir, les mots à ne pas écrire. Elle se règle à l'essai, espèce par espèce, et les lignages (elfe des bois, drow) ont la leur.
- L'ordre : espèce et genre d'abord, métier, puis les traits tirés par le moteur, du plus distinctif au moins distinctif.
- La même consigne avec une autre graine change beaucoup le résultat. Tirer deux à quatre essais et garder le premier par défaut, avec un bouton « Refaire », rattrape la plupart des ratés.
- Une espèce maison, sans nom connu du modèle, ne viendra que par ses traits : elle sera moins fidèle. Un complément de style (LoRA) par espèce serait la suite, plus tard.

## 8. Des images de lieu en HD ou en 4K (essai du 31 décembre)

Demande de l'auteur : l'image d'un lieu sert aussi sur sa page du wiki, où elle s'affiche nette. Il la veut au moins en HD (1920×1080), si possible en 4K (3840×2160). Même machine d'essai (4 cœurs, 15 Go, sans carte graphique).

| Chemin | Taille obtenue | Temps | Mémoire au plus haut |
|---|---|---|---|
| Générer en 768×512 (rappel) | 768×512 | 10 à 15 s | 8,2 Go |
| Générer directement plus grand, SDXL Turbo | 1024×576 | 14 à 23 s | 10,2 Go |
| Générer directement plus grand, SDXL Lightning | 1344×768 | 18 à 19 s | 11,4 Go |
| **Générer en 768×512, puis agrandir quatre fois (agrandisseur léger)** | **3072×2048** | **+ 1 s** | **+ 0,3 Go** |
| Générer en 768×512, puis agrandir quatre fois (agrandisseur lourd) | 3072×2048 | + 14 s | + 0,7 Go |

- **Générer directement en grand ne tient pas sur 16 Go** à côté du reste : la mémoire monte à 10 ou 11 Go, et ces modèles ne dépassent pas 1344 pixels de large de toute façon.
- **Agrandir après coup ne coûte presque rien.** L'agrandisseur léger (Real-ESRGAN « general x4v3 », licence BSD, un fichier de 5 Mo, lu par OpenVINO) rend 3072×2048 en une seconde. Le lourd (« x4plus », 67 Mo) est à peine plus fin sur une peinture.
- **Ce que l'agrandissement fait et ne fait pas** (`agrandissement-detail.jpg`) : il rend les touches nettes au lieu de floues, il n'invente pas de détail. Sur un style peint, c'est propre ; l'image reste une peinture de 768 pixels vue de près.
- **La vraie 4K** (3840 de large) demande de générer en 960×544 avant d'agrandir : un peu plus de temps et de mémoire, à mesurer sur la Surface (V5-54).
- **Le poids** : 3072×2048 pèse 5 Mo en PNG et 640 Ko en JPEG. Sur le disque du poste, ce n'est rien. En ligne (1 Go de stockage, 5 Go de sortie par mois), mieux vaut n'envoyer qu'une version de 1920 de large.

**Proposition.** Une image par lieu, générée en 768×512 et agrandie quatre fois aussitôt. On garde la grande pour la page du wiki, et l'interface en tire une version réduite pour le fond de scène (V6-21).

## 9. En pied, par âge, en WebP, et dans l'installateur (essai du 31 décembre, suite)

Demandes de l'auteur. Planches : `personnages-en-pied.jpg`, `ages-par-espece.jpg`, `orque-et-aasimar-affines.jpg` ; consignes dans `pied.json`, `ages.json`, `affine2.json`.

**En pied (tout le corps).** Possible : « full body portrait of…, standing, entire figure from head to feet visible », en 512×768, 8 à 9 secondes. Ce que l'essai montre :

- La silhouette, la tenue et l'arme viennent bien pour les onze espèces.
- Le visage ne fait plus qu'une cinquantaine de pixels : il perd ses détails, et le recadrer après agrandissement donne une vignette molle. **Le buste et le pied sont donc deux images**, et rien ne garantit que ce soit trait pour trait la même personne.
- La petite taille ne se lit pas sans repère : le nain et le halfelin en pied ont l'air de personnes de taille ordinaire.
- Le fond uni se perd (un décor apparaît), un animal s'invite une fois sur trois, et le mot « tail » du tieffelin a produit un chat rouge. Le gnome retombe dans le gnome de jardin.
- Les femmes en armure sortent souvent jambes nues : écrire la tenue en entier.

**Les âges.** Enfant, jeune, adulte, vieux : les quatre viennent nettement pour les dix espèces essayées, en écrivant l'âge en chiffres et un mot de visage (« child, 8 years old, round childish face » ; « very old elderly, 80 years old, deep wrinkles »). C'est le réglage le plus fiable de tout l'essai. Le halo de l'aasimar et les marques du goliath se perdent chez l'enfant.

**L'orque et l'aasimar.**

- Orque : les défenses ne viennent que si la bouche les montre. « strong underbite with big boar tusks sticking up from the lower lip » ou « open snarling mouth showing two long lower fangs » marchent pour un homme ; pour une femme elles restent absentes dans cet essai.
- Aasimar : « wingless » retire les ailes à tous les essais. Le halo, les cheveux pâles et l'or donnent l'air céleste ; les yeux lumineux ne viennent jamais.
- La consigne seule a atteint sa limite sur ces deux points et sur la peau grise du goliath. Le levier suivant est un complément entraîné par espèce (LoRA), à étudier dans V5-55.

**WebP.** Le modèle rend des pixels, le format ne change pas le temps de génération ; il allège le disque, l'envoi et l'affichage. À qualité 80 : un portrait 512×512 pèse 24 Ko (381 Ko en PNG), un paysage 768×512 38 Ko, l'image agrandie 3072×2048 195 Ko (5,3 Mo en PNG). L'encodage prend moins d'une demi-seconde. Tout s'enregistre en WebP.

**Dans l'installateur.** Le moteur d'images (bibliothèque OpenVINO) peut être livré dans l'app installée : rien d'autre à installer, ni Python ni programme à part. Le modèle (4,5 Go) ne peut pas être dans le fichier de l'installateur : ce format et les fichiers de publication GitHub s'arrêtent à 2 Go, et chaque mise à jour le retéléchargerait. L'app le télécharge elle-même la première fois qu'on allume les images, avec une barre de progression (V5-58).

## 10. Le format des personnes, et trois espèces reprises (essai du 1er janvier)

Demandes de l'auteur : un réglage de début de partie pour le format des images de personnes, avec un exemple ; un goliath, un tieffelin et un aasimar plus proches des illustrations de D&D. 97 images, en 512×768 pour le pied. Planches : `formats-de-personnage.jpg`, `goliath-tieffelin-aasimar-en-pied.jpg` ; consignes dans `mk3.py` à `mk7.py`.

**Trois formats, un réglage.** Portrait (512×512, 5 à 9 secondes), buste (512×640, 6 à 11 secondes), de la tête aux pieds (512×768, 9 à 15 secondes). Le cadrage tient à quelques mots :

- Portrait : « portrait of…, head and shoulders, face close-up ».
- Buste : **sans le mot « portrait »**, qui ramène toujours au visage : « …, knee-up shot, standing alone, arms and belt visible ». « half-length » et « three-quarter length » donnent un gros plan.
- En pied : « full body portrait of…, standing alone, single figure, full body from head to feet ».

Le réglage se choisit au début de la partie, avec la planche d'exemple à côté, et vaut pour toutes les personnes de la partie. Le changer en jeu ne refait pas les images déjà faites.

**Les animaux.** « standing alone, single figure » à la place de « wide shot, boots on the ground » les rend plus rares sans les chasser (environ une image sur huit au lieu d'une sur trois, surtout chez le goliath). Le mot « tail », même en « devil tail », en ramène un : la queue du tieffelin ne s'écrit pas.

**Ce que montrent les livres.** Le SRD 5.2 décrit le goliath (2,10 à 2,40 m, des traits qui rappellent la lignée de géants : pierre, givre, feu…) et le tieffelin par héritage (abyssal : cornes, fourrure, défenses ; chthonien : air cadavérique ou beauté irréelle ; infernal : cornes, épines, queue, yeux dorés). Les illustrations de 2024 donnent au tieffelin une peau de couleur franche (rouge, bleue, violette) et des yeux unis, au goliath une peau grise ou bleutée marquée de motifs sombres, à l'aasimar un corps humain avec un signe discret (halo, yeux lumineux, taches dorées) et des ailes seulement quand son pouvoir se révèle.

**Tieffelin.** Les cornes viennent à tous les essais. La peau de couleur vient quand la couleur est dite trois fois, en tête (« a blue-skinned tiefling man, entire body deep blue skin, blue face ») ou quand la consigne est très courte (« tiefling, purple skin, horns, white eyes »). Bleu, violet, rose : oui. Rouge : vient pour un homme, mais pour une femme le rouge part dans la robe et les cornes, et la peau reste pâle.

**Goliath.** C'est l'espèce qui résiste le plus. Chauve, très musclé, marques noires : oui. Peau grise : jamais, quelle que soit la tournure (pierre, ardoise, cendre, marbre, « comme un drow », statue). « blue-grey-skinned…, entire body slate blue skin, blue-grey face » donne une peau bleu-gris une fois sur deux pour un homme. La taille ne se lit pas sans repère. Une goliath sort mince et peu vêtue dès qu'on écrit « woman » : écrire « giantess, muscular » et la tenue en entier.

**Aasimar.** Le halo vient une fois sur deux, plus souvent avec « ring halo above the head » et une tenue sobre (cape de voyage, armure d'acier) qu'avec du blanc et de l'or. « wingless » retire les ailes, sauf si la consigne dit aussi « radiant », « metallic », « feathers » ou « saint » : ces mots les ramènent. Les yeux lumineux ne viennent pas en pied.

**Ce qu'il reste.** La peau grise du goliath, la peau rouge d'une tieffeline, les yeux lumineux : la consigne ne suffit pas. Deux leviers pour V5-55 : un complément entraîné par espèce (LoRA), ou tirer deux à quatre images et garder celle qui porte le trait (« Refaire »).

## 11. La peau par reteinte, les tenues de métier, la nudité (essai du 2 janvier)

Demandes de l'auteur : que la couleur de peau du goliath soit respectée ; que les vêtements disent le métier ou la classe ; savoir si le modèle est bridé (sociétés naturistes, personnes peu ou pas vêtues). 74 images. Planches : `peau-par-reteinte.jpg`, `tenues-par-classe-et-metier.jpg` ; scripts `teinte.py`, `i2i.py`, consignes `mk8.py` à `mk10.py`.

**Pourquoi le gris ne vient pas.** Dix tournures de plus (duergar, cendre, éléphant, craie, argent, grisaille…) : aucune. Pour ce modèle, « gris » est une palette, pas une couleur de peau : le mot part dans le décor, ou dans un animal gris. Une couleur franche, elle, vient à chaque essai (vert, bleu, violet).

**La peau par reteinte.** En trois temps, tous sur le poste :

1. Le moteur écrit une **couleur repère** franche à la place de la couleur voulue (« a green-skinned goliath man, entire body green skin, green face ») et n'écrit aucun vêtement de cette couleur.
2. Le code reteinte les pixels de cette teinte vers la couleur de la fiche (gris, bleu-gris, rouge…) : une opération sur la teinte et la saturation, sans modèle, en quelques millisecondes.
3. Facultatif : repeindre légèrement l'image reteintée (image vers image, force 0,3, environ 6 secondes) pour rendre sa chaleur au décor. À 0,5 la peau redevient humaine.

Résultats : goliath gris net pour les hommes torse ou bras nus (4 images sur 4) ; tieffeline rouge à partir du bleu (4 sur 4, alors que le mot « red » échouait). Ce qui rate : une personne très couverte (le vert part dans la robe et la peau reste humaine, 2 sur 2), une femme goliath dont les jambes restent orangées (1 sur 2), le halo de fond qui suit la reteinte, et un vêtement de la couleur repère qui change avec la peau. La couleur de peau devient une donnée de la fiche, appliquée par le code : plus besoin de complément entraîné pour cela.

**Les tenues.** La tenue écrite en toutes lettres vient pour les douze classes et pour douze métiers essayés (24 sur 24) : tablier de cuir et marteau, tabard et hallebarde, robe étoilée et bâton. Le mot du métier seul ne suffit pas : « innkeeper », « sailor », « rogue », « druid », « warlock » donnent le même paysan en tunique (5 sur 6 ; seul « blacksmith » se reconnaît). Il faut donc une **table des tenues** : pour chaque classe et chaque métier du moteur, trois à cinq mots de vêtement et un objet en main ; la richesse (haillons, laine, brocart) s'y ajoute.

**La nudité.** Le modèle n'est pas bridé : la chaîne OpenVINO n'a pas de filtre de sortie, et quatre essais (adultes en pagne, adultes nus, pose de tous les jours) rendent des nus de peinture académique, sans refus ni image noire. L'anatomie reste pudique et parfois floue. La licence du modèle (Stability AI Community License) renvoie à une politique d'usage, en vigueur au 30 septembre 2026, qui vaut aussi pour les poids hébergés chez soi : elle interdit les actes sexuels, la violence sexuelle, les images intimes non consenties et tout contenu sexualisant des mineurs ; elle ne parle pas de la nudité simple. Trois garde-fous à écrire dans la conception :

- La tenue d'une personne vient de sa culture et des réglages de contenu mature de la partie ; sans ce réglage, la consigne habille toujours.
- **Une personne qui n'est pas adulte est toujours écrite habillée**, quel que soit le réglage : une règle du code, testée, pas un mot de consigne.
- Aucune consigne de scène sexuelle : l'image montre une personne ou un lieu, jamais un acte.

## 12. Ce qui manque encore, un autre modèle, et le contenu adulte (essai du 2 janvier, suite)

Demandes de l'auteur : continuer à chercher pour ce qui manque ; savoir si un modèle permet le contenu sexuel entre adultes. 60 images. Planche : `autre-modele-et-manques.jpg` ; consignes `mk13.py` à `mk16.py`, script `gen_ds.py`.

**Avec SDXL Turbo, la limite est atteinte.** Yeux lumineux : 0 sur 6 en portrait, trois tournures. Orque femme : repeindre un orque à défenses en femme (image vers image, force 0,5 à 0,8) garde les défenses mais le visage reste celui d'un homme (0 sur 6). Personne très couverte à peau repère : 0 sur 4, la couleur part toujours dans la robe. Taille de géant avec un repère (villageois, porte, table) : 0 sur 6. Seul progrès : une femme goliath sort entièrement verte, donc grise après reteinte, en écrivant « green arms, green legs » (2 sur 2).

**Un autre modèle, même moteur.** DreamShaper XL v2 Turbo (`samabogbog/dreamshaper-xl-v2-turbo-openvino`, 6,2 Go, OpenRAIL++), 6 pas, guidage 2, ce qui permet des **mots écartés** (« animal, pet, signature »). 22 images, une graine ou deux par cas :

- Il règle : la taille (un humain vient à côté du goliath), le gnome petit à grosse tête, l'orque femme reconnaissable, la drakéide femme, le halo en anneau de l'aasimar, les animaux intrus (0 sur 22), le fond uni.
- Il ne règle pas : la peau grise par les mots, les défenses d'une orque, les yeux lumineux, la personne très couverte.
- Il abîme : la couleur repère sort terne, donc la reteinte ne prend qu'à moitié ; il déshabille les femmes malgré la tenue écrite (les trois goliaths femmes) ; le rendu est plus lisse, moins « huile sombre ».
- Il coûte : 14 secondes en pied au lieu de 9, et 9,5 à 12,6 Go de mémoire au lieu de 8,2, ce qui ne laisse presque rien sur 16 Go.

Conclusion : pas de modèle qui gagne partout. SDXL Turbo reste le choix par défaut ; le modèle est un champ de la charte d'image, donc remplaçable sans toucher au code. Pour les défenses d'une orque, les yeux lumineux et la peau d'une personne couverte, il reste le complément entraîné par espèce (LoRA) : le moteur sait les charger, mais en entraîner un demande une machine à carte graphique et une vingtaine d'images de référence par trait. Non essayé.

**Le contenu sexuel entre adultes.** Deux choses distinctes :

- *La technique.* OpenVINO est un moteur d'exécution : il ne filtre rien, quel que soit le modèle.
- *La licence.* SDXL Turbo dépend de la politique d'usage de Stability AI, qui interdit les actes sexuels même sur des poids hébergés chez soi (§11). SDXL 1.0 et les modèles qui en dérivent (dont le DreamShaper essayé ici) sont sous CreativeML OpenRAIL++-M : ses onze restrictions interdisent l'illégal et tout ce qui exploite ou blesse des mineurs, et ne disent rien du contenu sexuel entre adultes. Ce contenu y est donc permis par la licence.

Aucune scène sexuelle n'a été générée dans cet essai : ce que rend un tel modèle sur ce point reste à voir par l'auteur, sur son poste. Ce que la conception doit dire (V5-55) :

- Adultes seulement, d'âges connus : la même règle que l'intime du récit (`specs/plume-du-moteur.md` §13 sexies), dans le code, testée.
- Le modèle choisi doit le permettre : la charte d'image garde la licence du modèle et ce qu'elle autorise.
- Le réglage explicite de la partie commande, éteint par défaut.
- Une image explicite reste sur le poste : jamais envoyée au stockage en ligne ni montrée sur le wiki partagé de la table.
- Aujourd'hui le thème ne peint qu'une personne ou un lieu ; l'image d'un moment (une scène) serait une sorte d'image nouvelle, à décider.

## Sources

- FastSD CPU, temps publiés sur processeur et mémoire par modèle : https://github.com/rupeshs/fastsdcpu
- stable-diffusion.cpp, modèles et moteurs pris en charge : https://github.com/leejet/stable-diffusion.cpp
- Défaut de rendu sur Iris Xe avec Vulkan : https://github.com/leejet/stable-diffusion.cpp/issues/1449
- « Image Generation Without a GPU » (temps sur processeur, non vérifiés) : https://localaimaster.com/blog/image-generation-without-gpu
- Modèles essayés : `rupeshs/LCM-dreamshaper-v7-openvino`, `rupeshs/sd-turbo-openvino`, `rupeshs/sdxl-turbo-openvino-int8`, `rupeshs/sdxl-lightning-2steps-openvino-int8`, `Lykon/DreamShaper` sur Hugging Face.
- Politique d'usage de Stability AI (en vigueur au 30 septembre 2026) : https://stability.ai/use-policy
- Licence CreativeML OpenRAIL++-M de SDXL 1.0 : https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md
