# Audit — le moteur de simulation : réalisme et légèreté

**Date :** 30 décembre 2026 · **Fil :** « Auditer le moteur de simulation » · **Rédigé par :** Fable · **Code lu :** `master` à `21d1a58`

## 1. La question de l'auteur

> J'aimerais rendre le moteur de simulation le plus réaliste possible tout en étant le plus léger possible en termes d'ordinateur capable de faire tourner cette simulation. Sois critique avec ce qu'on a fait jusqu'ici.

L'audit porte sur la simulation au sens du cap (`docs/CAP.md` §2, étape 3 « faire vivre ») : l'histoire du monde (`src/core/worldgen/history/`), le présent des villes et des personnes (`src/core/worldgen/`, `psyche`, `intrigues`, `economie`, `nature`, `weather`, `voyage`), et leur câblage au tour de jeu (`src/server/services/`). Les règles de D&D (combat, sorts) n'y sont pas.

## 2. Verdict en cinq phrases

1. **Le calcul n'est pas ce qui pèse.** Toute l'histoire d'un monde se calcule une fois en quelques secondes, une année de jeu en moins d'un dixième de seconde. N'importe quel portable y suffit.
2. **Ce qui pèse est ailleurs** : le modèle d'IA (plusieurs gigaoctets de mémoire, la minute par tour), les allers-retours avec la base à chaque tour, et la taille de ce que la simulation range en base.
3. **Un défaut de rangement peut remplir la base gratuite** : chaque saison passée dans une ville recopie tout le monde dans l'historique des révisions (§4.1). C'est le seul point urgent.
4. **Le réalisme est large mais jamais éprouvé** : vingt-quatre couches en trois semaines, 245 tickets cochés, et aucune partie jouée de bout en bout pour dire ce qui se sent en jeu. On a réglé des fréquences, pas vérifié une expérience.
5. **La suite la plus rentable n'est pas une couche de plus**, c'est un gel de la largeur, un banc de partie entière sans IA, et un tri de ce que le présent utilise vraiment.

## 3. Ce qui a été mesuré

Conteneur de Claude (Xeon 2,1 GHz partagé, quatre cœurs, Node 22), code compilé par `esbuild`, carte Anteau (681 villes, 9 États, 779 liens), 2 000 ans. Le portable de l'auteur n'a pas été mesuré (V4-233 reste ouvert pour cela).

| Mesure | Valeur | Cible écrite | Écart |
|---|---|---|---|
| Histoire entière, 2 000 ans (`simulateHistory`) | 5,8 à 6,5 s | 1,5 s (§12.9), 3 s (§9) | × 4 et × 2 |
| Dont population | 1,7 s | 150 ms | × 11 |
| Dont politique, guerres, convergence | 0,8 s | 400 ms | × 2 |
| Mémoire prise pendant le calcul | 60 à 90 Mo | aucune | |
| Journal complet, puis frise gardée | 51 308 faits, 1 300 gardés | 1 300 | tenu |
| Une année de jeu (`avancerDUnAn`) | 79 ms | 5 ms | × 16 |
| Rattrapage d'une ville, quatre saisons | 39 ms | « quelques ms » | |
| Monde abstrait en JSON | 639 ko | | |
| Résumé de l'histoire (`generated_world.history`) | 432 ko | 150 ko | × 3 |
| Instantané compressé (`generated_world.simulation`) | 223 ko | 70 ko mesurés le 7 décembre | × 3 |
| Bloc `generated_world` entier | ≈ 1,3 Mo | | |
| Banc de cohérence, dix graines d'Anteau | 3 fourchettes de réglage en écart, 12 budgets de temps en écart | 0 | |

Les trois fourchettes en écart sur `master` : `liens_peu_frequente` (19,3 % pour 25 à 40 %), `bandes_vivantes` (9,3 pour 2,5 à 6,7), `bandes_chez_les_vaincus` (1,41 pour 2 au moins). `famines_longues` est à 50,0 % pour un maximum de 50 %.

Lecture honnête des temps : un monde se crée une fois, et 6 secondes derrière une barre d'avancement ne gênent personne. 79 ms une fois par année de jeu non plus. Les budgets écrits sont donc dépassés sans que cela se sente. Le vrai enseignement est la **pente** : le 7 décembre, l'histoire prenait 36 ms, le résumé 148 ko, l'instantané 70 ko. Trois semaines plus tard, c'est × 170, × 3 et × 3, et aucun des dépassements n'a arrêté un ticket.

## 4. Critique : la légèreté

### 4.1 Urgent : chaque saison recopie le monde dans les révisions

`rattraperLaVilleDeLaScene` (une fois par ville et par saison) et le passage d'une année récrivent le bloc `generated_world` puis le bloc `timeline`, par `updateBlockContent`. Or `updateBlockContent` appelle `recordBlockRevision`, qui enregistre dans `entity_revisions` une copie de **tous les blocs de la fiche** (`buildEntitySnapshot`, `src/server/services/entityHistory.ts`). La fiche de la frise porte les deux blocs : chaque écriture y dépose environ 1,5 Mo, et une saison en fait deux.

Estimation : 3 Mo par saison passée en ville (un peu moins une fois compressé par Postgres, l'instantané étant déjà compressé). La base gratuite fait 500 Mo, et un débordement coupe l'app pour toute la table (`docs/QUOTAS.md`). Une centaine de saisons de jeu, toutes parties confondues, suffit. Rien ne purge ces révisions, et la copie d'un monde pour une nouvelle partie les emporte.

Ce point est déduit de la lecture du code, pas mesuré en base. Pour le confirmer sur la vraie base (lecture seule) :

```sql
select count(*) as revisions,
       pg_size_pretty(sum(pg_column_size(r.snapshot))::bigint) as poids
from entity_revisions r
join entities e on e.id = r.entity_id
where e.entity_kind = 'world_timeline';
```

**Mesuré par l'auteur sur la vraie base, le 30 décembre** : 6 révisions, 1,3 Mo en tout, soit environ 220 ko chacune. L'estimation ci-dessus était sept fois trop haute (Postgres compresse mieux que compté, et les mondes en base sont plus petits). Le mécanisme est réel, mais il n'est pas urgent : il se corrige avant de jouer longtemps (V4-260). Le §2, point 3, et la ligne 1 du §7 se lisent avec cette mesure.

Remède proposé (un ticket, Opus, sans migration) : les écritures du moteur sur cette fiche ne créent pas de révision, comme une écriture `system` ; et une purge des révisions déjà écrites, que l'auteur lance lui-même.

### 4.2 Tout le monde tient dans un seul bloc JSON

Le bloc `generated_world` porte la carte (639 ko), le résumé (432 ko) et l'instantané (223 ko). Chaque saison, le serveur le lit en entier, le valide par Zod, décompresse l'instantané, simule une ville, recompresse et récrit les 1,3 Mo. La carte, les voyages et la révélation des lieux lisent le même bloc. C'est simple et sûr (une écriture, une version), mais c'est le contraire de léger : on déplace 1,3 Mo pour changer quelques octets d'une ville.

Ce n'est pas à corriger sur la base en ligne. C'est à trancher **avant la V5** (base embarquée) : la carte ne change jamais, le résumé change une fois par an, l'instantané chaque saison. Trois rangements, trois rythmes.

### 4.3 Le tour de jeu n'a jamais été mesuré en entier

`docs/QUOTAS.md` décrit des dizaines de postes de consommation par tour, chacun écrit par le ticket qui l'a ajouté (« une lecture de plus »). Personne n'a la somme. `turnLoop.ts` compte 188 `await`, `soloNpcTurns.ts` 8 400 lignes. Le ticket qui devait mesurer un tour réel avec un petit modèle, V4-16, est l'un des huit encore ouverts, alors que le thème du récit qu'il devait guider est fini.

Pour la personne qui joue, le temps d'un tour est : le modèle d'IA (la minute acceptée par l'auteur), puis les allers-retours avec la base en ligne (des dizaines, à 30 à 100 ms chacun), puis le moteur (négligeable). Alléger la simulation ne changera rien à ce temps ; compter et grouper les lectures, si.

### 4.4 La machine minimale, dite honnêtement

| Ce qui tourne | Ce qu'il demande |
|---|---|
| La simulation (histoire, présent, règles) | Un cœur, 100 Mo, quelques secondes à la création |
| L'app (Electron, Next) | 0,5 à 1 Go de mémoire |
| La base | En ligne aujourd'hui ; embarquée en V5 |
| Le modèle d'IA de 3 à 4 milliards de paramètres | 3 à 4 Go de mémoire, et c'est lui qui fixe la durée du tour |

Le cran « sans récit » (V4-225) existe déjà : c'est le vrai plancher. Une machine de 4 Go fait tourner tout le jeu sans IA. Le moteur n'a donc pas besoin d'un autre langage ni de WebAssembly : la décision de la spec (§9, rester en TypeScript) reste juste.

### 4.5 Les budgets ne retiennent rien

Le banc de cohérence est un bon outil, mais il ne tourne que quand quelqu'un le lance : le dépôt n'a pas d'intégration continue pour les tests, et les fourchettes d'Anteau ne sont dans aucun test. `master` porte aujourd'hui 15 écarts. Une cible qu'on dépasse sans conséquence n'est plus une cible : soit on la relève d'après une mesure (les 1,5 s datent de huit couches), soit elle bloque.

## 5. Critique : le réalisme

### 5.1 La largeur a pris le pas sur l'usage

En trois semaines, le pas annuel est passé de 8 à 24 couches : climat, terres, catastrophes, récoltes, population, nature, économie, routes, bandes, monnaie, édits, vice, politique, règnes, guerres, religions, mœurs, puissances, réponses, violences, servitude, société, courants, convergence. `src/core/worldgen` pèse 35 000 lignes, soit un quart du noyau.

La personne qui joue voit **une ville à la fois, à hauteur de personnage**. De ces 24 couches, ce qui lui parvient passe par un entonnoir étroit : le « présent » d'une ville (quelques dizaines d'octets posés sur sa page), le régime, les rumeurs, le tamis du présent, quelques lignes données au récit. Personne n'a dressé la liste de ce que chaque couche change **à l'écran ou dans une décision du moteur** pendant une partie. Une couche qui ne change rien de perceptible coûte du réglage, du poids en base et du risque de dérèglement, sans rendre le monde plus vrai pour qui joue.

Le cap (§4) rangeait ces thèmes « après le récit et les règles jouables », et « en attente : les suites de l'histoire du monde qui ne servent pas le récit ». Ils ont été faits quand même, parce que les fils s'enchaînent seuls. Ce n'est pas du travail perdu, mais c'est du travail non éprouvé.

### 5.2 On règle des fréquences, pas des enchaînements

Le banc vérifie des parts (« 0,5 à 2 famines par ville et par siècle », « 15 à 30 % du temps en guerre »). Ces fourchettes viennent de notre intuition, pas de sources. Et plusieurs réglages sont à la limite : `famines_longues` tient à 50,0 % pour 50 %, et les notes de travail disent « aucune marge ». Chaque couche ajoutée en a déréglé d'autres ; on a alors retouché les constantes jusqu'à rentrer dans la fourchette. C'est de l'ajustement de courbe : le monde a les bonnes statistiques, sans garantie que ses histoires se tiennent.

Ce que le banc fait bien, et qu'il faut garder : les invariants de cause (aucun événement sans cause, pas de famine près de greniers pleins, pas de guerre sans morts). C'est cela, le réalisme utile à un récit : pouvoir répondre à « pourquoi ? ».

### 5.3 Le présent est imposé au passé

La couche de convergence plie l'histoire pour qu'elle retombe sur la carte d'Azgaar : populations, peuples, frontières, capitales, puis des « traités, ralliements, héritages » datés dans les dix dernières années pour régler le reste. C'était le bon choix quand la carte venait d'un import (choix H1 de l'auteur). Mais la carte se génère maintenant dans l'app (V4-244 à 246). Pour un monde généré, la convergence n'a plus de raison : le présent devrait **sortir** de l'histoire. Tant qu'elle reste, les deux derniers siècles de chaque monde sont en partie du théâtre, et c'est justement la période dont les PNJ se souviennent.

### 5.4 Un ordre fixe, un pas d'un an

Les couches passent dans un ordre figé, une fois par an. Les effets de retour prennent donc une année de retard, et l'ordre crée des pièges déjà rencontrés (les guerres passent après les récoltes, la population et l'économie ; une guerre en cours « réserve » l'année suivante). Pour des siècles vus de loin, l'année suffit. Mais à hauteur de personnage, tout ce qui compte se joue en jours : une disette, une épidémie, un siège. Seule la ville du personnage se rattrape à la saison ; la ville voisine, à une journée de marche, vit encore au pas de l'an.

### 5.5 Des agrégats partout, des personnes après coup

Le choix de simuler des agrégats (une ville est des nombres) et de tirer les personnes à la découverte est le bon pour la légèreté, et il est conforme aux décisions de l'auteur. Sa limite pour le réalisme : les figures de l'histoire sont tirées **après** la simulation, à partir des événements. Aucune personne n'a causé quoi que ce soit ; l'histoire est faite par des taux. Dwarf Fortress fait l'inverse (des personnes agissent, les statistiques en sortent), et c'est ce qui donne ses histoires. On ne peut pas simuler chaque habitant, mais on peut en simuler quelques centaines qui pèsent (souverains, chefs de bande, prélats, grandes maisons) et laisser le reste en agrégats.

### 5.6 Un seul monde d'étalonnage

Tout est réglé sur Anteau (dix graines de la même carte). Le monde d'essai n'a que cinq villes, et un monde intermédiaire a été écarté. Les cartes générées font 650 à 1 250 villes, avec d'autres géographies. Rien ne dit que les fourchettes tiennent sur un archipel ou un continent désertique.

### 5.7 Des détails de construction qui fragilisent

- L'histoire d'après le présent relit des faits en **découpant les identifiants de la frise** par expressions régulières (`regnesDeLaFrise`, `rulerNameOfTitle` relit même un nom dans un titre en français). Un libellé qui change casse la succession en silence.
- L'instantané porte une version unique (`__v: 1`) et une quinzaine de champs facultatifs « absents d'un instantané écrit avant ». Une partie commencée avant une couche vit donc une autre simulation qu'une partie neuve. C'est tolérable, mais aucun test ne rejoue un vieil instantané.
- La simulation du tour (`soloNpcTurns.ts`, 8 400 lignes) vit dans `src/server`, mêlée aux requêtes. Le noyau pur, testable en millisecondes, est la force du projet ; cette partie-là y échappe.

## 6. Ce qui est bien fait, et qu'il ne faut pas toucher

- **Le noyau pur et déterministe** : même graine, même monde. Un tirage par couche, par année et par ville (`tirage`), si bien qu'ajouter une couche ne décale pas les autres.
- **Les causes** : chaque événement porte la sienne, et le banc refuse un fait sans cause.
- **Le tamis** : 51 000 faits vécus, 1 300 gardés. La frise ne grossit pas avec la durée.
- **Deux niveaux de détail** : fin près du personnage, grossier au loin, avec rattrapage à l'arrivée.
- **Rien de dérivé n'est stocké** quand on peut le retirer à graine fixe (artefacts, classes sociales).
- **L'IA ne produit aucune donnée**, et le jeu tourne sans elle.

## 7. Ce que je recommande, par ordre

| # | Quoi | Pourquoi | Prix |
|---|---|---|---|
| 1 | **Arrêter les révisions du monde simulé**, et purger celles déjà écrites (§4.1) | Seul risque de panne pour toute la table | Petit, Opus, sans migration ; la purge est un SQL lancé par l'auteur |
| 2 | **Geler la largeur** : aucune couche nouvelle tant que les points 3 et 4 ne sont pas faits | Chaque couche dérègle les autres et alourdit la base | Une décision |
| 3 | **Un banc de partie entière, sans IA** : un script joue cent jours de jeu au cran « sans récit » (se lever, parler, acheter, voyager, dormir), compte les requêtes, le temps du moteur et la taille écrite par tour, et relève ce que la simulation a montré au personnage | Donne enfin la somme d'un tour, et dit quelles couches se sentent | Moyen, Opus ; sur une base locale, coût nul sur la base en ligne |
| 4 | **La table « couche → ce qu'on en voit en jeu »** : pour chacune des 24 couches, ce qu'elle change à l'écran ou dans une décision. Une couche sans effet visible reçoit un effet, ou sort du pas annuel d'après le présent | Le réalisme qui compte est celui qu'on rencontre | Petit, Fable (lecture et rédaction), puis des tickets ciblés |
| 5 | **Mesurer sur la Surface** (V4-233 et V4-16) et récrire les budgets d'après la mesure ; mettre les fourchettes d'Anteau dans un test lancé avant chaque fusion d'une couche | Des cibles qui retiennent | Petit ; demande l'auteur dix minutes |
| 6 | **Couper la convergence pour un monde généré** : le présent sort de l'histoire, la carte en reçoit ses frontières et ses populations | Les deux derniers siècles deviennent vrais | Moyen à gros, Opus ; conception par Fable d'abord |
| 7 | **Quelques centaines de personnes qui pèsent** dans le pas annuel (souverains, chefs, prélats), dont les choix causent les événements | Le saut de réalisme le plus net pour le récit | Gros ; à concevoir, pas avant d'avoir joué |
| 8 | **Avant la V5** : ranger la carte, le résumé et l'instantané séparément, et n'écrire que ce qui change | Divise par dix ce que chaque saison déplace | À décider avec le schéma de la base embarquée |
| 9 | **Les voisines au même pas que la ville du personnage** : rattraper à la saison les villes à moins de quelques jours de route | Cohérence de ce qu'on apprend en voyageant | Petit à moyen, après le point 3 |

Les points 1 à 5 ne changent aucune histoire déjà générée. Les points 6 et 7 en changent : ils demandent le choix de l'auteur.

## 7 bis. Les tickets

Les recommandations et les demandes de l'auteur du 30 décembre (émergence à la manière de Dwarf Fortress, vie des PNJ) sont les tickets V4-260 à V4-274, `docs/backlog-v4/14-la-simulation-eprouvee/`.

## 8. Ce que cet audit n'a pas fait

- Aucune mesure sur le portable de l'auteur ni sur la base en ligne.
- Le poids des révisions (§4.1) est déduit du code ; la requête du §4.1 le confirmera.
- Les modèles de chaque couche n'ont pas été relus un par un contre des sources historiques ; la critique du §5 porte sur la méthode de réglage et sur la structure.
- Le moteur de règles (combat, sorts, briques) est hors du champ.
