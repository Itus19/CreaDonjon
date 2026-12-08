# Relecture avant la V4 : le plus petit modèle local, et un moteur qui porte le reste

**Date :** 8 décembre 2026 · rédigée par Fable à la demande de l'auteur (ticket V4-15). Documentation seule, aucun code.
**Décision proposée :** ADR 0148. **Tickets proposés :** V4-16 à V4-28 (`docs/backlog-v4/04-le-moteur-prepare-l-ia-raconte/`).

## 0. La cible, et le verdict en cinq lignes

L'auteur veut, à terme, **le plus petit modèle local non censuré possible** sur sa Surface (15,8 Go, i5-1145G7, pas de carte graphique), **un moteur qui porte les données et la simulation**, et **une IA qui ne fait que raconter**.

1. **La direction est la bonne, et les fondations existent.** Les dés, le DD (ADR 0147), le lexique (ADR 0145), le résultat avant le récit (ADR 0146), les replis sans IA : tout cela sert la cible tel quel.
2. **Le blocage n'est pas dans le moteur, il est dans le seul appel qui reste : le récit.** Aujourd'hui ce n'est pas « raconter » : c'est raconter **et** remplir jusqu'à 28 champs de données, sous un schéma JSON, après avoir lu une consigne et un contexte que j'estime entre 8 000 et 12 000 jetons. Aucun modèle de 3 à 4 milliards de paramètres ne tient cela sur un processeur seul.
3. **Le remède est d'inverser le sens** pour ces 28 champs : au lieu de « l'IA invente, le moteur valide », **le moteur tire et décide avant, puis donne à raconter**. Le récit devient du texte simple, court, qui s'écrit sous les yeux.
4. **La mémoire reste la contrainte première**, et le second modèle du RAG (`bge-m3`) entre en concurrence avec le modèle de récit. À mesurer avant de garder.
5. **Rien de cela ne retarde l'installateur.** Le thème proposé (V4-16 à 28) avance à côté de V4-3 à V4-7.

Les chiffres de vitesse et de taille ci-dessous sont **des estimations** tirées de la taille du code et des mesures du 7 décembre ; V4-16 les remplace par des mesures.

## 1. Inventaire : où l'IA décide ou produit encore de la donnée

Tous les appels passent par `src/server/ai/` (règle 12). Treize fichiers appellent un modèle, dont un ancien essai (`spikeSolo.ts`).

### 1.1 Pendant un tour solo

| Appel | Ce que l'IA fait aujourd'hui | Ce que le moteur peut reprendre | Ce qui reste à l'IA |
|---|---|---|---|
| `solo_classify` (`soloClassify.ts`) | Pour une phrase que le lexique ne lit pas : dit s'il faut un jet, lequel, et son palier (sortie JSON contrainte, 256 jetons) | Un lexique élargi ; et, dans le doute, **demander à la personne qui joue** plutôt qu'au modèle (V4-25) | Rien en rôle « conteuse ». L'appel reste possible avec un grand modèle |
| `solo_turn` (`soloNarration.ts`) | Le récit, plus 28 champs facultatifs (détail au §1.2) | Les 28 champs, par familles (V4-20 à V4-24) | **Le récit et la parole des PNJ**, en texte simple |
| `embed` (`wikiSearch.ts`) | Encode la phrase du tour pour retrouver des passages du wiki (ADR 0143) | Un rappel par les noms cités, sans modèle (V4-27, à mesurer) | Rien si le rappel lexical suffit |
| `dress_intrigue` (`intrigueDressing.ts`) | Nom, phrase et libellés d'indices d'une intrigue qui naît, en JSON contraint | Des tables de noms et de tournures (le générateur en a déjà) | Au mieux une phrase d'habillage, facultative (V4-26) |
| `generate_npc` (`npcPortrait.ts`) | Le texte d'apparence d'un PNJ, par appel d'outil | Les traits sont déjà tirés ; une phrase assemblée par gabarit suffit en repli | Une prose plus belle, facultative (V4-26) |

Ce que l'IA ne décide déjà plus, et qu'il ne faut pas rouvrir : les dés et l'oracle (serveur), la compétence et le DD (ADR 0145 et 0147), l'initiative, le moral et le but des PNJ en combat, l'heure, l'argent, les prix (carte tirée par le moteur), les figurants (V3.2-266), la météo, la vie du monde.

### 1.2 Les 28 champs du récit, par famille

Schéma : `src/core/ai/soloNarrationProposal.ts`. Chaque champ est une proposition validée par le moteur (règle 9) : c'est sûr, mais c'est le modèle qui doit **penser à la remplir, au bon format, avec le bon identifiant**. Un petit modèle n'y arrive pas, et le schéma seul pèse plus lourd que tout le reste du prompt.

| Famille | Champs | Qui décide demain | Ticket |
|---|---|---|---|
| Le récit | `narration`, `npc_reaction` | L'IA, en texte simple : la parole des PNJ est dans le récit | V4-18 |
| Déplacements et temps | `move_to`, `walk_street`, `enter_room`, `leave_room`, `room_with`, `elapsed` | Le moteur lit la phrase (les lieux accessibles sont une liste fermée) et fixe la durée par type d'action, **avant** le récit | V4-20 |
| Ce que les présents font et montrent | `npc_check`, `npc_item`, `observations`, `npc_facade`, `room_feature`, `new_character` | Le moteur tire, à graine fixe, d'après la fiche, la psyché, l'inventaire et le plan ; il donne le résultat à raconter | V4-21 |
| Ce que les présents savent et disent | `npc_share`, `npc_rumour`, `pc_hears_rumour`, `npc_confide`, `schedule`, `testimony` | Le moteur tire d'après la confiance, le savoir des PNJ (ADR 0122) et l'agenda de la vie | V4-22 |
| Les gestes du personnage | `npc_feelings`, `pc_deed`, `pc_title` | Un lexique des gestes (rendre, insulter, menacer, voler, soigner…) lu sur la phrase et sur le résultat du tour ; le surnom vient d'une table | V4-23 |
| Quêtes et intrigues | `new_quest`, `quest_offer`, `notice_quest`, `quest_step`, `intrigue_help` | Le moteur offre (intrigues, tables), coche une étape sur un fait vérifiable, et sert une intrigue d'après l'action | V4-24 |
| Note pour le wiki | `world_note` | Personne en rôle « conteuse » : c'est une invention de l'IA à relire par un humain. Elle reste dans le rôle complet | aucun |

### 1.3 Hors du tour

| Appel | Usage | Avec un petit modèle |
|---|---|---|
| `solo_gm_question` (`soloGmQuestion.ts`) | Le bouton « MJ », hors du temps de jeu ; texte simple | Reste à l'IA. Reçoit le contexte court (V4-19). Une question de règle reste répondue sans lecture des règles : limite connue |
| `solo_epilogue` (`soloEpilogue.ts`) | L'épilogue, une fois par mort ; texte simple | Reste à l'IA ; passe par la file (V4-26) |
| `assist_writing` (`writingAssist.ts`, `histoireProse.ts`), `generator_prose` | Aide à l'écriture pour la personne qui prépare, relue par elle | Reste tel quel : facultatif, hors du jeu |
| `structure_rule` (`rulesEditor.ts`, `ruleBricks.ts`) | Structurer un texte de règle en briques (V3.2-270) | **Hors de portée d'un modèle de 4 milliards.** À garder pour un modèle plus grand ou distant, à l'occasion ; ce n'est pas sur le chemin du jeu |

## 2. Ce qu'un modèle de 3 à 4 milliards de paramètres exige

### 2.1 Ce qu'on lui envoie aujourd'hui

- **Consigne système** (`soloSystemPrompt`) : environ 8 000 caractères, plus les sections de contenu mature allumées. Une vingtaine de lignes n'y servent qu'à expliquer les 28 champs.
- **Schéma de sortie** (`soloNarrationToolSchema`) : de l'ordre de 15 000 à 20 000 caractères, envoyé comme `response_format`.
- **Contexte du tour** (`buildTurnContext`) : jusqu'à une quinzaine de consignes fixes (argent, plan, météo, secrets, quêtes…), puis la scène, les présents, les secrets du MJ, les quêtes, les dernières narrations, 1 500 caractères de wiki.
- **Sortie** : jusqu'à 400 mots de récit, plus les champs ; plafond de 2 048 jetons ; un second essai automatique si le récit ressemble trop au précédent.
- **Délai** : 45 s pour tout l'appel, sans rien afficher avant la fin.

Estimation : **8 000 à 12 000 jetons lus par tour**. Mesure du 7 décembre sur la Surface, mémoire saturée : 40 jetons demandés prennent 12 à 19 s. Même à mémoire libre, j'estime qu'un modèle de 4 milliards y lit 20 à 40 jetons par seconde et en écrit 5 à 10 : le tour actuel demanderait plusieurs minutes.

### 2.2 Le budget à tenir

| Poste | Cible | Pourquoi |
|---|---|---|
| Consigne stable (rôle, registre, personne du récit, limites) | 600 jetons au plus | Identique d'un tour à l'autre : le serveur du modèle la garde en cache et ne la relit pas |
| Contexte du tour | 900 jetons au plus | C'est ce qui se relit à chaque tour : 25 à 45 s à 20-40 jetons par seconde |
| Ordre du contexte | Du plus stable au plus changeant : lieu, présents, puis les faits du tour en dernier | Tant qu'on reste dans la scène, le début déjà lu n'est pas relu |
| Récit | 80 à 200 mots, plafond 400 jetons | 200 mots font 40 à 70 s d'écriture |
| Format | **Texte simple.** Ni outil, ni schéma, ni JSON | Un petit modèle écrit mieux qu'il ne remplit |
| Affichage | Le texte s'écrit sous les yeux | Les premiers mots en 20 à 30 s au lieu d'un minuteur muet |
| Délai | Un délai **de silence** (rien reçu depuis 30 s), pas un délai total | Un récit lent mais vivant n'est pas une panne |
| Essais | Un seul, en local | Un second essai double l'attente |
| Fenêtre de contexte du modèle | 4 096, 8 192 au plus | 32 768 a fait passer 40 jetons de 12-19 s à 47 s, et le cache coûte de la mémoire |
| Réflexion | Éteinte, ou un modèle sans réflexion | 37 jetons sur 40 partaient en réflexion (ADR 0145) |

Deux règles de rédaction découlent du budget. **Seules les consignes utiles à ce tour sont envoyées** (pas de consigne d'argent si personne ne vend, pas de consigne de quête sans quête). Et **le secret du MJ n'entre que s'il agit ce tour** : c'est plus court, et c'est plus sûr, car un petit modèle suit moins bien « ne le dis jamais » (exception de la règle 11, ADR 0117).

### 2.3 La mémoire sur 16 Go (estimations)

| Occupant | Mémoire |
|---|---|
| Windows et ce qui tourne à côté | 5 à 6 Go |
| LM Studio lui-même (c'est aussi une app Electron) | 0,5 à 1 Go |
| Un vrai modèle de 4 milliards en Q4 (par exemple Qwen3 4B) | 2,5 à 3 Go |
| Son cache à 8 192 de contexte | environ 0,5 Go |
| Le poste : serveur (mesuré 0,26 Go) et fenêtre (cible 0,5 Go) | 0,8 Go |
| `bge-m3` pour le RAG | 0,6 à 1,2 Go selon la quantification |

Cela tient, avec peu de marge. Deux remarques : `gemma-4-e4b` n'est **pas** un « 4 milliards » en mémoire (5 Go en Q4, 6,3 Go pour le fichier de l'auteur) ; et un navigateur ouvert à côté suffit à faire basculer la machine. Le choix du modèle sort du banc d'essai (V4-16), pas de cette note.

## 3. Ce qu'il faut réadapter, et ce qui manque

| Élément | Constat | Proposition |
|---|---|---|
| ADR 0104 (le cap du solo) | « L'IA propose » des inventions structurées qui deviennent des pages. En rôle « conteuse », l'IA n'invente plus de donnée | L'ADR 0148 l'amende : deux rôles, au choix de la partie |
| ADR 0143 (RAG, `bge-m3`) | Écrit avant la mesure de mémoire. Un second modèle chargé à côté du récit, et un appel d'encodage par tour | V4-27 mesure, puis amende : garder, alléger, ou rappel par les noms cités |
| ADR 0145 (classement) | Le modèle classe encore les phrases ambiguës : un second appel, lent en local | V4-25 : en rôle « conteuse », le moteur demande à la personne |
| ADR 0146 (résultat avant le récit) | Bon pour un modèle lent. Mais le récit arrive d'un bloc, sous un délai total de 45 s | V4-18 : le texte s'écrit sous les yeux, délai de silence |
| `specs/cible-locale-et-ia.md` §4 | Parle de modèles de 7 à 13 milliards et de « deux tentatives » | Renvoi à l'ADR 0148 ; à reprendre quand elle est acceptée |
| `specs/app-sur-le-poste.md` §6 | Dit « le modèle (6,3 Go) » | Une ligne ajoutée : budget de mémoire avec un petit modèle, renvoi ici |
| V4-3 (IA locale en production) | Inchangé, et toujours le premier pas | Aucun changement |
| V4-4 (poste sans secret) | Doit aussi dire où vit le réglage du modèle du poste | Rien à réécrire : V4-17 s'appuie dessus |
| V4-5 (installateur) | LM Studio reste à installer et à régler à la main | V4-28 essaie un moteur d'IA lancé par le poste, après V4-5 |
| V5-1 (base sans Docker) | Doit compter la mémoire de la base **contre** le modèle, et vérifier `vector` | Ajouté au ticket |
| V5-5, V5-6 (sauvegardes, wiki hors ligne) | Cohérents avec les chemins B puis C. L'index du RAG (`chunks`) ne voyage pas dans une sauvegarde : il se recalcule | Une phrase à ajouter quand V4-27 aura tranché |
| Appels d'IA concurrents | Un modèle local ne sert qu'une demande à la fois ; l'habillage d'une intrigue ou un portrait peuvent passer devant le récit | V4-26 : une file, le récit d'abord, et un repli sans modèle pour chacun |
| `ai_usage_log` (règle 13) | Chaque appel écrit en base et lit la fenêtre de débit : sur le chemin B, c'est la base en ligne | Rien à changer ; V4-16 le compte dans sa mesure |

### Suites laissées en route (hors du chemin critique)

Elles ne bloquent ni l'installateur ni le petit modèle. Je propose de ne pas ouvrir de ticket tant que l'auteur ne les demande pas.

- **Artefacts de l'histoire** (V3.2-199) : aucun bloc mécanique ; leurs chiffres viendront d'une fiche d'objet des règles, à choisir par l'auteur.
- **Religions** (V3.2-199) : pas de naissance par schisme sur la carte, peu de diversité dans le passé ; sur la frise elles prennent le genre « Autre » (un genre propre demande une esquisse).
- **Légendes** (V3.2-199) : dans le résumé du monde, pas encore racontées. C'est un bon exemple de « donné à raconter » : V4-22 peut les faire dire par un présent.
- **404 du récit** (V3.2-278) : à revérifier au prochain essai local, déjà au bloc de vérifications du backlog V4.
- **Résumé de scène, carnet, rappel d'ouverture** (V3.2-259, 262, 263) : attendent des parties jouées. Avec un contexte court, le résumé de scène devient plus utile : à reprendre après V4-19.

## 4. Les choix à trancher par l'auteur

**Tranché le 8 décembre** (`docs/CAP.md`, ADR 0148 acceptée) : au choix 1, l'auteur a retenu une quatrième voie, **une seule façon de jouer, l'IA conteuse, à trois crans selon la machine** ; au choix 5, l'installateur part maintenant, l'inventaire des règles jouables (V4-30) en même temps, et le hors ligne passe au backlog V5. Les choix 2, 3 et 4 gardent la recommandation en attendant les essais.

1. **Le rôle de l'IA** (ADR 0148). A : « conteuse » seulement, partout. **B (recommandé) : deux rôles, réglés par partie**, « conteuse » pour un petit modèle, « conteuse et force de proposition » (le fonctionnement actuel) pour un grand. C : ne rien changer et viser une machine plus forte.
2. **Une phrase que le lexique ne lit pas** (V4-25). **A (recommandé) : le moteur demande**, deux ou trois tests probables et « sans jet ». B : garder l'appel court au modèle.
3. **Le RAG sur le poste** (V4-27). **A (recommandé) : mesurer d'abord.** B : abandonner les embeddings sur le poste, rappel par les noms cités. C : garder `bge-m3` quoi qu'il en coûte.
4. **Le moteur d'IA** (V4-28). **A (recommandé) : LM Studio pour l'instant**, essai d'un moteur lancé par le poste après l'installateur. B : l'embarquer dès V4-5.
5. **L'ordre.** Recommandé : V4-3, puis V4-16 (la mesure), puis le récit en texte simple (V4-20, 17, 18, 19) **en même temps que** V4-4 et V4-5 ; les familles de champs (V4-21 à 24) ensuite, une par une.

## 5. Garder les intentions originales avec un petit modèle (ajout du 8 décembre, question de l'auteur)

Le point faible d'une IA qui ne fait que conter : le jeu ne comprend que ce que le moteur sait lire. Quatre techniques le compensent sans grossir le modèle. Aucune n'est décidée ; V4-29 les essaie.

1. **Le modèle traduit, il ne décide pas.** Un petit modèle est mauvais pour remplir 28 champs, mais bon pour une seule petite question fermée. On lui demande de ranger la phrase dans un vocabulaire fermé (approche, cible parmi ce qui est à portée, but, risque), avec une sortie **contrainte par une grammaire** (GBNF de llama.cpp, ou `response_format`) : il ne peut physiquement rien répondre hors de la liste. Dix à vingt jetons écrits, un prompt de quelques centaines. C'est le classement actuel (`solo_classify`), élargi et raccourci.
2. **Une résolution générique.** Pour que toute intention ait une issue sans règle écrite pour elle : approche (force, ruse, charme, discrétion, savoir…) + but + risque donnent un jet, et l'issue (réussite, réussite avec un prix, échec avec conséquence) se tire d'une table de conséquences selon la scène. C'est la méthode des jeux solo sur table (Ironsworn, dont les données sont publiées en JSON sous CC BY 4.0 : `rsek/datasworn`). On en reprend la méthode, pas le contenu, et les chiffres restent ceux de D&D 2024 (règle 8).
3. **Rapprocher par le sens, sans écrire.** Un petit modèle d'embeddings (de 120 à 470 Mo selon la quantification, par exemple `multilingual-e5-small`) compare la phrase à quelques centaines d'exemples d'actions déjà rangées et prend la plus proche. Quelques millisecondes, aucun texte produit. À comparer au point 1 ; se décide avec V4-27, car la mémoire est comptée.
4. **De la variété sans modèle.** Des grammaires de texte (à la Tracery) et des « storylets » (fragments d'histoire avec conditions, comme dans Fallen London) : le moteur assemble des situations variées à partir de petites tables combinées, au lieu de longues tables plates. Le générateur du projet fait déjà une partie de cela.

Plus tard, si le besoin se confirme : **spécialiser un petit modèle** sur la tâche du point 1 (un grand modèle fabrique des milliers d'exemples en français, on affine un modèle de 1 à 4 milliards dessus). C'est ce qui donne le meilleur rapport taille/qualité, mais c'est un chantier à part.
