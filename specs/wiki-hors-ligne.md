# Le wiki de la table hors ligne (V5-6)

**Décisions :** ADR 0141 (le principe : comparer bloc par bloc, arbitrer les vrais conflits), ADR 0243 (le détail : un registre en fichier, le retour en cinq pas, sans migration). S'appuie sur les ADR 0065 (version attendue), 0140 (lignes telles quelles, identifiants gardés), 0234 (comptes de la machine), 0238 (deux bases, une app) et 0239 (registre d'empreintes).
**Tickets :** V5-86 à V5-96, `docs/backlog-v5/02-le-wiki-hors-ligne/`.
**Rien n'est codé.** Ce document est la ligne directrice de ces tickets ; le code fera foi ensuite.

L'auteur prépare rarement sans Internet, mais veut pouvoir le faire : emporter le monde de sa table sur sa machine, y écrire, puis, au retour, comparer avec ce que les personnes de la table ont écrit en ligne entre-temps, et arbitrer.

---

## 1. Vocabulaire

| Terme | Sens |
|---|---|
| **la table** | La base en ligne, lue à `127.0.0.1` (ADR 0238). Elle fait foi : les personnes de la table n'écrivent que là |
| **la machine** | La base du poste, lue à `solo.localhost` |
| **emporter** | Copier un monde de la table sur la machine, lignes telles quelles, identifiants gardés |
| **le repère** | Ce qu'était chaque ligne en ligne au moment où on l'a emportée. C'est lui, et lui seul, qui dit de quel côté une ligne a changé |
| **le registre** | Le fichier de la machine qui garde le repère d'un monde emporté |
| **le retour** | La comparaison des deux côtés au repère, l'arbitrage, puis l'écriture |
| **monter, descendre** | Un changement de la machine monte vers la table ; un changement de la table descend vers la machine |
| **une unité** | Le plus petit morceau qui se compare d'un bloc (§4) |
| **réaligner** | Reposer sur la machine la ligne de la table telle quelle, une fois l'unité réglée |

## 2. Invariants

Un ticket qui ne peut pas en tenir un s'arrête et demande.

- **W1. La table fait foi.** Après un retour, toute ligne réglée est sur la machine la copie exacte de celle de la table. La machine ne garde jamais « sa » version d'une ligne réglée.
- **W2. Le repère décide, pas les dates.** Une ligne a changé d'un côté si elle diffère du repère de ce côté. Les horloges des deux bases ne se comparent jamais pour décider ; la date ne sert qu'à présélectionner un choix à l'écran.
- **W3. Une absence ne vaut suppression que contre le repère.** La machine ne reçoit que ce que la personne peut lire en ligne : sa copie est partielle. Une ligne absente d'un côté n'est « supprimée » que si le registre la connaît.
- **W4. Tout ce qui monte passe par les services existants**, sous la session en ligne de la personne : `canEditEntity`, Zod, version attendue (ADR 0065), RLS. Jamais le client service-role (règle 2), jamais une écriture directe par un dépôt nouveau qui contournerait un service.
- **W5. Un conflit ne se règle jamais seul.** Ni le plus récent, ni la table, ni la machine ne gagne sans un choix de la personne. Un refus de version périmée pendant l'écriture redevient un conflit, pas une erreur.
- **W6. Rien n'est perdu.** La version écartée d'un conflit est inscrite dans l'historique en ligne de la fiche (`entity_revisions`) avant que la version gardée ne s'écrive. Si elle ne peut pas s'inscrire, l'unité n'est pas réglée.
- **W7. Le retour n'élargit jamais une visibilité de lui-même.** Une ligne traverse avec sa visibilité exacte (`visibility_level`, `visibility_scope_id`, `is_public`). Quand deux visibilités sont en jeu et que la personne n'a pas choisi, c'est la plus fermée.
- **W8. Aucune requête ne lit les deux bases** (I6 de `specs/deux-bases-une-app.md`). Ce qui passe d'un côté à l'autre voyage par un passage à jeton d'usage unique (`lib/poste/passage`), comme les règles et les parties.
- **W9. Le retour se reprend.** Coupé à n'importe quel pas, le relancer donne le même résultat : chaque pas est sans effet la seconde fois, et deux lignes identiques des deux côtés ne sont jamais un conflit.
- **W10. Ce qui reste en ligne ne monte jamais** (§3.3), même si la machine l'a modifié par erreur : la comparaison l'ignore et le réalignement l'écrase.

## 3. Ce qui s'emporte

### 3.1 Qui, quoi

- Seul **un monde dont la personne est propriétaire** s'emporte (`worlds.owner_id`). Le monde d'une autre table, où elle joue, ne s'emporte pas : même règle que les rulesets (ADR 0239).
- Un monde à la fois, sur un geste. Une partie solo n'est pas concernée : son monde est le sien et suit l'ADR 0241.
- La lecture se fait **sous la RLS de la personne**. Ce qu'elle ne peut pas lire ne vient pas : le cahier privé d'une autre personne (`notes`, visibilité `user`), un bloc `private` d'un autre compte.
- **Les règles d'abord** : les rulesets du monde se copient par le chemin de l'ADR 0239, avant le monde, parce que les fiches les citent. Ils ne remontent jamais (sens unique, inchangé).

### 3.2 La liste des tables

Une liste nommée `WIKI_CARRIED_TABLES` (à côté de `GAME_SAVE_TABLES`, `src/core/saves/tables.ts`) dit, pour **chaque table de la base**, son sort ; un test la confronte aux types générés, comme pour la sauvegarde : une table ou une colonne nouvelle fait échouer les tests tant qu'elle n'a pas dit son sort.

| Table | Sort | Unité de comparaison |
|---|---|---|
| `worlds` (la ligne du monde) | emportée, modifiable | par champ : `name`, `calendar`, `entity_kind_order`, `wiki_background`, `wiki_welcome_message` ; `owner_id`, `slug`, `default_ruleset_id` ne montent jamais |
| `entities` | emportée, modifiable | l'en-tête, par champ (§4.1) |
| `entity_true_names` | emportée, modifiable | un champ de l'en-tête de sa fiche |
| `blocks` | emportée, modifiable | le bloc : contenu et visibilité ensemble, l'ordre à part (§4.2) |
| `block_images`, `map_layers`, `map_regions`, `map_pins` | emportées, modifiables | la ligne entière, rattachée à son bloc (§4.3) |
| `relations` | emportée, modifiable | la ligne entière, reconnue par sa clé naturelle (§4.4) |
| `assets`, `entity_assets` et les fichiers | emportés, modifiables | la ligne entière ; le fichier ne change jamais (§4.5) |
| `entity_templates`, `world_radio_stations` | emportées, modifiables | la ligne entière |
| `entity_mechanical_revisions` | emportée, immuable | une ligne neuve d'un côté s'ajoute de l'autre, renumérotée (§4.6) |
| `personality_events` | emportée, lecture seule | ne monte pas : ils naissent du jeu |
| `world_members`, `campaign_characters` (les fiches de personnages joueurs), `campaigns` (identifiant et nom) | emportées, lecture seule | ne montent pas ; servent aux portées de visibilité, aux noms et au verrou du §3.3 |
| `profiles` des membres | comptes témoins (§3.4) | ne montent pas |
| `entity_revisions` | **reste en ligne** | l'historique ne voyage pas : chaque base numérote le sien (§4.7) |
| `entity_grants`, `share_links`, `campaign_invites` | **restent en ligne** | des droits et des jetons qui ne valent que dans leur base |
| séances, événements, combats, jets, messagerie, agenda, découvertes, état de scène, `ai_*`, `chunks`, `embedding_queue` | **restent en ligne** | §3.3 |
| `rulesets` et leurs tables | copiées par l'ADR 0239 | sens unique |

### 3.3 Ce qui reste en ligne seulement

L'ADR 0141 (point 6) : une séance en cours, les combats, les jets, l'état de jeu des personnages des joueurs.

- **Les tables de jeu ne s'emportent pas** au premier lot. L'ADR 0141 disait « hors ligne, ils se lisent » : ce qui se lit est ce qui vit dans le monde (le Livre de sessions, qui est fait de fiches, et les fiches des personnages). Les journaux d'événements, les combats et les jets ne sont pas copiés : ils pèsent lourd en sortie réseau (`docs/QUOTAS.md`) pour une lecture que personne n'a demandée. L'ADR 0243 note ce resserrement ; un ticket le rouvrira si la lecture manque.
- **Les fiches des personnages joueurs sont verrouillées sur la machine.** Une fiche citée par `campaign_characters` avec `is_pc` est en lecture seule hors ligne, blocs compris : son état bouge en séance, en ligne. Le registre garde la liste de ces fiches au moment de l'emport (`verrouillees`). Le verrou se pose dans le service (à côté de `canEditEntity`, côté machine seulement), et la comparaison l'applique une seconde fois (W10).
- **Dévoiler une fiche à la table** (`entity_discoveries`, monstres dévoilés) est un geste de table : en ligne seulement. `is_public`, lui, est un champ de l'en-tête et traverse.
- **L'IA** : aucune proposition (`ai_proposals`) ne traverse ; les morceaux du RAG sont dérivés (règle 16) et ne se calculent pas pour un monde emporté. La recherche par nom marche sans eux.

### 3.4 Les comptes

Les lignes gardent leur auteur (`created_by`, `deleted_by`, portée `user`) : contrairement à une sauvegarde de partie, **rien n'est recalé sur la personne qui emporte**, puisque ces lignes reviendront à la table.

La machine reçoit donc un **compte témoin** par membre du monde : son identifiant et son nom affiché, rien d'autre (ni adresse, ni mot de passe). Un compte témoin n'ouvre jamais de session : seule l'app ouvre une session, et seulement pour la personne qui a prouvé en ligne qui elle est (ADR 0234). Il sert aux clés étrangères et à dire « écrit par Tamara » à l'écran.

### 3.5 Ce que l'emport consomme

À dire dans le ticket V5-88, mesuré, comme l'exige `docs/QUOTAS.md` :

- le **premier emport** lit le monde entier une fois (les lignes, puis les images par lots de 50 Mo, comme l'ADR 0240). Le ticket affiche le poids avant de commencer et le compare aux 5 Go mensuels de sortie réseau ;
- un **retour** lit d'abord une liste légère (identifiant, version, date, empreinte quand la ligne n'a pas de version), puis seulement les lignes qui ont changé. Ordre de grandeur : 60 octets par ligne, 1,5 Mo pour un monde de 25 000 lignes ;
- c'est pourquoi le retour part **sur un geste**, jamais sur une minuterie (à la différence des parties solo, ADR 0241).

## 4. Les unités de comparaison

Chaque unité a une **empreinte** : le condensé du JSON canonique de ses colonnes comparées (clés triées), sans `version`, `updated_at`, `created_at` ni colonne calculée. Même méthode que `empreinteDeFiche` (`src/core/rules/copieDesRegles.ts`). Deux unités de même empreinte sont égales, quels que soient leurs numéros de version.

`blocks.version` et `entities.version` ne suffisent pas à comparer **les deux côtés entre eux** : chacun est parti du même numéro et l'a incrémenté de son côté, deux contenus différents portent donc le même numéro. La version sert à deux choses : détecter vite qu'une ligne a bougé d'un côté (liste légère), et protéger l'écriture en ligne (version attendue).

### 4.1 L'en-tête d'une fiche, champ par champ

Champs : `name` avec `aliases` ; `entity_kind` ; `is_public` ; `display_order` ; la suppression (`deleted_at` nul ou non) ; le nom pour la table (`entity_true_names`) ; `current_mechanical_revision_id`.

Deux champs différents modifiés de part et d'autre ne sont pas un conflit : le MJ range ses fiches pendant qu'une joueuse renomme la sienne. Le même champ modifié des deux côtés en est un. Pour cela le registre garde la valeur emportée de ces champs, pas seulement une empreinte.

`slug` ne se compare pas : c'est le numéro de page, donné par la table (§5.1). `display_order` : quand il a bougé des deux côtés, celui de la table gagne sans question (un rangement n'est pas un texte ; W5 ne vise que les contenus).

### 4.2 Le bloc

Trois parts :

- **le contenu et la visibilité, ensemble** : `block_type`, `data`, `display`, `visibility_level`, `visibility_scope_id`. Un côté change le texte, l'autre la visibilité : **conflit**. Les fusionner seules pourrait montrer à la table un secret écrit dans un bloc que l'autre côté croyait encore caché (W7) ;
- **l'ordre** (`display_order`) : à part. Bougé d'un côté, il passe ; des deux, celui de la table gagne ;
- **l'appartenance** (`entity_id`) : un bloc ne change pas de fiche ; sinon c'est une suppression et une naissance.

On ne fusionne jamais le texte à l'intérieur d'un bloc (option D de l'ADR 0141, écartée).

### 4.3 Les lignes rattachées à un bloc

Calques, régions et épingles d'une carte, image d'un bloc Image. Chaque ligne est une unité entière, comparée par empreinte (elles n'ont pas de version). Elles suivent leur bloc : si le bloc est supprimé du côté gardé, elles partent avec lui ; si le bloc est en conflit, elles attendent son arbitrage et suivent le côté choisi.

Sans version attendue, l'écriture en ligne d'une de ces lignes n'a pas de filet : entre la comparaison et l'écriture (quelques secondes), une modification faite à la table serait écrasée. Le service de montée relit donc l'empreinte de la ligne juste avant de l'écrire et en fait un conflit si elle a bougé.

### 4.4 Les relations

Une relation se reconnaît par sa **clé naturelle** (`source_entity_id`, `target_entity_id`, `relation_type`), qui est unique en base, pas par son identifiant : la même relation créée des deux côtés est une convergence, et la machine prend l'identifiant de la table au réalignement. Le reste (`metadata`, visibilité) est une unité entière ; W7 s'applique.

Une relation neuve vers une fiche à la corbeille de l'autre côté monte quand même (la fiche existe) et le rapport le dit. Vers une fiche purgée, elle est abandonnée et le rapport le dit.

### 4.5 Les images

Un fichier ne change jamais : une image modifiée est une image nouvelle. Il n'y a donc que des naissances et des disparitions.

- Une image née sur la machine monte par le service de dépôt existant, avec son identifiant, avant le bloc qui la cite.
- En ligne, une image que plus rien ne désigne est effacée (ADR 0057). Si un bloc de la machine cite une image disparue en ligne, elle est redéposée depuis le fichier de la machine.
- Les visibilités des images traversent telles quelles.

### 4.6 Les révisions mécaniques

Immuables (règle 17). Aujourd'hui aucun écran n'en crée ; la règle est écrite pour le jour où ce sera le cas. Une révision née d'un côté s'ajoute de l'autre avec son identifiant ; son `revision_number` est redonné par la table (le suivant libre). Comme la ligne ne peut pas être modifiée sur la machine, le réalignement la retire et repose celle de la table, dans la même transaction : c'est une copie remplacée par son original, pas une révision retouchée. `current_mechanical_revision_id` est un champ de l'en-tête (§4.1).

### 4.7 L'historique

`entity_revisions` ne voyage pas. Sur la machine, les services écrivent l'historique local comme d'habitude ; il reste sur la machine et ses numéros ne rencontrent jamais ceux de la table. En ligne, chaque fiche qui reçoit une montée gagne **une** révision, écrite par le service (source `import`, note « Retour du wiki hors ligne, le … »).

## 5. L'algorithme

### 5.1 Les états et les cas

Pour chaque unité, chaque côté est dans l'un de ces états **par rapport au repère** : `pareil`, `modifié`, `supprimé`, `né` (absent du repère), `absent` (absent du repère et de ce côté).

| Machine ↓ · Table → | pareil | modifié | supprimé | né | absent |
|---|---|---|---|---|---|
| **pareil** | rien | **descend** (cas 1) | **descend** : supprimé sur la machine (cas 3) | — | — |
| **modifié** | **monte** (cas 1) | **conflit** (cas 4), sauf empreintes égales : convergence | **conflit** (cas 5) | — | — |
| **supprimé** | **monte** : supprimé en ligne (cas 3) | **conflit** (cas 5) | rien : le registre l'oublie | — | — |
| **né** | — | — | — | même identifiant ou même clé naturelle : convergence si égales, conflit sinon | **monte** (cas 2) |
| **absent** | — | — | — | **descend** (cas 2) | — |

Les cinq cas de l'ADR 0141 :

1. **Modifié d'un seul côté** : le changement passe.
2. **Né d'un côté** (page, bloc, relation, image) : ajouté de l'autre.
3. **Supprimé d'un seul côté**, intact de l'autre : la suppression passe.
4. **Modifié des deux côtés** : conflit.
5. **Supprimé d'un côté, modifié de l'autre** : conflit.

Deux compléments, pour W9 : des empreintes égales des deux côtés ne sont jamais un conflit (c'est ce que laisse un retour coupé après l'écriture en ligne) ; supprimé des deux côtés ne demande rien.

**« Supprimé en ligne » veut dire « plus lisible par la personne »** (W3) : un bloc passé en portée `user` d'une autre personne a le même effet qu'une suppression. Le texte de l'écran le dit (« supprimé ou retiré de ta vue »).

Ordre de traitement, celui des dépendances : images, fiches, révisions mécaniques, blocs, lignes rattachées, relations. Une unité qui dépend d'une unité en conflit attend son arbitrage.

### 5.2 Les numéros de page

Le `slug` d'une fiche est un numéro donné dans l'ordre de création, unique par monde (`nextNumericSlug`). Une fiche née hors ligne prend sur la machine le numéro suivant, et une fiche née en ligne pendant ce temps a pris le même.

Règle : **la table numérote.** Une fiche née sur la machine monte avec son identifiant (les liens dans le texte, nœuds `ref`, et les relations le citent) et **sans** son numéro : le service de création en ligne lui donne le suivant libre. Le réalignement repose la ligne de la table, la fiche change donc de numéro sur la machine. Rien ne s'y perd : une fiche née hors ligne n'a jamais été partagée par son adresse.

Le service de création en ligne accepte pour cela un identifiant fourni (un `uuid` validé par Zod, refusé s'il existe déjà) : c'est le seul changement de signature demandé aux services existants.

Deux fiches de même nom et de même genre nées chacune d'un côté ne sont pas un conflit : les deux existent. Le rapport les signale comme « doublon possible ».

### 5.3 Monter une unité supprimée en ligne

Quand la personne garde sa version d'un bloc supprimé (ou retiré de sa vue) en ligne, le bloc remonte avec un **identifiant neuf** : l'ancien existe peut-être encore en ligne, hors de sa vue. Ses lignes rattachées le suivent. Pour une fiche à la corbeille, garder la sienne la rétablit (`restoreDeletedEntity`) puis monte les changements ; pour une fiche purgée, elle est recréée avec son identifiant.

### 5.4 Le noyau

`src/core/wikiHorsLigne/`, pur (règle 19), tests d'abord :

- `empreinte.ts` : JSON canonique et empreinte d'une unité ;
- `unites.ts` : découper une fiche et ses lignes en unités, d'après `WIKI_CARRIED_TABLES` ;
- `comparer.ts` : `comparer(repere, machine, table) → Plan`, où `Plan = { montees, descentes, conflits, convergences, signalements }`, chaque entrée citant son unité, son cas et ce dont elle dépend ;
- `arbitrer.ts` : `appliquerLesChoix(plan, choix) → Ecritures`, et la présélection du §6.2 ;
- `registre.ts` : la forme du registre (Zod), et `apresLeRetour(registre, resultat)`.

Le noyau ne connaît ni la base ni le réseau : il reçoit trois listes d'unités et rend un plan. Toute la difficulté est là, et elle se teste en millisecondes, cas par cas du tableau.

## 6. Le retour, en cinq pas

Un écran de la machine mène les pas un à un (les navigateurs s'arrêtent après vingt redirections, ADR 0240) ; chaque pas est une requête qui ne lit qu'une base (W8).

| Pas | Côté | Ce qu'il fait | Écrit |
|---|---|---|---|
| 1. Relever | machine | lit le registre et le monde de la machine, rend ce que la machine a changé (unités, repère, contenu) | rien |
| 2. Comparer | table | lit la liste légère du monde en ligne, puis les lignes changées ; appelle `comparer` ; pour chaque conflit, joint la version en ligne, son auteur et sa date | rien |
| 3. Montrer | machine | garde le plan dans `retour-en-cours` ; l'écran montre le résumé et les conflits ; la personne choisit | le fichier du retour |
| 4. Écrire | table | applique les montées et les choix par les services existants, version attendue = celle lue au pas 2 ; inscrit les versions écartées (W6) ; rend les lignes de la table telles qu'elles sont après | la table |
| 5. Réaligner | machine | repose ces lignes et les descentes, d'un seul tenant ; met le registre à jour ; efface le fichier du retour | la machine, le registre |

- **Emporter est un retour** dont le registre et la machine sont vides : tout descend, rien ne monte. **Rafraîchir** un monde emporté sans rien avoir modifié est le même geste. Il n'y a qu'un mécanisme.
- **Rien ne s'écrit avant le pas 4**, et le pas 4 ne part que sur un geste (« Appliquer »), même sans conflit : le résumé du pas 3 dit d'abord ce qui va monter et descendre.
- **Un refus de version périmée au pas 4** (`PT409`, ADR 0065 : quelqu'un a écrit entre les pas 2 et 4) n'arrête pas le retour : l'unité revient au pas 3 comme un conflit nouveau, avec la version fraîche (W5). Les autres unités s'écrivent.
- **Une montée refusée par Zod ou par `canEditEntity`** (la personne a perdu un droit, un schéma a changé) est rendue telle quelle à l'écran, l'unité reste modifiée sur la machine, et le retour continue.
- **Le pas 5 écrit par le chemin de la reprise d'une sauvegarde** (lignes telles quelles, identifiants gardés, une transaction), sans recaler les comptes.
- **Coupures** : après le pas 4 et avant le pas 5, la table a tout reçu et le registre est en retard. Au retour suivant, ces unités sont « modifiées des deux côtés » avec des empreintes égales : convergence (W9), et le registre se rattrape.
- **Registre perdu ou illisible** : le monde de la machine n'a plus de repère. Le retour traite alors toute différence comme un conflit (jamais comme une montée), et le dit. Rien n'est écrasé.
- **Le monde n'est plus à la personne**, ou a été supprimé en ligne : le retour refuse au pas 2 et le dit. La copie de la machine reste lisible.

### 6.1 Ce qui se garde sur la machine

Dans le dossier de l'app, à côté de `copie-des-regles.json` :

- `mondes-emportes/<id du monde>.json`, **le registre** : la date de l'emport, la liste `verrouillees`, et par unité sa version en ligne, son empreinte, et pour un en-tête ses champs. Il ne contient aucun texte de bloc. Écrit après la base, jamais avant : un monde n'est « emporté » qu'une fois son registre écrit.
- `mondes-emportes/<id du monde>.retour.json`, **le retour en cours** : le plan, les versions en ligne des unités en conflit, les choix déjà faits. Il contient du texte réservé au MJ ; il est protégé comme la base de la machine, par la session Windows (ADR 0234), et il est effacé au pas 5.

Pourquoi des fichiers et pas une table : ADR 0243.

### 6.2 L'arbitrage

Pour chaque conflit, l'écran montre les deux versions côte à côte, qui a écrit en ligne et quand, et propose :

| Conflit | Choix |
|---|---|
| Bloc modifié des deux côtés | garder la mienne · garder celle de la table · garder les deux |
| Bloc supprimé d'un côté, modifié de l'autre | garder le bloc · garder la suppression |
| Champ d'en-tête, ligne de carte, relation | garder la mienne · garder celle de la table |
| Fiche supprimée d'un côté, modifiée de l'autre | garder la fiche · garder la suppression |

- **Garder les deux** : la version de la table reste à sa place ; la mienne devient un bloc neuf juste dessous, avec la plus fermée des deux visibilités (W7). Il n'est pas proposé pour un type de bloc unique par fiche (`character`, `inventory`, `settlement`… : la liste existe dans le code, le ticket V5-91 la cite).
- **Présélection** (ADR 0141, point 3) : la version la plus récente, sauf si la version en ligne vient d'une autre personne que celle qui arbitre : là, rien n'est présélectionné et « Appliquer » attend un choix.
- **Qui a écrit en ligne** : les blocs ne portent pas leur dernier auteur. Le pas 2 le lit dans l'historique en ligne de la fiche : la révision la plus récente dont l'instantané diffère de la précédente sur ce bloc ; à défaut, l'auteur de la dernière révision de la fiche. La lecture de l'historique est réservée au MJ du monde : c'est le cas de la personne (§3.1).
- **La version écartée** (W6) : si la personne garde la sienne, la version de la table est déjà dans l'historique en ligne (chaque écriture y laisse un instantané). Si elle garde celle de la table, un service nouveau, `inscrireLaVersionEcartee`, ajoute à l'historique en ligne une révision dont l'instantané est la fiche avec le bloc tel qu'il était sur la machine (source `import`, note « Version hors ligne écartée au retour du … »). Elle se relit et se rétablit par l'écran d'historique existant.
- L'écran est une **mécanique nouvelle de l'interface** : esquisses avant tout code (V5-92), catalogue mis à jour, libellés épicènes, pas d'émoji.

## 7. Sur la machine, entre l'emport et le retour

- Le monde emporté s'ouvre à `solo.localhost` avec les écrans du MJ, sous un bandeau qui dit « Monde emporté le … : ce que tu écris ici attend le retour » (I9 : le côté se voit par un texte).
- Les outils de table (séances, combats, jets, messagerie, agenda, liens de partage, propositions de l'IA) n'y sont pas offerts.
- Les fiches des personnages joueurs sont en lecture seule (§3.3).
- Chaque fiche modifiée depuis l'emport porte une marque, calculée à la lecture contre le registre (jamais stockée, règle 16) ; l'accueil de la machine dit combien d'unités attendent.
- Un monde emporté peut être **oublié** : la copie de la machine et son registre sont effacés, la table n'est pas touchée. Avec des modifications en attente, l'écran demande confirmation et les compte.

## 8. La sécurité, point par point

- **Règle 2** : aucun pas n'utilise le client service-role. En ligne, tout passe par la session de la personne.
- **Règle 4** : chaque pas valide son entrée par Zod, plan et choix compris. Le plan rendu au pas 4 n'est pas cru sur parole : la table ne lit dans les choix que des identifiants d'unité et une décision, et relit elle-même ses lignes.
- **Règle 5 et W7** : la visibilité traverse telle quelle. Le rapport du retour, affiché sur la machine, ne montre que ce que la personne peut lire en ligne.
- **Le jeton de passage** est à usage unique, trente secondes, et ne porte que lui-même dans l'adresse (ADR 0239).
- **Sur la machine**, la RLS est celle de la base en ligne : la personne y est propriétaire du monde. Les comptes témoins ne peuvent rien ouvrir (§3.4).
- **I8** : le côté machine n'appelle jamais la table. C'est le navigateur qui fait l'aller et retour.

## 9. Faut-il une migration ?

**Non.** Ni table nouvelle, ni colonne, ni contrainte :

- le repère vit dans un fichier de la machine (ADR 0243) ;
- `entity_revisions.change_source` accepte déjà `import` ;
- la création d'une fiche avec un identifiant fourni est un paramètre de service, pas de schéma ;
- les comptes témoins s'écrivent dans `auth.users` de la machine, qui est à nous (ADR 0234).

Si un ticket découvre le contraire, il s'arrête et demande, avec le SQL complet.

## 10. Les tests exigés

- **Noyau** : un test par case du tableau du §5.1, pour chaque genre d'unité ; les propriétés W9 (rejouer un plan appliqué ne rend que des convergences) et W3 (une ligne inconnue du registre n'est jamais supprimée).
- **Structure** : `WIKI_CARRIED_TABLES` contre les types générés ; aucun service du retour n'importe le client service-role.
- **Intégration** (base locale, comptes de test existants, jamais de compte neuf) : une montée refuse une version périmée et rend un conflit ; une version écartée se relit dans l'historique ; une visibilité `gm` arrive `gm`.
- **De bout en bout** (V5-95) : deux bases locales dans le conteneur, la méthode d'essai de V5-72 ; un scénario avec une joueuse qui écrit à la table pendant que le MJ écrit sur la machine ; une coupure forcée après chaque pas.

## 11. Les étapes

| Ticket | Modèle | Quoi |
|---|---|---|
| V5-86 | Opus | Le noyau de comparaison, tests d'abord |
| V5-87 | Opus | La liste des tables, le registre en fichier, les comptes témoins |
| V5-88 | Opus | Emporter un monde de la table sur la machine |
| V5-89 | Sonnet | Sur la machine : le monde emporté s'ouvre, se modifie, dit ce qui attend |
| V5-90 | Opus | Le retour, pas 1 à 3 : comparer sans rien écrire |
| V5-91 | Opus | Le retour, pas 4 et 5 : écrire par les services, ne rien perdre, réaligner |
| V5-92 | Sonnet | L'écran du retour : résumé et arbitrage (esquisses d'abord) |
| V5-93 | Opus | Cartes, épingles, images et relations traversent aussi |
| V5-94 | Sonnet | Réglages du monde, modèles de fiche et stations de radio |
| V5-95 | Opus | Essai de bout en bout, coupures comprises |
| V5-96 | Sonnet | À vérifier par l'auteur, sur sa Surface |

V5-86 et V5-87 peuvent partir ensemble. V5-88 et V5-89 donnent déjà la lecture et l'écriture hors ligne ; le retour vient avec V5-90 à V5-92. Tant que V5-91 n'est pas fusionné, l'écran d'emport prévient que ce qui est écrit sur la machine ne peut pas encore remonter.

## 12. Questions pour l'auteur

Chaque question a une réponse par défaut, prise ici pour que les tickets avancent ; l'auteur corrige quand il veut.

- **Q1. Le retour part-il tout seul ?** Par défaut **non** : sur un geste, avec un résumé avant toute écriture. Il faut de toute façon un arbitrage, et une comparaison coûte de la sortie réseau (§3.5).
- **Q2. Lire hors ligne les journaux de séance, les combats et les jets ?** Par défaut **non** au premier lot (§3.3) ; le Livre de sessions et les fiches des personnages se lisent.
- **Q3. Un rangement (ordre des fiches, ordre des blocs) bougé des deux côtés** : par défaut **celui de la table gagne sans question**.
- **Q4. Un côté change le texte d'un bloc, l'autre sa visibilité** : par défaut **conflit**, par prudence (W7).
- **Q5. Plusieurs mondes emportés à la fois ?** Par défaut **oui**, un registre par monde ; un retour à la fois.
