# Backlog V4 — L'app sur le poste

**Version :** 1.9 — 20 décembre 2026 (les flux et les ombres : trafic des routes, bandes, drogues, servitude, retour du jeu dans la simulation, tamis du présent, banc de cohérence, état des lieux `docs/audit/2026-12-20-simulation-profonde.md`, tickets V4-213 à V4-223 ; avant : 1.8 — 9 décembre 2026, faune, flore et économie des denrées : `specs/faune-et-flore.md`, `specs/economie-des-denrees.md`, ADR 0149 et 0150, tickets V4-71 à V4-88 et V4-98 à V4-103, listes à relire `docs/nature/flore.md`, `docs/nature/faune.md`, `docs/economie/denrees.md` ; avant : inventaire V4-30 : `docs/audit/2026-12-09-inventaire-regles-jouables.md`, tickets V4-64 à V4-70 ; avant : relecture de V4-53 à V4-60 par Fable : `docs/audit/2026-12-09-relecture-regles-jouables.md`, lignes directrices `specs/editeur-de-fiche.md`, tickets V4-61 à V4-63, décisions de l'auteur du même jour)
**Ouvert à la demande de l'auteur** (fil « Préparer la sauvegarde de partie solo ») : transformer l'app en un programme installé sur l'ordinateur du MJ est « une version à part entière ». Ce backlog réunit donc tous les tickets de ce changement, sortis du backlog V3.2 où ils étaient nés le même jour.

**Le nom.** « V4 » désigne ici **l'app sur le poste**. Deux documents plus anciens emploient le même mot pour autre chose, et gardent leur sens propre : `docs/PDD.md` (« V4, Collaboration et immersion ») et `specs/generation-du-monde.md` (« V4 Simulation », dont les tickets vivent dans le backlog V3.2). Quand on dit « un ticket V4 », c'est un ticket de ce fichier.

**Avant tout ticket V4, lis `specs/app-sur-le-poste.md`** : les sections 2, 3 et 9, puis la consigne de ton ticket en section 8. Fable coordonne la V4 (ordre, lignes directrices, relecture des PR contre la grille de la section 9).

## La cible

Un exécutable installe l'app sur l'ordinateur du MJ, l'ouvre dans sa propre fenêtre et vérifie les mises à jour. En ligne ne restent que la base de données et le portail des joueurs, avec le wiki ; les joueurs restent dans leur navigateur. L'app se télécharge depuis le portail. À terme (backlog V5), le solo et la préparation marchent hors ligne, avec une base sur le poste.

Décisions : ADR 0140 (la sauvegarde de partie en un fichier, la plus récente gagne), ADR 0141 (le wiki de la table hors ligne, comparaison bloc par bloc et arbitrage), ADR 0142 (l'app s'installe sur le poste ; Electron), ADR 0148 (le moteur prépare, l'IA raconte, à trois crans selon la machine). Le cap : `docs/CAP.md`. Étude : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

Ce qui reste dans la V3.2 : la sauvegarde de partie en un fichier (V3.2-236 à 240), déjà en grande partie codée, dont la V4 se sert.

## Ordre recommandé

**Cap validé par l'auteur le 8 décembre 2026** (`docs/CAP.md`). La V4 fait l'étape B : l'installateur complet, relié à la base en ligne. Le hors ligne (étape C : la base embarquée dans l'app, sans Docker, puis le wiki de la table hors ligne) passe au **backlog V5** (`docs/BACKLOG_V5.md`).

0. **Les règles du Manuel à la table** (V4-53, puis V4-62 pour le reste du Manuel), demande urgente de l'auteur du 9 décembre pour jouer avec ses joueuses. V4-53 ne dépend de rien et peut partir tout de suite, en même temps que l'installateur.
1. **L'installateur relié à la base en ligne** : V4-3, V4-4, V4-5, puis V4-6 et V4-7. Il part maintenant. Il retire Vercel du jeu de l'auteur ; la base en ligne reste consommée jusqu'à la V5.
2. **En même temps, l'inventaire des règles jouables** (V4-30) : il ne consomme presque rien, les règles vivent dans le noyau.
3. **Mesurer un tour sur la Surface** (V4-16), dès que V4-3 est fait.
4. **Le récit pour un petit modèle** : V4-20, puis V4-17, 18, 19.
5. **La liberté** : V4-29, puis V4-25.
6. **Le moteur donne à raconter** : V4-21 à 24, V4-26. Les essais V4-27 et V4-28 quand leurs dépendances sont là. **Jouer sans IA** (demande du 21 décembre) : V4-225 peut partir tout de suite ; V4-226 après V4-21 ; la conversation par sujets, V4-227 (conception), puis V4-228 à 230 après V4-22.
7. **Les règles jouables** : V4-54 (le catalogue de briques, sur un échantillon de chaque famille), V4-61 (un seul vocabulaire d'effets dans le noyau), puis une famille de fiches à la fois : V4-55 (sorts), V4-56 (dons, aptitudes, états), puis V4-57, V4-58, V4-59 et V4-60 ; ensuite V4-63 (l'éditeur de fiche unique), et les tickets écrits par V4-54. Les tickets écrits par V4-30 (V4-64 à V4-68 : le tour solo en plusieurs gestes, les réactions, les actions communes) passent avant toute classe complète ; V4-69 trie les fiches 2014 restées dans le ruleset. Lignes directrices : `specs/editeur-de-fiche.md`. **Choix de l'auteur du 9 décembre : ce chantier avance en parallèle des étapes 3 à 6**, dans un fil à part, une famille à la fois.

V4-2 est fait ; l'essai V4-8 est conclu (Docker marche, mais sur 16 Go il ne laisse pas assez de mémoire à l'IA locale).

## Où trouver un ticket

| Dossier | Contenu |
|---|---|
| [`01-le-poste-et-l-installateur/`](backlog-v4/01-le-poste-et-l-installateur/00-contexte.md) | L'app installée : sans secret du serveur, l'installateur, les mises à jour, le téléchargement, Vercel sans aperçus (V4-1 à 7) |
| [`02-la-base-sur-le-poste/`](backlog-v4/02-la-base-sur-le-poste/00-contexte.md) | L'essai de la base locale avec l'IA locale (V4-8, conclu). La suite est au backlog V5 |
| [`04-le-moteur-prepare-l-ia-raconte/`](backlog-v4/04-le-moteur-prepare-l-ia-raconte/00-contexte.md) | Le solo jouable avec un petit modèle local : le moteur décide avant, l'IA raconte en texte simple (V4-15 à 29, V4-31) |
| [`05-toutes-les-regles-jouables/`](backlog-v4/05-toutes-les-regles-jouables/00-contexte.md) | Tenir la durée : toutes les règles de D&D 2024 jouables par le moteur, classe par classe (V4-30, V4-53 à V4-70 et suivants) |
| [`06-l-heredite-des-traits/`](backlog-v4/06-l-heredite-des-traits/00-contexte.md) | Des traits physiques qui suivent les peuples et les familles (V4-32 à 34), hors du chemin critique |
| [`07-un-monde-neuf-a-chaque-partie/`](backlog-v4/07-un-monde-neuf-a-chaque-partie/00-contexte.md) | Le but à long terme : mœurs, réponses variées aux crises, langues de nommage, carte générée, société, intime et violence (V4-35 à 52), hors du chemin critique |
| [`08-la-faune-et-la-flore/`](backlog-v4/08-la-faune-et-la-flore/00-contexte.md) | Des plantes et des bêtes pour les treize biomes, des réserves qui suivent la saison et s'épuisent, l'espèce qui naît à la découverte, des variantes altérées par la magie (V4-71 à 81, V4-98 à 92), hors du chemin critique sauf les listes |
| [`09-l-economie-des-denrees/`](backlog-v4/09-l-economie-des-denrees/00-contexte.md) | Une denrée rare ici et commune là, des prix qui suivent, des États qui les règlent, un marché de connaisseurs pour les objets magiques (V4-82 à 88, V4-102 et 94), hors du chemin critique sauf la liste |
| [`10-une-grammaire-pour-les-mecaniques/`](backlog-v4/10-une-grammaire-pour-les-mecaniques/00-contexte.md) | Les mêmes boutons aux mêmes endroits : sept formes d'interface pour toutes les mécaniques, et la convergence de l'existant (V4-200 à V4-211), après les règles jouables |
| [`11-les-flux-et-les-ombres/`](backlog-v4/11-les-flux-et-les-ombres/00-contexte.md) | Des routes plus fréquentées que d'autres, des bandes qui durent, les drogues et la dépendance, la servitude et la traite, ce que fait le personnage qui revient dans le monde, les histoires qui viennent au-devant de lui (V4-213 à V4-223), hors du chemin critique |
| [`12-les-intrigues-qui-s-enchainent/`](backlog-v4/12-les-intrigues-qui-s-enchainent/00-contexte.md) | Des intrigues qui en font naître d'autres : la mémoire des torts, le personnage à l'origine d'une histoire malgré lui, les familles au présent et les querelles de maisons, les menaces nées de l'histoire, un catalogue de gabarits doublé (V4-234 à V4-241), hors du chemin critique |

Même format que la V3.2 : ce fichier est l'index, chaque ticket a son fichier (gabarit `docs/backlog-v3.2/00-gabarit-ticket.md`). Pour lire un ticket : `npm run ticket -- V4-5`. **État** : ☑ terminé, ☐ il reste du travail. **Claude** : le modèle conseillé (Fable ne rédige que la documentation). **IA du jeu** : s'il faut un modèle d'IA joignable pour vérifier.

## Tickets

| Ticket | État | Claude | IA du jeu | Titre | Ancien numéro |
|---|---|---|---|---|---|
| [V4-1](backlog-v4/01-le-poste-et-l-installateur/01-concevoir-l-installateur.md) | ☑ | Fable | sans | Concevoir l'app installée sur le poste du MJ : ADR et tickets | V3.2-253 |
| [V4-2](backlog-v4/01-le-poste-et-l-installateur/02-vercel-ne-deploie-que-la-version-publiee.md) | ☑ | Sonnet | sans | Vercel ne déploie plus que la version publiée | V3.2-257 |
| [V4-3](backlog-v4/01-le-poste-et-l-installateur/03-l-ia-locale-en-mode-production-local.md) | ☑ | Opus | **avec** | L'IA locale acceptée quand l'app tourne en production sur la machine | V3.2-249 |
| [V4-4](backlog-v4/01-le-poste-et-l-installateur/04-le-poste-tourne-sans-secret-du-serveur.md) | ☑ | Opus | **avec** | L'app tourne sur un poste sans aucun secret du serveur | V3.2-254 |
| [V4-5](backlog-v4/01-le-poste-et-l-installateur/05-un-executable-de-lancement.md) | ☐ | Opus | sans | Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre | V3.2-251 |
| [V4-6](backlog-v4/01-le-poste-et-l-installateur/06-le-lanceur-se-met-a-jour.md) | ☐ | Opus | sans | L'app installée vérifie les mises à jour et les installe | V3.2-255 |
| [V4-7](backlog-v4/01-le-poste-et-l-installateur/07-telecharger-l-app-depuis-le-portail.md) | ☐ | Sonnet | sans | Télécharger l'app depuis le portail | V3.2-256 |
| [V4-8](backlog-v4/02-la-base-sur-le-poste/08-essayer-la-base-locale-avec-l-ia-locale.md) | ☑ | Sonnet | **avec** | Essayer la base locale avec l'IA locale allumée | V3.2-241 |
| [V4-15](backlog-v4/04-le-moteur-prepare-l-ia-raconte/15-relire-le-projet-pour-un-petit-modele.md) | ☑ | Fable | sans | Relire le projet pour un petit modèle local : note, ADR et tickets | — |
| [V4-16](backlog-v4/04-le-moteur-prepare-l-ia-raconte/16-mesurer-le-tour-avec-un-petit-modele.md) | ☐ | Sonnet | **avec** | Mesurer ce que pèse un tour pour un petit modèle, sur la Surface | — |
| [V4-17](backlog-v4/04-le-moteur-prepare-l-ia-raconte/17-le-recit-se-regle-par-cran.md) | ☑ | Opus | **avec** | Le récit en texte simple, réglé par un cran selon la machine | — |
| [V4-18](backlog-v4/04-le-moteur-prepare-l-ia-raconte/18-le-recit-s-ecrit-sous-les-yeux.md) | ☑ | Opus | **avec** | Le récit en texte simple s'écrit sous les yeux | — |
| [V4-19](backlog-v4/04-le-moteur-prepare-l-ia-raconte/19-un-contexte-de-tour-court.md) | ☑ | Opus | **avec** | Un contexte de tour court, sous budget (lignes directrices : Fable) | — |
| [V4-20](backlog-v4/04-le-moteur-prepare-l-ia-raconte/20-le-moteur-lit-les-deplacements-et-la-duree.md) | ☑ | Opus | sans | Le moteur lit seul les déplacements et fixe la durée | — |
| [V4-21](backlog-v4/04-le-moteur-prepare-l-ia-raconte/21-ce-que-les-presents-font-et-montrent.md) | ☐ | Opus | sans | Le moteur décide ce que les présents font et montrent | — |
| [V4-22](backlog-v4/04-le-moteur-prepare-l-ia-raconte/22-ce-que-les-presents-savent-et-disent.md) | ☐ | Opus | sans | Le moteur décide ce que les présents savent et disent | — |
| [V4-23](backlog-v4/04-le-moteur-prepare-l-ia-raconte/23-le-moteur-reconnait-les-gestes-du-personnage.md) | ☐ | Opus | sans | Le moteur reconnaît les gestes du personnage | — |
| [V4-24](backlog-v4/04-le-moteur-prepare-l-ia-raconte/24-les-quetes-sans-l-ia.md) | ☐ | Opus | sans | Les quêtes s'offrent et avancent sans l'IA | — |
| [V4-25](backlog-v4/04-le-moteur-prepare-l-ia-raconte/25-une-phrase-que-le-lexique-ne-lit-pas.md) | ☐ | Opus | sans | Une phrase que le lexique ne lit pas : le moteur demande | — |
| [V4-26](backlog-v4/04-le-moteur-prepare-l-ia-raconte/26-une-seule-demande-a-la-fois.md) | ☐ | Opus | **avec** | Une seule demande à la fois vers le modèle local, le récit d'abord | — |
| [V4-27](backlog-v4/04-le-moteur-prepare-l-ia-raconte/27-le-rappel-du-wiki-sans-second-modele.md) | ☐ | Opus | **avec** | Le rappel du wiki tient-il à côté du modèle de récit ? Essai, puis décision | — |
| [V4-28](backlog-v4/04-le-moteur-prepare-l-ia-raconte/28-essayer-un-moteur-d-ia-lance-par-le-poste.md) | ☐ | Opus | **avec** | Essayer un moteur d'IA lancé par le poste, à la place de LM Studio | — |
| [V4-29](backlog-v4/04-le-moteur-prepare-l-ia-raconte/29-comprendre-une-intention-originale.md) | ☐ | Opus | **avec** | Comprendre une intention originale avec un petit modèle : essai, puis ADR | — |
| [V4-31](backlog-v4/04-le-moteur-prepare-l-ia-raconte/31-le-moteur-tire-les-traits-l-ia-ecrit-le-portrait.md) | ☐ | Opus | **avec** | Le moteur tire les traits physiques, l'IA écrit le portrait | — |
| [V4-225](backlog-v4/04-le-moteur-prepare-l-ia-raconte/225-jouer-sans-recit.md) | ☑ | Sonnet | sans | Jouer sans récit : un quatrième cran, les faits du moteur seuls | — |
| [V4-226](backlog-v4/04-le-moteur-prepare-l-ia-raconte/226-le-moteur-dit-la-scene.md) | ☐ | Opus | sans | Le moteur dit la scène : des gabarits variés à la place du journal brut (lignes directrices : Fable) | — |
| [V4-227](backlog-v4/04-le-moteur-prepare-l-ia-raconte/227-concevoir-la-conversation-par-sujets.md) | ☑ | Fable | sans | Concevoir la conversation par sujets : ADR et spécification | — |
| [V4-228](backlog-v4/04-le-moteur-prepare-l-ia-raconte/228-le-moteur-dresse-les-sujets-et-decide.md) | ☐ | Opus | sans | Parler à un présent : le moteur dresse les sujets et décide de la réponse (lignes directrices : Fable) | — |
| [V4-229](backlog-v4/04-le-moteur-prepare-l-ia-raconte/229-les-repliques-des-presents.md) | ☐ | Opus | sans | Les répliques des présents : des gabarits qui parlent comme la personne (lignes directrices : Fable) | — |
| [V4-230](backlog-v4/04-le-moteur-prepare-l-ia-raconte/230-l-ecran-de-conversation.md) | ☐ | Sonnet | sans | L'écran de conversation : choisir un sujet, lire la réponse | — |
| [V4-30](backlog-v4/05-toutes-les-regles-jouables/30-inventorier-les-regles-jouables.md) | ☑ | Opus | sans | Inventorier les règles jouables et planifier le chantier, classe par classe | — |
| [V4-53](backlog-v4/05-toutes-les-regles-jouables/53-les-regles-du-manuel-a-la-table.md) | ☑ | Opus | sans | Les règles du Manuel 2024 dans la variante de la table : fiches du wiki et création de personnage | — |
| [V4-54](backlog-v4/05-toutes-les-regles-jouables/54-des-briques-communes-pour-toutes-les-mecaniques.md) | ☑ | Opus | sans | Relire toutes les mécaniques et les ramener à des briques communes | — |
| [V4-55](backlog-v4/05-toutes-les-regles-jouables/55-une-fiche-de-sort-standard-et-son-outil.md) | ☑ | Opus | sans | Une fiche de sort standard, en peu de blocs | — |
| [V4-56](backlog-v4/05-toutes-les-regles-jouables/56-des-fiches-de-dons-et-d-aptitudes-standard.md) | ☑ | Opus | sans | Des fiches de dons, d'aptitudes et d'états standard | — |
| [V4-57](backlog-v4/05-toutes-les-regles-jouables/57-des-fiches-de-classes-et-sous-classes-standard.md) | ☑ | Opus | sans | Des fiches de classes et de sous-classes standard | — |
| [V4-58](backlog-v4/05-toutes-les-regles-jouables/58-des-fiches-d-especes-et-d-historiques-standard.md) | ☑ | Opus | sans | Des fiches d'espèces et d'historiques standard | — |
| [V4-59](backlog-v4/05-toutes-les-regles-jouables/59-des-fiches-d-objets-standard.md) | ☑ | Opus | sans | Des fiches d'objets magiques et d'équipement standard (dont le parchemin de sort) | — |
| [V4-60](backlog-v4/05-toutes-les-regles-jouables/60-des-fiches-de-creatures-standard.md) | ☑ | Opus | sans | Des fiches de créatures standard | — |
| [V4-61](backlog-v4/05-toutes-les-regles-jouables/61-un-seul-vocabulaire-d-effets.md) | ☑ | Opus | sans | Un seul vocabulaire d'effets dans le noyau : l'ADR, les schémas, la lecture des anciennes fiches (lignes directrices : Fable) | — |
| [V4-62](backlog-v4/05-toutes-les-regles-jouables/62-le-reste-du-manuel.md) | ☑ | Opus | sans | Le reste du Manuel 2024 dans la variante de la table : 22 sous-classes, 12 historiques, l'aasimar | — |
| [V4-63](backlog-v4/05-toutes-les-regles-jouables/63-l-editeur-de-fiche-unique.md) | ☑ | Opus | sans | L'éditeur de fiche unique : créer et modifier ses règles, toutes familles (lignes directrices : Fable) | — |
| [V4-64](backlog-v4/05-toutes-les-regles-jouables/64-le-tour-solo-en-plusieurs-gestes.md) | ☑ | Opus | sans | Le tour du personnage en solo, en plusieurs gestes : action, action bonus, déplacement, Attaque supplémentaire | — |
| [V4-65](backlog-v4/05-toutes-les-regles-jouables/65-attaques-d-opportunite-et-reactions-des-pnj.md) | ☑ | Opus | sans | Les attaques d'opportunité et les réactions des PNJ et des monstres | — |
| [V4-66](backlog-v4/05-toutes-les-regles-jouables/66-esquiver-se-desengager-foncer-aider.md) | ☑ | Opus | sans | Esquiver, Se désengager, Foncer et Aider, jouées par le moteur | — |
| [V4-67](backlog-v4/05-toutes-les-regles-jouables/67-se-tenir-pret.md) | ☑ | Opus | sans | Se tenir prêt | — |
| [V4-68](backlog-v4/05-toutes-les-regles-jouables/68-la-lutte-et-la-bousculade.md) | ☑ | Opus | sans | La lutte et la bousculade, et l'état Empoigné | — |
| [V4-69](backlog-v4/05-toutes-les-regles-jouables/69-trier-les-aptitudes-venues-de-2014.md) | ☑ | Opus | sans | Trier les fiches d'aptitude venues de la base 2014 | — |
| [V4-70](backlog-v4/05-toutes-les-regles-jouables/70-le-guerrier-complet.md) | ☑ | Opus | sans | Le guerrier complet, niveaux 1 à 20, Champion compris | — |
| [V4-89](backlog-v4/05-toutes-les-regles-jouables/89-fabriquer-des-objets.md) | ☑ | Opus | sans | Fabriquer des objets : objets ordinaires, potions de guérison, parchemins de sort, objets magiques (lignes directrices : Fable) | — |
| [V4-90](backlog-v4/05-toutes-les-regles-jouables/90-les-actions-qui-restent.md) | ☑ | Opus | sans | Les actions qui restent : se cacher en combat, influencer, étudier, utiliser un objet ou un outil | — |
| [V4-91](backlog-v4/05-toutes-les-regles-jouables/91-se-deplacer-autrement.md) | ☑ | Opus | sans | Se déplacer autrement : sauter, grimper, nager, ramper, voler, le terrain difficile | — |
| [V4-92](backlog-v4/05-toutes-les-regles-jouables/92-les-dangers-du-milieu.md) | ☑ | Opus | sans | Les dangers du milieu : chute, feu, suffocation, froid, chaleur, eau, altitude, glace, vent | — |
| [V4-93](backlog-v4/05-toutes-les-regles-jouables/93-l-emploi-des-armes-et-des-armures.md) | ☑ | Opus | sans | L'emploi des armes et des armures, et les combats particuliers | — |
| [V4-94](backlog-v4/05-toutes-les-regles-jouables/94-poisons-contagions-peur.md) | ☑ | Opus | sans | Poisons, contagions magiques, peur et tension mentale | — |
| [V4-95](backlog-v4/05-toutes-les-regles-jouables/95-maledictions-et-identifier-un-objet.md) | ☑ | Opus | sans | Malédictions, objets maudits, et identifier un objet magique | — |
| [V4-96](backlog-v4/05-toutes-les-regles-jouables/96-les-pieges.md) | ☑ | Opus | sans | Les pièges : les remarquer, les désamorcer, les subir | — |
| [V4-97](backlog-v4/05-toutes-les-regles-jouables/97-train-de-vie-gages-et-sorts-payants.md) | ☑ | Opus | sans | Train de vie, personnes à gages et sorts payants | — |
| [V4-104](backlog-v4/05-toutes-les-regles-jouables/104-l-attaque-comme-effet-et-la-multiattaque.md) | ☑ | Opus | sans | L'attaque comme effet, la multiattaque et les usages des créatures | — |
| [V4-105](backlog-v4/05-toutes-les-regles-jouables/105-les-etats-en-briques.md) | ☑ | Opus | sans | Les états en briques : restrictions d'actions, jets subis, lien à la source | — |
| [V4-106](backlog-v4/05-toutes-les-regles-jouables/106-l-avantage-selon-la-situation.md) | ☑ | Opus | sans | L'avantage selon la situation, la sauvegarde contre une source | — |
| [V4-107](backlog-v4/05-toutes-les-regles-jouables/107-filtrer-marquer-frapper-de-nouveau.md) | ☑ | Opus | sans | Filtrer les cibles, marquer une cible, frapper de nouveau | — |
| [V4-108](backlog-v4/05-toutes-les-regles-jouables/108-les-zones-qui-durent.md) | ☑ | Opus | sans | Les zones qui durent et les effets de chaque tour | — |
| [V4-109](backlog-v4/05-toutes-les-regles-jouables/109-reagir-a-un-evenement.md) | ☑ | Opus | sans | Réagir à un événement, tomber à 0 PV, recharger à l'Initiative | — |
| [V4-110](backlog-v4/05-toutes-les-regles-jouables/110-les-capacites-de-monde.md) | ☑ | Opus | sans | Les capacités de monde | — |
| [V4-111](backlog-v4/05-toutes-les-regles-jouables/111-les-charges-d-objet.md) | ☑ | Opus | sans | Les charges d'objet | — |
| [V4-112](backlog-v4/05-toutes-les-regles-jouables/112-reveler-relever-dissiper.md) | ☑ | Opus | sans | Révéler, relever un mort, dissiper | — |
| [V4-113](backlog-v4/05-toutes-les-regles-jouables/113-pousser-attirer-teleporter.md) | ☑ | Opus | sans | Pousser, attirer, téléporter | — |
| [V4-114](backlog-v4/05-toutes-les-regles-jouables/114-imposer-une-conduite.md) | ☑ | Opus | sans | Imposer une conduite, tirer sur une table | — |
| [V4-115](backlog-v4/05-toutes-les-regles-jouables/115-legendaires-et-regeneration.md) | ☑ | Opus | sans | Créatures légendaires et régénération | — |
| [V4-116](backlog-v4/05-toutes-les-regles-jouables/116-le-monde-repond-aux-sorts.md) | ☑ | Opus | sans | Le monde répond aux sorts : objets, illusions, voyage lointain | — |
| [V4-117](backlog-v4/05-toutes-les-regles-jouables/117-les-convocations-en-formules.md) | ☑ | Opus | sans | Les créatures convoquées dont le profil suit le niveau | — |
| [V4-118](backlog-v4/05-toutes-les-regles-jouables/118-les-cas-uniques-en-briques.md) | ☑ | Opus | sans | Les cas uniques en briques étroites | — |
| [V4-119](backlog-v4/05-toutes-les-regles-jouables/119-repousser-ralentir-et-inspiration-en-solo.md) | ☑ | Opus | sans | Les bottes Poussée et Ralentissement jouées, l'Inspiration héroïque dépensée en solo | — |
| [V4-120](backlog-v4/05-toutes-les-regles-jouables/120-le-sort-joue-par-l-executeur-unique.md) | ☑ | Opus | sans | Le sort joué par l'exécuteur d'effets unique | — |
| [V4-121](backlog-v4/05-toutes-les-regles-jouables/121-les-convocations-du-manuel-jouables.md) | ☑ | Opus | sans | Les convocations du Manuel jouables : huit sorts, huit esprits, leurs variantes | — |
| [V4-122](backlog-v4/05-toutes-les-regles-jouables/122-appel-de-familier-une-forme-du-wiki.md) | ☑ | Opus | sans | Appel de familier : une forme choisie parmi les bêtes du wiki | — |
| [V4-123](backlog-v4/05-toutes-les-regles-jouables/123-les-convocations-en-solo.md) | ☑ | Opus | sans | Les convocations en solo : une créature alliée que le moteur fait jouer | — |
| [V4-124](backlog-v4/05-toutes-les-regles-jouables/124-le-moteur-lit-les-etats-sur-leur-fiche.md) | ☑ | Opus | sans | Le moteur lit les états sur leur fiche | — |
| [V4-125](backlog-v4/05-toutes-les-regles-jouables/125-le-roublard-complet.md) | ☑ | Opus | sans | Le roublard complet, niveaux 1 à 20, Voleur compris | — |
| [V4-126](backlog-v4/05-toutes-les-regles-jouables/126-reflexes-de-voleur.md) | ☑ | Opus | sans | Réflexes de voleur : deux tours au premier round | V4-125 |
| [V4-127](backlog-v4/05-toutes-les-regles-jouables/127-les-monstres-lancent-sorts-et-actions-a-la-table.md) | ☑ | Opus | sans | Les monstres lancent leurs sorts et leurs actions à sauvegarde par le moteur, à la table | — |
| [V4-128](backlog-v4/05-toutes-les-regles-jouables/128-le-moteur-lit-les-fiches-cachees-des-pnj.md) | ☑ | Opus | sans | Le moteur lit les fiches cachées des PNJ quand une joueuse agit | — |
| [V4-129](backlog-v4/05-toutes-les-regles-jouables/129-le-magicien-complet.md) | ☑ | Opus | sans | Le magicien complet, niveaux 1 à 20, Évocateur compris | — |
| [V4-130](backlog-v4/05-toutes-les-regles-jouables/130-le-barbare-complet.md) | ☑ | Opus | sans | Le barbare complet, niveaux 1 à 20, Voie du Berserker comprise | — |
| [V4-131](backlog-v4/05-toutes-les-regles-jouables/131-l-immunite-a-un-etat-et-le-plein-soleil-a-la-table.md) | ☑ | Opus | sans | L'immunité à un état donnée par une règle, le plein soleil à la table | V4-106 |
| [V4-132](backlog-v4/05-toutes-les-regles-jouables/132-lancer-ou-poser-un-objet.md) | ☑ | Opus | sans | Lancer ou poser un objet d'équipement : flasque d'acide, feu grégeois, eau bénite, chausse-trappes | V4-59 |
| [V4-133](backlog-v4/05-toutes-les-regles-jouables/133-la-faveur-epique-au-releve.md) | ☑ | Opus | sans | La Faveur épique jouée et comptée au relevé, pour toutes les classes | V4-130 |
| [V4-134](backlog-v4/05-toutes-les-regles-jouables/134-l-ensorceleur-complet.md) | ☑ | Opus | sans | L'ensorceleur complet, niveaux 1 à 20, Sorcellerie draconique comprise | — |
| [V4-135](backlog-v4/05-toutes-les-regles-jouables/135-les-actions-manquantes-des-monstres-srd.md) | ☑ | Opus | sans | Les actions bonus, réactions et actions légendaires manquantes des monstres du SRD 2024 | V4-60 |
| [V4-136](backlog-v4/05-toutes-les-regles-jouables/136-l-occultiste-complet.md) | ☑ | Opus | sans | L'occultiste complet, niveaux 1 à 20, Protecteur Fiélon compris | V4-129, V4-133 |
| [V4-137](backlog-v4/05-toutes-les-regles-jouables/137-le-pacte-de-la-lame.md) | ☑ | Opus | sans | Le Pacte de la lame et ses manifestations : arme de pacte, Lame assoiffée, Frappe occulte, Buveuse de vie | V4-136 |
| [V4-138](backlog-v4/05-toutes-les-regles-jouables/138-le-familier-qui-attaque-et-la-page-des-noms.md) | ☑ | Opus | sans | Le Pacte de la chaîne et du grimoire au combat : le familier qui attaque, Présent des sauveurs, Perception transférée | V4-136, V4-122 |
| [V4-139](backlog-v4/05-toutes-les-regles-jouables/139-les-actions-bonus-et-reactions-des-monstres.md) | ☑ | Opus | sans | Les actions bonus et réactions des monstres jouées par le moteur | V4-135 |
| [V4-140](backlog-v4/05-toutes-les-regles-jouables/140-les-autres-actions-de-monstres.md) | ☑ | Opus | sans | Les autres actions de monstres : se cacher, changer de forme, avaler, réagir | V4-139 |
| [V4-141](backlog-v4/05-toutes-les-regles-jouables/141-le-test-actif-qui-vise-une-creature.md) | ☑ | Opus | sans | Le test actif qui vise une créature : chercher, pister (l'Avantage de la Marque du chasseur) — absorbé par V4-173 | V4-107 |
| [V4-142](backlog-v4/05-toutes-les-regles-jouables/142-les-actions-de-monstres-a-declencheur.md) | ☑ | Opus | sans | Les actions de monstres à déclencheur : avaler, se fractionner, regards, renforts | V4-140 |
| [V4-146](backlog-v4/05-toutes-les-regles-jouables/146-le-paladin-complet.md) | ☑ | Opus | sans | Le paladin complet, niveaux 1 à 20, Serment de dévotion compris | V4-131, V4-133 |
| [V4-149](backlog-v4/05-toutes-les-regles-jouables/149-le-nimbe-sacre.md) | ☑ | Opus | sans | Le Nimbe sacré en entier : les dégâts radiants de l'aura, son soleil, le Périmètre sacré | V4-146, V4-108 |
| [V4-152](backlog-v4/05-toutes-les-regles-jouables/152-l-abri.md) | ☑ | Opus | sans | L'abri : Abri partiel et Abri important lus à l'attaque et aux sauvegardes de Dextérité | V4-146 |
| [V4-143](backlog-v4/05-toutes-les-regles-jouables/143-les-murs-et-le-silence.md) | ☑ | Opus | sans | Les murs, les zones en ligne et le silence (Mur de feu, Silence) | V4-108 |
| [V4-144](backlog-v4/05-toutes-les-regles-jouables/144-le-sort-de-zone-d-un-pj-a-la-table.md) | ☑ | Opus | sans | Le sort de zone d'un PJ à la table : plusieurs cibles, un jet de dégâts | V4-120 |
| [V4-145](backlog-v4/05-toutes-les-regles-jouables/145-le-barde-complet.md) | ☑ | Opus | sans | Le barde complet, niveaux 1 à 20, Collège du Savoir compris | V4-109, V4-133 |
| [V4-147](backlog-v4/05-toutes-les-regles-jouables/147-dire-qu-une-cible-bouge-a-la-table.md) | ☑ | Opus | sans | Dire qu'une cible bouge à la table, et la Vague tonnante des PNJ | V4-113 |
| [V4-150](backlog-v4/05-toutes-les-regles-jouables/150-reagir-aux-jets-des-autres.md) | ☑ | Opus | sans | Réagir aux jets des autres : Mots cinglants sur les dégâts et les tests des PNJ | V4-145 |
| [V4-151](backlog-v4/05-toutes-les-regles-jouables/151-les-mots-de-pouvoir.md) | ☑ | Opus | sans | Les mots de pouvoir jouables et la seconde cible du Verbe de la création | V4-145, V4-120, V4-144 |
| [V4-153](backlog-v4/05-toutes-les-regles-jouables/153-les-reactions-sur-les-jets-d-un-autre.md) | ☑ | Opus | sans | Réagir aux sauvegardes imposées par un PNJ et aux jets d'un allié à la table | V4-150, V4-120 |
| [V4-154](backlog-v4/05-toutes-les-regles-jouables/154-les-reactions-sur-les-autres-jets-de-pnj.md) | ☑ | Opus | sans | Réagir aux sauvegardes des coups et sorts de PNJ en solo, et aux jets de monstres à la table | V4-153, V4-120 |
| [V4-155](backlog-v4/05-toutes-les-regles-jouables/155-poser-vite-les-jetons-a-la-table.md) | ☑ | Sonnet | sans | Poser vite les jetons du combat à la table, sur une grille de 1,50 m | V3 |
| [V4-156](backlog-v4/05-toutes-les-regles-jouables/156-les-tests-de-monstre-a-la-table.md) | ☑ | Opus | sans | Lancer par le moteur les tests d'un monstre à la table, et y offrir les réactions des PJ | V4-154, V4-68 |
| [V4-157](backlog-v4/05-toutes-les-regles-jouables/157-le-volet-de-combat-commun.md) | ☑ | Sonnet | sans | Le volet de combat commun : la fiche façon solo, pour le MJ et les joueuses | V4-155 |
| [V4-158](backlog-v4/05-toutes-les-regles-jouables/158-l-ecran-de-bataille-du-mj.md) | ☑ | Sonnet | sans | L'écran de bataille du MJ : mener tout un combat depuis l'outil Initiative | V4-155, V4-157 |
| [V4-159](backlog-v4/05-toutes-les-regles-jouables/159-le-de-de-la-table.md) | ☑ | Opus | sans | Le dé de la table : saisir le dé seul, l'app applique les règles | V4-158 |
| [V4-160](backlog-v4/05-toutes-les-regles-jouables/160-corriger-a-la-main.md) | ☑ | Opus | sans | Corriger à la main en combat : PV, épuisement, inspiration, CA, tour | V4-157 |
| [V4-161](backlog-v4/05-toutes-les-regles-jouables/161-obstacles-et-abris-sur-le-plan.md) | ☑ | Opus | sans | Obstacles et abris sur le plan du combat | V4-152, V4-155 |
| [V4-162](backlog-v4/05-toutes-les-regles-jouables/162-les-fenetres-de-reaction-des-deux-cotes.md) | ☑ | Opus | sans | Réactions et sauvegardes : la même fenêtre chez la joueuse et chez le MJ | V4-158, V4-159 |
| [V4-163](backlog-v4/05-toutes-les-regles-jouables/163-l-ecran-de-combat-des-joueuses.md) | ☑ | Sonnet | sans | L'écran de combat des joueuses : téléphone, tablette, ordinateur | V4-155, V4-157, V4-162 |
| [V4-164](backlog-v4/05-toutes-les-regles-jouables/164-la-fiche-courte-d-une-regle.md) | ☑ | Sonnet | sans | La fiche courte : lire un sort ou une action avant de le jouer | V4-157 |
| [V4-165](backlog-v4/05-toutes-les-regles-jouables/165-la-vue-bataille-du-jeu-a-distance.md) | ☑ | Sonnet | sans | La vue Bataille dans le jeu à distance | V4-158, V4-163 |
| [V4-170](backlog-v4/05-toutes-les-regles-jouables/170-finir-son-tour-a-la-table.md) | ☑ | Opus | sans | Finir son tour depuis son téléphone, à la table | V4-163 |
| [V4-174](backlog-v4/05-toutes-les-regles-jouables/174-montrer-le-plan-aux-joueuses-a-distance.md) | ☑ | Sonnet | sans | Montrer le plan aux joueuses à distance : un interrupteur du MJ, repliable par chaque joueuse | V4-165 |
| [V4-175](backlog-v4/05-toutes-les-regles-jouables/175-la-mort-datee-et-les-sorts-de-fin-a-la-table.md) | ☑ | Opus | sans | La mort datée, le malus du retour, et révéler, relever, dissiper à la table | V4-112 |
| [V4-176](backlog-v4/05-toutes-les-regles-jouables/176-les-actions-de-monstres-a-declencheur-suite.md) | ☑ | Opus | sans | Les actions de monstres à déclencheur, suite : regards, réactions et actions bonus particulières, renforts | V4-142 |
| [V4-184](backlog-v4/05-toutes-les-regles-jouables/184-les-actions-de-monstres-a-declencheur-suite-2.md) | ☑ | Opus | sans | Les actions de monstres à déclencheur, suite 2 : regards, réactions et actions bonus particulières, renforts | V4-176 |
| [V4-224](backlog-v4/05-toutes-les-regles-jouables/224-les-reactions-de-pnj-entre-eux.md) | ☑ | Opus | sans | Les réactions de PNJ entre eux, et la malédiction du lycanthrope à la table | V4-184 |
| [V4-178](backlog-v4/05-toutes-les-regles-jouables/178-la-conduite-imposee-au-personnage-et-a-la-table.md) | ☑ | Opus | sans | La conduite imposée au personnage, à la table et par les PNJ lanceurs | V4-114 |
| [V4-179](backlog-v4/05-toutes-les-regles-jouables/179-les-murs-suite.md) | ☑ | Opus | sans | Les murs, suite : le mur en solo, à l'apparition, qu'on brise, et les autres murs du SRD | V4-143 |
| [V4-180](backlog-v4/05-toutes-les-regles-jouables/180-la-conduite-imposee-suite.md) | ☑ | Opus | sans | La conduite imposée, suite : le personnage dominé, l'avantage de Domination, l'errance du personnage, « Lâche » | V4-178 |
| [V4-181](backlog-v4/05-toutes-les-regles-jouables/181-les-derniers-murs.md) | ☑ | Opus | sans | Les derniers murs : Mur de vent, Mur prismatique et ce que V4-179 laisse à la main | V4-179 |
| [V4-187](backlog-v4/05-toutes-les-regles-jouables/187-la-bourrasque.md) | ☑ | Opus | sans | La Bourrasque : une ligne de vent qui part du lanceur, repousse et disperse les gaz | V4-181 |
| [V4-182](backlog-v4/05-toutes-les-regles-jouables/182-se-deplacer-autrement-suite.md) | ☑ | Opus | sans | Se déplacer autrement, suite : l'allure à la table, le pas des PNJ, le vol, la hauteur, l'eau | V4-91 |
| [V4-183](backlog-v4/05-toutes-les-regles-jouables/183-les-actions-qui-restent-suite.md) | ☑ | Opus | sans | Les actions qui restent, suite : se cacher payé sur le tour, le délai et la langue de l'Influence, l'ordre des effets choisi, l'interaction au changement d'arme | V4-90 |
| [V4-185](backlog-v4/05-toutes-les-regles-jouables/185-les-actions-qui-restent-suite-2.md) | ☑ | Sonnet | sans | Les actions qui restent, suite 2 : le délai de l'Influence à la table, l'armure revêtue en combat, l'ordre des effets d'un PNJ | V4-183 |
| [V4-186](backlog-v4/05-toutes-les-regles-jouables/186-se-deplacer-autrement-fin.md) | ☑ | Opus | sans | Se déplacer autrement, fin : le Mur d'épines et le Mur de vent (PR 379) | V4-182 |
| [V4-188](backlog-v4/05-toutes-les-regles-jouables/188-les-combats-particuliers.md) | ☑ | Opus | sans | Les combats particuliers : le combat monté, le feu sous l'eau, l'abri sans plan | V4-93 |
| [V4-189](backlog-v4/05-toutes-les-regles-jouables/189-l-emploi-des-armes-suite.md) | ☑ | Opus | sans | L'emploi des armes, suite : la table, briser un objet en jeu, l'arme improvisée et l'arme lancée, l'allonge, le mithral | V4-93 |
| [V4-190](backlog-v4/05-toutes-les-regles-jouables/190-la-sensibilite-au-soleil-sur-les-tests.md) | ☑ | Opus | sans | La Sensibilité au soleil sur tous les tests d'une créature (hors combat, table) | V4-149 |
| [V4-191](backlog-v4/05-toutes-les-regles-jouables/191-les-dernieres-aptitudes-de-classe.md) | ☑ | Opus | sans | Les dernières aptitudes de classe : Perception divine, Abjuration d'ennemis, Traversée des enfers, Vigilant, Utilisation d'objets magiques, Métamagie | V4-107, V4-111, V4-112 |
| [V4-192](backlog-v4/05-toutes-les-regles-jouables/192-les-sorts-de-classe-des-niveaux-0-a-3-qui-restent.md) | ☑ | Opus | sans | Les sorts de classe des niveaux 0 à 3 qui restent : paladin, rôdeur, puis les autres listes | V4-120 |
| [V4-193](backlog-v4/05-toutes-les-regles-jouables/193-les-restes-des-sorts-de-paladin-et-de-rodeur.md) | ☑ | Opus | sans | Les restes des sorts de paladin et de rôdeur : PNJ qui lisent leurs effets, jets subis d'une zone, se libérer d'un effet | V4-192 |
| [V4-194](backlog-v4/05-toutes-les-regles-jouables/194-les-sorts-de-classe-0-a-3-des-autres-listes.md) | ☑ | Opus | sans | Les sorts de classe des niveaux 0 à 3 des autres listes (barde, clerc, druide, ensorceleur, occultiste, magicien) et les restes partiels du paladin et du rôdeur | V4-192, V4-193 |
| [V4-195](backlog-v4/05-toutes-les-regles-jouables/195-les-briques-qui-manquent-aux-sorts-0-a-3.md) | ☐ | Opus | sans | Les briques qui manquent aux sorts de classe des niveaux 0 à 3 : sorts non écrits, bonus négatif en dé, lumière portée, restes partiels | V4-194 |
| [V4-196](backlog-v4/05-toutes-les-regles-jouables/196-le-monde-repond-aux-sorts-suite.md) | ☑ | Opus | sans | Le monde répond aux sorts, suite : la table, l'onglet Sac, les plans | — |
| [V4-197](backlog-v4/05-toutes-les-regles-jouables/197-les-sous-classes-du-manuel-jouables.md) | ☐ | Opus | sans | Les 36 sous-classes du Manuel jouables à 100 %, en solo comme à la table | — |
| [V4-247](backlog-v4/05-toutes-les-regles-jouables/247-les-sorts-du-manuel-jouables.md) | ☐ | Opus | sans | Les sorts du Manuel jouables, en solo comme à la table | V4-197 |
| [V4-198](backlog-v4/05-toutes-les-regles-jouables/198-le-monde-repond-aux-sorts-les-restes.md) | ☑ | Opus | sans | Le monde répond aux sorts, les restes : PNJ illusionnistes | V4-196 |
| [V4-166](backlog-v4/05-toutes-les-regles-jouables/166-recaser-les-gestes-de-combat-dans-l-ecran-de-bataille.md) | ☑ | Opus | sans | Recaser chaque geste de combat déjà codé dans l'écran de bataille | V4-158 |
| [V4-167](backlog-v4/05-toutes-les-regles-jouables/167-le-druide-complet.md) | ☑ | Opus | sans | Le druide complet, niveaux 1 à 20, Cercle de la Terre compris | V4-122, V4-133 |
| [V4-168](backlog-v4/05-toutes-les-regles-jouables/168-la-concentration-d-un-pj-a-la-table.md) | ☑ | Opus | sans | La concentration d'un PJ touché à la table : une sauvegarde demandée | V4-162 |
| [V4-169](backlog-v4/05-toutes-les-regles-jouables/169-combler-les-limites-des-jets-a-la-table.md) | ☑ | Opus | sans | Combler les limites laissées par les jets à la table (V4-152, V4-159, V4-160, V4-162) | V4-152, V4-162 |
| [V4-172](backlog-v4/05-toutes-les-regles-jouables/172-le-moine-complet.md) | ☑ | Opus | sans | Le moine complet, niveaux 1 à 20, Credo de la Paume compris | V4-66, V4-68, V4-109 |
| [V4-171](backlog-v4/05-toutes-les-regles-jouables/171-le-clerc-complet.md) | ☑ | Opus | sans | Le clerc complet, niveaux 1 à 20, Domaine de la Vie compris | V4-107, V4-133 |
| [V4-177](backlog-v4/05-toutes-les-regles-jouables/177-un-compagnon-a-fiche-de-personnage-joue-en-solo.md) | ☑ | Opus | sans | Un compagnon bâti comme un personnage joue son tour en solo | V4-171 |
| [V4-173](backlog-v4/05-toutes-les-regles-jouables/173-le-rodeur-complet.md) | ☑ | Opus | sans | Le rôdeur complet, niveaux 1 à 20, Chasseur compris (absorbe V4-141) | V4-107, V4-109, V4-133 |
| [V4-212](backlog-v4/05-toutes-les-regles-jouables/212-l-ecran-de-l-atelier.md) | ☑ | Sonnet | sans | L'écran de l'atelier : ce qu'on peut fabriquer, l'ouvrage en cours, les raisons d'un refus, les corrections du MJ (après esquisses) | V4-89 |
| [V4-32](backlog-v4/06-l-heredite-des-traits/32-les-traits-suivent-les-peuples.md) | ☐ | Opus | sans | Les traits physiques suivent les peuples dans l'histoire du monde | — |
| [V4-33](backlog-v4/06-l-heredite-des-traits/33-les-enfants-ressemblent-a-leurs-parents.md) | ☐ | Opus | sans | Les enfants ressemblent à leurs parents, dans les familles connues | — |
| [V4-34](backlog-v4/06-l-heredite-des-traits/34-les-enfants-de-deux-especes.md) | ☐ | Opus | sans | Les enfants de deux espèces : les règles de l'une, le physique des deux | — |
| [V4-35](backlog-v4/07-un-monde-neuf-a-chaque-partie/35-les-moeurs-des-peuples.md) | ☑ | Opus | sans | Les mœurs des peuples : tirées au hasard, elles dérivent et s'influencent | — |
| [V4-36](backlog-v4/07-un-monde-neuf-a-chaque-partie/36-plusieurs-reponses-a-une-crise.md) | ☑ | Opus | sans | Une crise a plusieurs réponses possibles, selon la société qui la traverse | — |
| [V4-37](backlog-v4/07-un-monde-neuf-a-chaque-partie/37-une-langue-de-nommage-par-peuple.md) | ☑ | Opus | sans | Une langue de nommage par peuple | — |
| [V4-38](backlog-v4/07-un-monde-neuf-a-chaque-partie/38-generer-la-carte.md) | ☑ | Opus | sans | Générer la carte du monde sans passer par un import : étude et choix | — |
| [V4-39](backlog-v4/07-un-monde-neuf-a-chaque-partie/39-classes-et-institutions.md) | ☐ | Opus | sans | La société : classes, institutions et savoirs | — |
| [V4-40](backlog-v4/07-un-monde-neuf-a-chaque-partie/40-le-milieu-de-vie-pese-sur-l-histoire.md) | ☑ | Opus | sans | Le milieu de vie pèse sur l'histoire d'un peuple | — |
| [V4-41](backlog-v4/07-un-monde-neuf-a-chaque-partie/41-les-especes-ne-vivent-pas-le-meme-temps.md) | ☑ | Opus | sans | Les espèces ne vivent pas le même temps | — |
| [V4-42](backlog-v4/07-un-monde-neuf-a-chaque-partie/42-les-monstres-et-la-magie-font-l-histoire.md) | ☐ | Opus | sans | Les monstres et la magie font aussi l'histoire | — |
| [V4-43](backlog-v4/07-un-monde-neuf-a-chaque-partie/43-les-lieux-d-aventure-naissent-de-l-histoire.md) | ☑ | Opus | sans | Les lieux d'aventure naissent de l'histoire | — |
| [V4-44](backlog-v4/07-un-monde-neuf-a-chaque-partie/44-les-regles-de-succession.md) | ☑ | Opus | sans | Les règles de succession et de famille | — |
| [V4-45](backlog-v4/07-un-monde-neuf-a-chaque-partie/45-la-memoire-et-le-mensonge.md) | ☑ | Opus | sans | La mémoire et le mensonge : chaque peuple a sa version | — |
| [V4-46](backlog-v4/07-un-monde-neuf-a-chaque-partie/46-la-vitesse-des-nouvelles.md) | ☑ | Opus | sans | Les nouvelles voyagent à la vitesse des routes | — |
| [V4-47](backlog-v4/07-un-monde-neuf-a-chaque-partie/47-la-loi-et-le-crime.md) | ☑ | Opus | sans | La loi et le crime | — |
| [V4-48](backlog-v4/07-un-monde-neuf-a-chaque-partie/48-la-monnaie-et-la-dette.md) | ☑ | Opus | sans | La monnaie et la dette | — |
| [V4-49](backlog-v4/07-un-monde-neuf-a-chaque-partie/49-l-intime-dans-les-societes.md) | ☐ | Opus | sans | L'intime dans les sociétés : couples, mariages, désirs et normes | — |
| [V4-50](backlog-v4/07-un-monde-neuf-a-chaque-partie/50-la-violence-des-societes.md) | ☑ | Opus | sans | La violence des sociétés : admise, punie ou tue | — |
| [V4-51](backlog-v4/07-un-monde-neuf-a-chaque-partie/51-les-artefacts-deviennent-des-objets-jouables.md) | ☑ | Opus | sans | Les artefacts deviennent des objets jouables, puissants ou seulement convoités | — |
| [V4-52](backlog-v4/07-un-monde-neuf-a-chaque-partie/52-les-religions-se-ramifient.md) | ☑ | Opus | sans | Les religions se ramifient en courants qui durent | — |
| [V4-243](backlog-v4/07-un-monde-neuf-a-chaque-partie/243-lire-les-cartes-d-azgaar-1-164.md) | ☑ | Opus | sans | L'import lit les cartes d'Azgaar 1.164 | — |
| [V4-244](backlog-v4/07-un-monde-neuf-a-chaque-partie/244-embarquer-le-generateur-d-azgaar.md) | ☑ | Opus | sans | Embarquer le générateur de cartes d'Azgaar, isolé dans un cadre | — |
| [V4-245](backlog-v4/07-un-monde-neuf-a-chaque-partie/245-generer-une-carte-depuis-la-nouvelle-partie.md) | ☑ | Sonnet | sans | « Générer une carte » dans l'écran de nouvelle partie | — |
| [V4-246](backlog-v4/07-un-monde-neuf-a-chaque-partie/246-regler-la-carte-a-generer.md) | ☑ | Sonnet | sans | Régler la carte à générer : taille, terres, nombre d'États | — |
| [V4-71](backlog-v4/08-la-faune-et-la-flore/71-concevoir-la-faune-et-la-flore.md) | ☑ | Fable | sans | Concevoir la simulation de la faune et de la flore : note, ADR et tickets | — |
| [V4-72](backlog-v4/08-la-faune-et-la-flore/72-la-liste-des-plantes-par-biome.md) | ☑ | Fable | sans | La liste des plantes, biome par biome, sauvages et cultivées, et les plantes magiques à choisir | — |
| [V4-73](backlog-v4/08-la-faune-et-la-flore/73-la-liste-des-animaux-par-biome.md) | ☑ | Fable | sans | La liste des animaux par biome : l'habitat des bêtes du SRD et le petit gibier | — |
| [V4-74](backlog-v4/08-la-faune-et-la-flore/74-le-catalogue-de-la-nature-en-donnees.md) | ☑ | Sonnet | sans | Le catalogue de la nature en données : schéma, fichiers, tests de couverture | — |
| [V4-75](backlog-v4/08-la-faune-et-la-flore/75-la-reserve-d-une-contree.md) | ☑ | Opus | sans | La réserve d'une contrée : un niveau par famille, qui suit la saison et s'épuise | — |
| [V4-76](backlog-v4/08-la-faune-et-la-flore/76-cueillir-chasser-pecher.md) | ☑ | Opus | sans | Cueillir, chasser et pêcher puisent dans la réserve, et ce qu'on trouve a un nom | — |
| [V4-77](backlog-v4/08-la-faune-et-la-flore/77-reconnaitre-une-plante-et-s-en-servir.md) | ☑ | Opus | sans | Reconnaître une plante et s'en servir | — |
| [V4-78](backlog-v4/08-la-faune-et-la-flore/78-les-betes-suivent-le-biome-et-la-reserve.md) | ☑ | Opus | sans | Les bêtes de la route suivent le biome et la réserve ; traquer le gros gibier | — |
| [V4-79](backlog-v4/08-la-faune-et-la-flore/79-la-nature-dans-l-histoire-du-monde.md) | ☑ | Opus | sans | La nature dans l'histoire du monde : gibier, prédateurs, hivers des loups (lignes directrices : Fable) | — |
| [V4-80](backlog-v4/08-la-faune-et-la-flore/80-les-etals-suivent-la-saison-et-le-pays.md) | ☑ | Sonnet | sans | Les étals et les menus suivent la saison et le pays | — |
| [V4-81](backlog-v4/08-la-faune-et-la-flore/81-donner-la-nature-a-raconter.md) | ☑ | Opus | **avec** | Le moteur donne la nature à raconter | — |
| [V4-82](backlog-v4/09-l-economie-des-denrees/82-concevoir-l-economie-des-denrees.md) | ☑ | Fable | sans | Concevoir l'économie des denrées : note, ADR et tickets | — |
| [V4-83](backlog-v4/09-l-economie-des-denrees/83-les-familles-de-denrees.md) | ☑ | Fable | sans | Les familles de denrées : la famille de chaque objet, la production de chaque biome | — |
| [V4-84](backlog-v4/09-l-economie-des-denrees/84-l-abondance-d-une-denree-dans-une-ville.md) | ☑ | Opus | sans | L'abondance d'une denrée dans une ville : produire, consommer, recevoir par les routes | — |
| [V4-85](backlog-v4/09-l-economie-des-denrees/85-les-prix-suivent-la-rarete.md) | ☑ | Opus | sans | Les prix suivent la rareté : le même objet ne coûte pas pareil partout | — |
| [V4-86](backlog-v4/09-l-economie-des-denrees/86-acheter-ici-vendre-la-bas.md) | ☑ | Opus | sans | Acheter ici, vendre là-bas : vivre du commerce | — |
| [V4-87](backlog-v4/09-l-economie-des-denrees/87-les-etats-reglent-les-prix.md) | ☐ | Opus | sans | Les États règlent les prix : prix fixés, monopoles, taxes, interdits (lignes directrices : Fable) | — |
| [V4-88](backlog-v4/09-l-economie-des-denrees/88-le-marche-noir.md) | ☐ | Opus | sans | Le marché noir et la contrebande | — |
| [V4-98](backlog-v4/08-la-faune-et-la-flore/98-l-empreinte-magique-d-une-contree.md) | ☑ | Opus | sans | L'empreinte magique d'une contrée (lignes directrices : Fable) | — |
| [V4-99](backlog-v4/08-la-faune-et-la-flore/99-les-plantes-alterees.md) | ☑ | Opus | sans | Les plantes altérées par la magie | — |
| [V4-100](backlog-v4/08-la-faune-et-la-flore/100-les-betes-alterees.md) | ☑ | Opus | sans | Les bêtes altérées par la magie | — |
| [V4-101](backlog-v4/08-la-faune-et-la-flore/101-les-terres-perdues-et-les-fossiles.md) | ☑ | Opus | sans | Les terres perdues et les fossiles | — |
| [V4-102](backlog-v4/09-l-economie-des-denrees/102-le-marche-des-connaisseurs.md) | ☑ | Opus | sans | Le marché des connaisseurs : objets magiques, fossiles et pièces rares | — |
| [V4-103](backlog-v4/09-l-economie-des-denrees/103-les-denrees-alterees.md) | ☑ | Opus | sans | Les denrées altérées par la magie | — |
| [V4-200](backlog-v4/10-une-grammaire-pour-les-mecaniques/200-ecrire-la-grammaire-des-mecaniques.md) | ☑ | Fable | sans | Écrire la grammaire des mécaniques : état des lieux, sept formes, ADR et tickets | — |
| [V4-201](backlog-v4/10-une-grammaire-pour-les-mecaniques/201-la-planche-mecaniques-du-catalogue.md) | ☑ | Sonnet | sans | La planche « Mécaniques » du catalogue : les sept formes côte à côte | — |
| [V4-202](backlog-v4/10-une-grammaire-pour-les-mecaniques/202-la-demande-une-carte-commune.md) | ☑ | Opus | sans | La demande : une seule carte pour toute question posée par le jeu | — |
| [V4-203](backlog-v4/10-une-grammaire-pour-les-mecaniques/203-les-demandes-de-la-table-sur-la-carte-commune.md) | ☑ | Sonnet | sans | À la table, toutes les demandes passent par la carte commune | — |
| [V4-204](backlog-v4/10-une-grammaire-pour-les-mecaniques/204-les-demandes-du-solo-sur-la-carte-commune.md) | ☐ | Sonnet | sans | En solo, toutes les demandes passent par la carte commune du fil | — |
| [V4-205](backlog-v4/10-une-grammaire-pour-les-mecaniques/205-la-rangee-d-action-commune.md) | ☑ | Sonnet | sans | La rangée d'action : un seul composant, les rangées des monstres d'abord | — |
| [V4-206](backlog-v4/10-une-grammaire-pour-les-mecaniques/206-les-autres-rangees-sur-le-composant-commun.md) | ☐ | Sonnet | sans | Les autres rangées passent sur le composant commun | — |
| [V4-207](backlog-v4/10-une-grammaire-pour-les-mecaniques/207-la-capsule-du-tour-commune.md) | ☑ | Sonnet | sans | La capsule du tour : la même à la table et en solo | — |
| [V4-208](backlog-v4/10-une-grammaire-pour-les-mecaniques/208-le-plan-decoupe-en-calques.md) | ☑ | Opus | sans | Le plan découpé en calques, sans rien changer à l'écran | — |
| [V4-209](backlog-v4/10-une-grammaire-pour-les-mecaniques/209-la-barre-d-outils-et-le-mode-de-pose.md) | ☑ | Opus | sans | Le plan : une barre d'outils et un seul mode de pose | — |
| [V4-210](backlog-v4/10-une-grammaire-pour-les-mecaniques/210-terrain-pieges-et-lumiere-dans-la-barre.md) | ☑ | Sonnet | sans | Terrain, pièges et lumière entrent dans la barre du plan | — |
| [V4-211](backlog-v4/10-une-grammaire-pour-les-mecaniques/211-les-ressources-de-classe-en-pastilles-communes.md) | ☐ | Sonnet | sans | Les ressources de classe en pastilles, sans fichier par classe | — |
| [V4-213](backlog-v4/11-les-flux-et-les-ombres/213-concevoir-les-flux-et-les-ombres.md) | ☑ | Fable | sans | Concevoir les flux, les trafics et le retour du jeu dans la simulation : note, ADR et lignes directrices | — |
| [V4-214](backlog-v4/11-les-flux-et-les-ombres/214-le-trafic-des-routes-dure-au-present.md) | ☐ | Opus | sans | Le trafic des routes vient de l'histoire et se sent sur la route (lignes directrices : Fable) | — |
| [V4-215](backlog-v4/11-les-flux-et-les-ombres/215-les-gens-qui-passent.md) | ☐ | Opus | sans | Les gens qui passent : foires, pèlerinages, saisonniers et réfugiés sur les routes (lignes directrices : Fable) | — |
| [V4-216](backlog-v4/11-les-flux-et-les-ombres/216-les-bandes-et-les-compagnies.md) | ☐ | Opus | sans | Les bandes et les compagnies : des groupes qui naissent d'une cause et vivent de la route (lignes directrices : Fable) | — |
| [V4-217](backlog-v4/11-les-flux-et-les-ombres/217-les-drogues-et-leur-commerce.md) | ☑ | Opus | sans | Les drogues et les commerces du vice : substances, culture, commerce et poids sur une société (lignes directrices : Fable) | — |
| [V4-218](backlog-v4/11-les-flux-et-les-ombres/218-la-dependance.md) | ☑ | Opus | sans | La dépendance : l'effet, l'envie, le manque et le sevrage, pour le personnage et les PNJ (lignes directrices : Fable) | — |
| [V4-219](backlog-v4/11-les-flux-et-les-ombres/219-la-servitude-et-la-traite.md) | ☐ | Opus | sans | La servitude et la traite : qui est asservi, d'où viennent les captifs, où on les vend (lignes directrices : Fable) | — |
| [V4-220](backlog-v4/11-les-flux-et-les-ombres/220-ce-qui-se-passe-en-jeu-revient-dans-la-simulation.md) | ☐ | Opus | sans | Ce qui se passe en jeu revient dans la simulation du monde (lignes directrices : Fable) | — |
| [V4-221](backlog-v4/11-les-flux-et-les-ombres/221-la-condition-materielle-des-gens.md) | ☐ | Opus | sans | La condition matérielle des gens : aisance, dette, faim, et ce qu'elle les pousse à faire (lignes directrices : Fable) | — |
| [V4-222](backlog-v4/11-les-flux-et-les-ombres/222-le-tamis-du-present.md) | ☐ | Opus | sans | Le tamis du présent : les histoires qui émergent viennent au-devant du personnage (lignes directrices : Fable) | — |
| [V4-223](backlog-v4/11-les-flux-et-les-ombres/223-le-banc-de-coherence.md) | ☑ | Opus | sans | Le banc de cohérence : toutes les couches ensemble, sur vingt graines, et la chaîne des causes | — |
| [V4-231](backlog-v4/11-les-flux-et-les-ombres/231-des-causes-pour-les-faits-politiques.md) | ☑ | Opus | sans | Une cause pour chaque fait politique : naissances et chutes d'États, soulèvements, capitales, religions | — |
| [V4-232](backlog-v4/11-les-flux-et-les-ombres/232-regler-l-histoire-sur-le-banc.md) | ☑ | Opus | sans | Régler l'histoire sur le banc de cohérence : les écarts du premier passage | — |
| [V4-233](backlog-v4/11-les-flux-et-les-ombres/233-tenir-le-budget-de-l-histoire.md) | ☐ | Opus | sans | Tenir le budget de l'histoire : catastrophes, récoltes, population et politique | — |
| [V4-234](backlog-v4/12-les-intrigues-qui-s-enchainent/234-concevoir-les-intrigues-qui-s-enchainent.md) | ☑ | Fable | sans | Concevoir les intrigues qui s'enchaînent : ADR et spécification | — |
| [V4-235](backlog-v4/12-les-intrigues-qui-s-enchainent/235-la-memoire-des-torts.md) | ☑ | Opus | sans | La mémoire des torts : chaque fait grave laisse une trace datée (lignes directrices : Fable) | — |
| [V4-236](backlog-v4/12-les-intrigues-qui-s-enchainent/236-une-intrigue-nait-d-un-tort.md) | ☑ | Opus | sans | Une intrigue naît d'un tort : les histoires s'enchaînent (lignes directrices : Fable) | — |
| [V4-237](backlog-v4/12-les-intrigues-qui-s-enchainent/237-le-personnage-a-l-origine-d-une-intrigue.md) | ☑ | Opus | sans | Le personnage à l'origine d'une intrigue, malgré lui (lignes directrices : Fable) | — |
| [V4-238](backlog-v4/12-les-intrigues-qui-s-enchainent/238-les-familles-au-present.md) | ☑ | Opus | sans | Les familles au présent : parents, enfants, héritiers, alliances (lignes directrices : Fable) | — |
| [V4-239](backlog-v4/12-les-intrigues-qui-s-enchainent/239-les-querelles-de-maisons.md) | ☑ | Opus | sans | Les querelles de maisons : successions, mariages et enfants cachés (lignes directrices : Fable) | — |
| [V4-240](backlog-v4/12-les-intrigues-qui-s-enchainent/240-les-menaces-nees-de-l-histoire.md) | ☑ | Opus | sans | Les menaces nées de l'histoire : morts qui se relèvent, repaires, fléaux (lignes directrices : Fable) | — |
| [V4-241](backlog-v4/12-les-intrigues-qui-s-enchainent/241-de-nouveaux-gabarits-d-intrigue.md) | ☑ | Opus | sans | De nouveaux gabarits d'intrigue : le meurtre, l'adultère, la dette de sang (lignes directrices : Fable) | — |

---

## Vérifications de l'auteur (mises de côté)

**Fermé pour le moment** (demande de l'auteur, 7 décembre) : ces vérifications sont mises de côté et gardées ici pour reprise. Elles viennent du backlog V3.2, « À vérifier par l'auteur ».

*Remise à jour du 29 novembre, d'après le code et les PR fusionnées (jusqu'à #101).* Ces tickets sont codés et testés ; il reste un geste que seul l'auteur peut faire.

**Migrations et test contre la vraie base** (à faire en premier : sans elles, les écrans concernés s'affichent sans indices ni savoir des PNJ) :
- V3.2-49 : `20261127150000_indices_decouverts.sql`.
- V3.2-80 : `20261128100000_savoir_des_pnj.sql`.
- V3.2-87 : `20261128120000_indices_a_table.sql`.
- V3.2-32 : `20261129170000_agenda_de_la_vie.sql`, puis `npx vitest run src/server/repos/lifeAgendaRls.integration.test.ts`.
- V3.2-85 : `npx vitest run src/server/repos/indicesEtSavoirRls.integration.test.ts`, une fois les trois migrations appliquées.
- V3.2-166 : `20261207100000_hauts_faits.sql` (sans elle, les hauts faits ne s'écrivent pas : le tour le dit dans les journaux du serveur et continue).
- V3.2-170 : `20261207200000_surnoms.sql` (sans elle, ni ligne de la rue ni surnom : le tour le dit dans les journaux du serveur et continue).
- V3.2-239 : migration `20261208090000_reprendre_une_partie.sql` appliquée le 7 décembre, tests de la vraie base passés ; reste à la main : enregistrer une partie, la reprendre, jouer le tour suivant.
- V3.2-202 : `20261207230000_ruleset_actif_des_mondes_importes.sql` (sans elle, un monde importé avant le correctif, Anteau compris, n'a toujours aucune espèce à choisir) ; puis, à l'écran, une création de personnage dans Anteau liste les espèces et affiche « 4 à faire » tant que rien n'est choisi.
- V3.2-270 : `20261208150000_briques_proposees.sql` (sans elle, « Proposer depuis le texte » échoue à ranger la proposition : erreur 500, rien n'est écrit).

**Avec le modèle local (LM Studio)** : V3.2-261 (migration appliquée et test de la vraie base passé le 7 décembre ; charger `bge-m3` dans LM Studio et l'ajouter aux modèles du fournisseur « Mon PC » ; jouer cinq tours : `ai_usage_log` montre des appels `embed`, `chunks` se remplit ; puis demander à l'aubergiste une chose qu'une autre page connue du wiki raconte : la narration la reprend sans la contredire, et jamais un paragraphe MJ), V3.2-231 (un tour de route sans imprévu : la narration raconte la journée en accéléré et finit à la halte, sans arrivée, durée ni incident inventés), V3.2-64 (parler à un PNJ sans façon de parler au wiki : une note « Façon de parler » apparaît dans Changements ; son humeur vue s'affiche sous son nom dans le volet ; une arme qu'il n'a pas, nommée par le récit, n'entre pas dans sa fiche), V3.2-15 (poser au MJ une façade « amical » sur un PNJ qui hait le personnage : l'anneau du rail dit « amical », la narration le montre aimable, avec au plus un indice), V3.2-32 (un PNJ qui annonce « demain à l'aube, au marché » n'est plus au comptoir le lendemain), V3.2-38 (demander à l'aubergiste où trouver le noble ou un artisan : sa page naît avec « Selon … », puis aller voir ; et en arrivant dans une ville, le noble et le prêtre sont dans le wiki, de nom), V3.2-102 (dix tours sans « narration inutilisable »), V3.2-23 et V3.2-101 (rejouer le corpus du classement, `AI_EVAL_CLASSEMENT=1`), V3.2-111 (l'habillage d'une intrigue), V3.2-154 (se lier avec un PNJ jusqu'à ce qu'il confie une aspiration cachée : elle apparaît dans son volet), V3.2-157 (rendre sa bourse à un PNJ, puis l'insulter devant un autre : chacun a sa cause dans « Ce qui a changé son attitude » ; un revirement net s'annonce dans le fil ; « Annuler ce tour » fait disparaître la cause), V3.2-128 (dix tours dans une auberge : la narration ne cite aucune porte absente du plan ; elle place les gens là où l'onglet Plan les montre ; un objet qu'elle pose, une bougie, apparaît sur le plan), V3.2-158 (après une mort, « Laisser passer des années », dix ans, quelqu'un de neuf : l'ouverture dit d'abord le temps passé et les changements de règne, sans en inventer d'autres), V3.2-174 (un combat en ton cru, puis le même en ton pudique : la différence de détail se voit), V3.2-266 (dans une partie solo neuve, entrer dans une auberge et appeler quelqu'un du personnel : une personne nommée entre dans « Présents », et le fil ne décrit personne qui n'y soit pas), , V3.2-268 (dans une partie solo neuve, entrer dans une auberge : les personnes jamais vues apparaissent sous ce qu'on voit d'elles, en italique avec « inconnu·e », et la narration ne dit pas leur nom ; quand l'une se présente, la carte et sa page prennent son nom), , V3.2-137 (« Récit » avec scènes intimes, un personnage adulte « habitude » de la nudité devant une personne nue : la narration la décrit sans s'y arrêter ; « surprise » : elle se trouble ; scènes intimes coupées : rien ne change).

**En jouant ou à l'écran** :
- Les animations : V3.2-177 (« Agrandir » une carte sur une fiche : elle grandit depuis sa place et y revient, deux cartes sur la même fiche), 179 (un portrait qui charge sort de la brume), 180 (ouvrir une fenêtre de la carte par-dessus la carte sur une machine modeste : pas de saccade).
- L'écran de jeu : V3.2-1 (le fil sur un vrai téléphone), 7, 12, 14, 16 (colonnes), 55 à 58 (rail et volet), 60 à 63 (le volet d'une personne : la psyché découverte après un jet de Perspicacité, « comment tu le sais » au survol ; portrait, état visible, « Envers toi » en barres ; la fiche découverte, CA estimée puis exacte après une attaque, en tête pendant un combat), 67 (le combat dans le rail : entrée rouge et pulsée, contour, pastille du bandeau, volet Combat et déroulé des combats passés), 68 (attaquer un présent : la pastille « Initiative » d'abord, la carte de l'ordre, un PNJ plus rapide frappe avant l'attaque, pastilles d'économie d'action dans le volet ; reste de 66 : changer d'avis avant l'initiative retire le combat, attaquer juste après une Discrétion réussie surprend tout le monde), 72 (page wiki d'un PJ).
- La narration : V3.2-17, 18, 19, 24, 100, 120 (les liens vers les fiches, sur de vrais récits).
- Le tour solo en plusieurs gestes : V4-64 (un guerrier de niveau 5 en combat : deux attaques avant que les PNJ jouent, le bandeau « Ton tour » au-dessus de la barre se barre au fil des gestes, « Finir le tour » fait jouer les autres ; « Annuler ce tour » rend tout le tour).
- Le guerrier complet : V4-70 (un Champion de niveau 20 en combat solo : quatre attaques, Fougue, Botte tactique par la phrase « pour le repousser », la marque « Étudié » après un raté, l'Inspiration héroïque au début de chaque tour ; tombé à 0 PV, jets contre la mort avec l'avantage et un 18 qui relève ; en sang, 5 + Constitution PV au début du tour). Avant : `npx tsx scripts/ingest-srd.ts --only=Features` (et sous-classes), puis le relevé régénéré.
- Les attaques d'opportunité : V4-65 (en solo, reculer au contact d'un brigand : il frappe ; un brigand qui fuit ou un archer qui va se mettre à l'abri : la carte « Frapper au passage » ; Bouclier contre une attaque d'opportunité ; à la table, déplacer un jeton loin d'un gobelin : la question apparaît sous sa ligne chez le MJ, et sous la ligne du personnage chez la joueuse quand le MJ éloigne le gobelin ; « ↶ Annuler » rend la réaction).
- Les flux : V3.2-276 (jouer cinq tours avec `CREADONJON_MESURE=1` et comparer le temps des étapes d'après-tour à 2,4 s ; vérifier qu'un indice, une quête acceptée et un objet caché apparaissent comme avant) ; V3.2-275 (ouvrir le solo avec `MESURE_ECRANS=solo` : ni `/sheet` ni `resolved-ruleset` ne partent du navigateur, la fiche s'affiche remplie ; relever requêtes et écran stable avant/après) ; V3.2-245 (un tour libre, un tour avec jet lancé depuis la fiche, un tour de combat : la fiche, le fil et la demande de jet suivent sans recharger ; puis l'écran laissé ouvert une minute sans y toucher, aucun appel dans l'onglet Réseau).
- La nature à raconter : V4-81 (dix tours dehors dans deux biomes avec le modèle local : le récit ne cite aucune plante ni aucun animal sauvage que le moteur n'a pas donné).
- Les PNJ : V3.2-46, 47, 48, 52, 54, 81 à 84, 86.
- La vie du monde : V3.2-37 (l'archétype de vie sous le radar d'une fiche « aubergiste », puis changé à la main) ; V3.2-34 (relire le catalogue des événements dans `src/core/worldgen/events.ts`, puis passer une soirée dans une taverne) ; V3.2-39 (flâner au marché d'une ville agitée avec un personnage peu attentif : la bourse s'allège sans un mot, et le manque se dit une fois, au plus tard quelques heures après ou au premier achat) ; V3.2-35 (revenir dans une ville après quelques semaines : ses grands événements récents se disent à l'arrivée, et une émeute d'une grande ville finit par arriver ailleurs comme rumeur).
- Le combat : V3.2-66 ; 127 (le combat sur le plan : l'abri du mobilier et des créatures, les détours, l'onglet Plan pendant un combat et le mouvement du round) ; V3.2-161, 162 et 147 (affronter un mage du SRD avec un allié à ses côtés : sa Boule de feu vous prend tous les deux : il lance « un sort », sa fiche dit « sait lancer des sorts » ; un jet d'Arcanes réussi le nomme, et les tours suivants disent « Boule de feu » ; il faut que la fiche allégée garde l'action « Spellcasting » du SRD, en anglais) ; V3.2-164 (sur le plan, un mage dont un garde allié est collé au personnage préfère un sort à une cible à sa Boule de feu ; avec le trait « Sculpter les sorts » sur sa fiche, le récit dit qu'il épargne son garde).
- Le milieu de vie : V4-40 (importer une carte, ouvrir la page d'une ville : ses ressources et ses métiers doivent aller avec son pays ; dans une ville à la terre à bout, le récit doit le montrer sans l'expliquer).
- La longévité des espèces : V4-41 (nouvelle partie avec la carte Anteau, « Tirer au sort » les espèces ; dans une ville elfe, demander à une personne âgée ce qu'elle a vu : elle doit raconter un fait de la frise comme un souvenir).
- Les règles de succession : V4-44 (nouvelle partie avec la carte Anteau ; ouvrir la page de trois villes d'États différents : le bloc « Ville » dit leur trône ; si l'un est en régence ou en crise, demander à l'auberge qui gouverne : la réponse doit le dire).
- La vitesse des nouvelles : V4-46 (sur la carte d'Anteau, voir une émeute ou une foire dans une ville, partir à cheval aussitôt, puis dire à l'auberge de la ville voisine « j'annonce que… » : personne ne le savait, l'aubergiste s'en souvient ; demander d'abord « quoi de neuf ? » : on ne doit pas en parler).
- La loi et le crime : V4-47 (sur la carte d'Anteau, voler devant témoins dans une ville autoritaire puis dans une ville éprise de liberté : le cachot ici, une amende là ; demander « quelles sont les lois ici ? » à l'auberge, puis ouvrir la page de la ville dans le wiki de la partie : la section « Lois » les dit).
- La violence des sociétés : V4-50 (dans une partie sur la carte d'Anteau, ouvrir la page d'une ville marquée d'un sac et lire sa ligne « Violence » ; y jouer quelques tours réglages « violence crue » et « thèmes durs » coupés, puis allumés, et dire si le même passé se raconte sobrement puis sans détour).
- Les courants religieux : V4-52 (importer Anteau dans un monde neuf, ouvrir la page d'une ville et lire sa ligne « Foi » ; dans la frise, cacher puis montrer « croyances » ; jouer quelques tours dans une ville où un courant se pratique en cachette).
- Les langues de nommage : V4-37 (importer une carte, lancer un monde neuf, lire les noms des souverains de deux États sur la frise : on doit deviner à l'oreille à quel peuple ils appartiennent).
- L'histoire du monde : V3.2-197 (importer Anteau puis lancer une nouvelle partie avec un monde de 2 000 ans : l'écran reste réactif, la frise se dessine siècle par siècle, « Annuler » arrête sans rien créer) ; V3.2-201 (revenir dans une ville une saison plus tard : ce qui a changé se dit à l'arrivée) ; V3.2-198 (sur la frise, toucher « Guerres » dans la légende : les guerres disparaissent, le bouton est barré ; sur la fiche de la frise, faire glisser le curseur de la carte vers une année ancienne : les villes pas encore fondées disparaissent, les teintes changent, « Lire » fait défiler les siècles).
- Le début de partie : V3.2-91 (avec la carte Anteau), 93 ; V3.2-174 (allumer la violence, choisir « Cru », écrire une précision, rouvrir le volet « Réglages » en cours de partie : tout est resté).
- La réputation : V3.2-166 à 169 (tuer quelqu'un devant témoins, revenir deux jours plus tard : un aubergiste en a entendu parler et le dit ; arriver dans la ville voisine ; ouvrir « Ta réputation » dans le rail) ; V3.2-170 (devenir célèbre dans une ville, entendre la foule te donner un surnom, le revoir dans le volet).
- La fin de partie : V3.2-78, « Nouveau personnage, même monde » (mourir, passer la main, créer, ouvrir le lendemain) « Reprendre un compagnon » (mourir près d'un ami, le choisir, créer sa fiche, reprendre dans la scène) et « Jouer l'héritier ou l'héritière » (mourir avec une ardoise et de l'argent, créer son enfant, voir à l'ouverture la bourse, l'ardoise et l'accueil des PNJ qui aimaient ou détestaient le défunt) et « Recommencer à neuf » (l'écran « Nouvelle partie » s'ouvre avec le monde d'origine déjà choisi).
- Les intrigues : V3.2-112 (une intrigue complète, de l'indice au dénouement).
- La carte du monde : V3.2-142 (réimporter Anteau, ouvrir la carte entière sur la fiche de la frise et sur un vrai téléphone ; en partie, l'onglet Carte ne montre que les villes découvertes) ; V3.2-143 (le groupe sur sa ville, la nuit et la météo du moment sur la carte).
- Le plan de ville : V3.2-132 (dans une ville, l'onglet Carte s'ouvre sur « Ville » : muraille, place, lieux découverts et rues devant eux, le lieu où l'on est en accent ; lisibilité en thème clair et sombre, sur un bourg et une capitale).
- Flâner : V3.2-171 (dans la rue, « je descends la rue vers le sud » puis « je vais voir la place » : le plan change de tronçon, l'heure avance, les rues entrent dans l'onglet Ville ; une auberge croisée devient connue de nom ; toucher la sortie vers une rue voisine dans l'onglet Plan ; avec LM Studio, dix tours de promenade sans rue ni lieu absents du plan).
- Marcher dans les rues : V3.2-163 (dans une ville, sortir de l'auberge : l'onglet Plan montre une rue, avec la porte de l'auberge derrière soi, et l'onglet Ville la marque à l'accent ; puis aller au temple : l'heure avance de quelques minutes, et les rues suivies restent dans l'onglet Ville).
- Le plan de la pièce : V3.2-140 (onglet Plan en partie : on ne voit que ce que la lumière et la vue permettent ; toucher le plan déplace le personnage ; fluidité sur un vrai téléphone et arrêt de la pluie avec « réduire les animations »).
- Le magicien complet : V4-129 (un Évocateur de niveau 20 en combat solo : Boule de feu surchargée deux fois, contrecoup la seconde, « en épargnant » un allié ; un Trait de feu raté qui inflige la moitié ; un sort de prédilection sans emplacement puis « avec un emplacement » ; un sort maîtrisé à volonté ; après un repos court, un échange dans l'onglet Magie ; à la table, les pastilles Surcharge et épargne, et le bouton « Sans emplacement »). Avant : `npx tsx scripts/ingest-srd.ts --only=Features,Subclasses,Classes`, puis le relevé régénéré.
- Révéler, relever, dissiper : V4-112 (en solo, lancer Détection du mal et du bien dans une pièce où se tient un mort-vivant, puis dans la pièce voisine : perçu, puis rien ; en combat, tuer un monstre puis lancer Retour à la vie sur lui dans le round : il revient avec 1 PV ; lancer Dissipation de la magie sur un allié Immobilisé : l'état tombe, le journal le dit).
- Imposer une conduite, tirer sur une table : V4-114 (en combat solo, lancer Injonction sur un garde en disant « Fuis ! » : il s'enfuit à son tour ; Confusion sur deux gardes : chaque tour, le fil dit le d10 et ce qu'il fait ; Suggestion « arrête de te battre » : il n'attaque plus personne de ton camp).

---

**Hors V3.2, dans V3.1 (toujours ☐)** : V3.1-223 (un tour sans narration : la mention à l'écran), V3.1-12 (« Voir comme » : vérifier le chemin superadmin), V3.1-17 (le catalogue : une vérification en direct).
- L'audit de fin de V3.1 : V3.1-144 (code fusionné ; à l'écran, ordinateur et 390 px, avec un combat monté : les noms de l'initiative au téléphone ; une joueuse lance son initiative depuis l'invitation et l'outil de dés ne s'ouvre pas par-dessus la fiche ; supprimer depuis la galerie l'image qui est le fond du wiki : le message dit le repli ; « Terminer » / « Continuer » à la fin d'un combat, et la liste des combats qui suit sans recharger ; un 20 naturel sur un jet ciblé double les dés).
- Un seul appel d'IA par tour : V3.2-272 (ADR 0145 ; avec LM Studio, rejouer les cinq tours types sous `CREADONJON_MESURE=1` : « je fouille la pièce » pose la pastille sans attendre le modèle, « je dors huit heures » ne fait plus que la narration ; dans le journal de LM Studio, la réponse arrive sans bloc de réflexion. Si le modèle réfléchit encore, essayer un modèle sans réflexion ou le gabarit avec `enable_thinking = false`).
- Le résultat avant le récit : V3.2-273 (ADR 0146 ; sur l'app en ligne avec LM Studio, jouer « je fouille la pièce » puis lancer la pastille, et un tour libre de parole : le jet et l'heure s'affichent en quelques secondes, les trois points restent jusqu'au récit, la barre ne permet pas de rejouer avant. Couper LM Studio pendant l'attente : le tour reste, la pastille d'état de l'IA dit pourquoi le récit manque).
- Les défauts de l'essai local : V3.2-278 (au prochain essai local, lancer un jet depuis la pastille : le récit arrive ; s'il répond encore 404, relever la ligne « Récit du jet refusé » de la console du serveur, ou « Le serveur a répondu 404. » à l'écran, qui dit alors que c'est Next et non la route) ; V3.2-281 (ouvrir le solo d'une partie neuve : « Chargement… » puis les vrais PV, jamais 0/0).
- Le banc de cohérence : V4-223 et V4-233 (sur le portable, `npm run apercu:budget -- anteau.json 1 2000 1` avec l'export « Complet » d'Anteau : quelques secondes ; relever les lignes `temps_*` et les reporter dans V4-233).
- Le récit par cran : V4-17 (sur la Surface, avec LM Studio, volet « Réglages », cran « Petit » : jouer cinq tours, chacun reçoit un récit de 80 à 150 mots, en texte simple ; rouvrir le volet : un cran est conseillé ; passer à « Moyen » : le tour suivant est plus long).
- Le récit s'écrit sous les yeux : V4-18 (sur la Surface, avec LM Studio, cran « Petit » : le texte apparaît peu à peu, même si le récit dure plus de 45 s ; arrêter le modèle en plein récit : ce qui est écrit reste, le fil dit que le récit s'arrête là, et « Raconter ce tour » le redemande).
- Le contexte court : V4-19 (sur la Surface, avec V4-16 : noter la durée d'un tour au cran « Petit » ; jouer dix tours : aucun récit ne finit par une question à la personne qui joue, aucun nom inventé, aucune parole prêtée au personnage ; poser au bouton « MJ » « Combien de PV me reste-t-il ? » : il répond juste).
- L'IA locale en production : V4-3 (sur la Surface, ajouter `AI_ALLOW_PRIVATE_ADDRESSES=1` à `.env.local`, `npm run build` puis `npm run start`, LM Studio allumé : un tour solo est narré ; retirer la ligne, relancer `npm run start` : la page Compte refuse l'adresse `http://localhost:1235/v1` et le tour reste sans récit, la pastille de l'IA dit pourquoi).
- L'app sans aucun secret : V4-4 (sur la Surface, une fois la PR en ligne ; dans `.env.local`, garder les deux lignes `NEXT_PUBLIC_SUPABASE_…`, ajouter `MODE_POSTE=1`, `POSTE_PORTAIL_URL=` suivi de l'adresse de l'app en ligne, et `AI_ALLOW_PRIVATE_ADDRESSES=1` ; `npm run build` puis `npm run start`, LM Studio allumé : se connecter, jouer un tour solo raconté, puis un tour où une réaction se propose ; un lien de partage copié ouvre l'app en ligne).
- La conversion assistée : V3.2-270 (avec LM Studio, dans une variante, ouvrir l'éditeur de briques d'une aptitude non jouable, « Proposer depuis le texte » : en moins d'une minute les cartes se remplissent, citations surlignées ; corriger une brique, Enregistrer : la règle devient jouable et `ai_proposals` garde la proposition `applied` avec `applied` ; recommencer et Rejeter : rien ne change. Essayer Second souffle, Rage et Inspiration bardique).

---

## Tickets à jouer (parties jouées requises)

Demande de l'auteur (7 décembre) : ces tickets attendent des parties réelles pour être conçus ; ils se regroupent ici avec les vérifications.

- [V3.2-259](backlog-v3.2/24-restes-des-backlogs-v3/259-concevoir-le-resume-de-scene.md) : résumé de scène, ADR après trois séances jouées.
- [V3.2-262](backlog-v3.2/24-restes-des-backlogs-v3/262-le-journal-de-personnage.md) : carnet du personnage, dépend de 259.
- [V3.2-263](backlog-v3.2/24-restes-des-backlogs-v3/263-rappel-la-derniere-fois.md) : rappel d'ouverture, dépend de 259.
