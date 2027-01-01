# Les flux de CreaDonjon

**À quoi sert ce document.** C'est la vue d'ensemble **en schémas** : l'ordre des écrans, qui appelle qui, et ce que font l'ouverture de l'écran solo et un tour de jeu, requête par requête. Il sert à repérer les nœuds (là où tout passe) et les goulets d'étranglement (là où ça attend).

Il complète, sans les recopier :

- [`ARCHITECTURE.md`](ARCHITECTURE.md) : les couches et les règles d'import ;
- [`CABLAGE.md`](CABLAGE.md) : comment un écran va chercher ses données, et comment le mesurer ;
- [`QUOTAS.md`](QUOTAS.md) : ce que chaque appel consomme des plans gratuits.

**Le code fait foi.** Ces schémas ont été relevés à la lecture du code le 7 décembre 2026 (`master`, commit `b0250d1`). Aucun temps n'a été mesuré ici : les goulets du §6 sont des constats de structure, à confirmer par le protocole de mesure de `CABLAGE.md` §2 avant de corriger. Un ticket qui change un parcours ou un chargement dessiné ici met le schéma à jour.

**Lire un schéma.** Une flèche pleine est un appel qu'on attend ; une flèche en pointillés, un retour ou un signal. « Vague » : un groupe de lectures qui partent ensemble (`CABLAGE.md` §1). Le temps d'un écran suit à peu près le nombre de vagues, pas le nombre de requêtes.

---

## 1. L'ordre des écrans

Les adresses sont celles de `app/`. Trois familles : hors monde (accueil, compte, partage), le monde côté MJ, le monde côté joueur (dont le solo).

```mermaid
flowchart TD
    LOGIN["/login, /signup<br/>/rejoindre/:jeton"] --> HOME["/ : accueil<br/>Mondes, Compte, Administration"]
    HOME -->|"Mener une partie<br/>(créer ou importer un monde)"| MJ
    HOME -->|"ouvrir un monde où l'on joue"| JOUEUR
    HOME -->|"Jouer en solo"| NP["/nouvelle-partie<br/>source, graine, réglages"]
    HOME --> ADMIN["/admin<br/>(superadmin)"]
    PARTAGE["/partage/:jeton<br/>lecture publique, sans compte"]

    subgraph SOLO["Parcours d'une partie solo"]
        NP -->|"crée le monde et la campagne"| CHOIX["/joueur<br/>choix du personnage"]
        CHOIX -->|"créer le sien<br/>ou un tiré au sort"| CREA["/joueur/nouveau-personnage"]
        CREA --> QUEST["/questionnaire/:fiche<br/>psyché (facultatif)"]
        QUEST --> OUV["/joueur/ouverture<br/>lieu, heure, accroche"]
        OUV -->|"ouvrirLaPartie<br/>+ première narration"| JEU["/joueur/solo<br/>l'écran de jeu"]
        JEU -->|"le personnage meurt"| FIN["Écran de fin<br/>(dans l'écran de jeu)"]
        FIN -->|"la relève"| OUV
        FIN -->|"recommencer à neuf"| RENP["retour à /nouvelle-partie"]
    end

    subgraph JOUEUR["Monde, côté joueur : /m/:monde/joueur/…"]
        JACC["accueil"]
        JFICHE["fiche"]
        JWIKI["wiki"]
        JREG["regles"]
        JCHAT["chat"]
        JNOTES["notes"]
        JSESS["prochaine-session"]
        JDIST["distance<br/>(jeu à distance)"]
    end
    CHOIX -.->|"campagne avec MJ humain"| JFICHE

    subgraph MJ["Monde, côté MJ : /m/:monde/…"]
        WIKI["wiki : /, /f/:fiche, /chronologie"]
        REGLES["regles, bacs à sable,<br/>nouveau sort, don, arme…"]
        OUTILS["mj/ : table, initiative, rencontres,<br/>générateurs, calendrier, chat, notes,<br/>livre de sessions, distance, publication,<br/>gestion de campagne, règles actives"]
    end
    MJ -.->|"aperçu « voir comme »"| APERCU["/m/:monde/apercu"]
```

Trois aiguillages automatiques décident où l'on arrive dans une partie solo, tous côté serveur (`redirect`) :

| Depuis | Condition | Vers |
|---|---|---|
| `/joueur` | campagne solo, personnage réclamé | `/joueur/solo` |
| `/joueur/solo` | campagne solo, pas de personnage | `/joueur` |
| `/joueur/solo` | pas de scène, ou relève en attente | `/joueur/ouverture` |
| `/joueur/ouverture` | scène déjà posée | `/joueur/solo` |

Chaque aiguillage est une page serveur qui lit le monde, la campagne et le personnage **avant** de rediriger : arriver par `/joueur` puis `/joueur/solo` paie ces lectures deux fois.

## 2. Qui appelle qui

```mermaid
flowchart TD
    NAV["Navigateur"]
    subgraph VERCEL["Vercel (région dub1) ou serveur local"]
        PROXY["proxy.ts<br/>rafraîchit la session<br/>à chaque requête"]
        PAGES["Pages et layouts serveur<br/>app/**/page.tsx"]
        API["Routes API : 261<br/>app/api/**/route.ts"]
        ACTIONS["Server actions<br/>app/**/actions.ts"]
        SVC["Services<br/>src/server/services"]
        AI["src/server/ai<br/>callAi + adaptateur"]
        REPOS["Repos<br/>src/server/repos"]
        CORE["Noyau pur<br/>src/core"]
    end
    subgraph SUPA["Supabase"]
        AUTH["Auth"]
        DB[("PostgreSQL + RLS")]
        RT["Temps réel"]
        STO["Stockage de fichiers"]
    end
    IA["Fournisseur d'IA<br/>compatible OpenAI<br/>(LM Studio local, ou distant)"]

    NAV -->|"navigation"| PROXY
    NAV -->|"fetch /api/…"| PROXY
    PROXY -->|"getUser"| AUTH
    PROXY --> PAGES
    PROXY --> API
    PROXY --> ACTIONS
    PAGES --> SVC
    API -->|"Zod + getUser"| SVC
    ACTIONS -->|"Zod + getUser"| SVC
    SVC --> CORE
    SVC --> REPOS
    SVC --> AI
    AI -->|"ai_usage_log, limite horaire"| REPOS
    AI -->|"HTTP, délai 45 s ;<br/>récit diffusé en local : 30 s de silence"| IA
    REPOS -->|"client de l'utilisateur"| DB
    SVC -->|"images"| STO
    DB -.->|"changements"| RT
    RT -.->|"canaux : chat, dés, combat,<br/>sauvegardes, jeu à distance"| NAV
```

Ce que le schéma montre :

- **Tout passe par `proxy.ts`**, qui vérifie la session auprès de Supabase Auth ; la route la vérifie ensuite une seconde fois. C'est un choix de sécurité écrit (`CABLAGE.md`, C7) : chaque appel `/api` coûte donc au moins deux allers-retours avant sa première lecture utile. Ce coût fixe multiplie celui de tout sondage.
- **Les services sont le nœud central** : pages, routes et actions y convergent. Les 261 routes se répartissent surtout en trois familles : `campaigns/:id` (73), `entities/:id` (57), `worlds/:monde` (45).
- **L'IA n'est appelée que par le serveur** (règle 12). Une IA locale (LM Studio) n'est donc joignable que si le serveur Next tourne lui aussi sur la machine : l'app hébergée sur Vercel ne peut pas l'atteindre. En local, chaque requête à la base traverse en revanche Internet jusqu'à Supabase : chaque **vague** se paie au prix de cette latence.
- **Le temps réel ne sert pas le solo.** Il porte le chat, les dés, le combat à table, les sauvegardes et le jeu à distance. L'écran solo, lui, relit après chaque geste, sans sonder (V3.2-245).

## 3. L'ouverture de l'écran solo

Ce qui se passe entre le clic et un écran rempli, pour `/m/:monde/joueur/solo`. Chaque ligne « vague » attend la précédente.

```mermaid
sequenceDiagram
    autonumber
    participant N as Navigateur
    participant P as Page et layouts (serveur)
    participant S as Services
    participant DB as Supabase
    N->>P: GET /m/:monde/joueur/solo
    Note over P,DB: Layouts /m/:monde puis /joueur : monde, campagnes, calendrier,<br/>puis une vague de 7 lectures (séance, demandes, réglages…)
    P->>DB: vague 1 : le monde (par son slug)
    P->>DB: vague 2 : l'utilisateur
    P->>DB: vague 3 : les campagnes du monde
    P->>DB: vague 4 : le personnage réclamé
    P->>S: buildIntentBarData
    S->>DB: vague 5 : entité, campagne, blocs, effets
    S->>DB: vague 6 : ruleset assemblé, armes, armures, noms de règles
    S->>DB: vague 7 : puces, scène, état de jeu
    S->>DB: vague 8 : grimoire
    P->>DB: vague 9 : le « viewer » (ce que la personne a le droit de voir)
    P->>DB: vague 10 : scène vue, lieux, calendrier, wiki, quêtes,<br/>règles non jouables, réglages (7 lectures ensemble)
    Note over S,DB: loadSceneView ouvre elle-même 3 à 4 vagues :<br/>scène, relations « fait partie de », présents, météo
    P-->>N: HTML : l'écran s'affiche, fiche et fil encore vides
    par Au montage, depuis le navigateur
        N->>P: GET /api/entities/:id/blocks
    and
        Note over N,P: /sheet et /resolved-ruleset ne partent plus (V3.2-275) :<br/>la page les porte en promesse, calculés d'après le contexte déjà fait
    and
        N->>P: GET /api/campaigns/:id/fil
        Note over P,DB: session et scène, puis TOUS les événements de la session (à l'ouverture ; ensuite `?apres=` ne relit que le dernier tour, V3.2-244)
    and
        N->>P: GET /api/compte/ia
    end
    P-->>N: la fiche et le fil se remplissent
```

**Depuis V3.2-275**, la fiche dérivée et le ruleset résolu partent avec la page (promesse non attendue, `chargerFicheAvecPage`, ADR 0056), calculés d'après le contexte du personnage que la page a déjà fait pour la barre d'intention : le navigateur n'appelle plus `/sheet` ni `resolved-ruleset` à l'ouverture. Seules les relectures après un geste restent. (Le schéma ci-dessus garde la forme d'avant, pour la lecture des mesures.)

À retenir : une douzaine de vagues en série côté page, sans compter les layouts, puis quatre appels au montage dont deux refont un travail déjà fait par la page (le contexte du personnage) ou que la page pourrait porter (le fil). C'est la forme que `CABLAGE.md` appelle « chargement après affichage » (C1).

**Mesuré (V3.2-246, 7 décembre, `historique/cablage-mesures.md` §8).** La lecture ci-dessus surestimait les lectures de tête et sous-estimait le reste. La page fait 94 requêtes en 24 vagues, dont **47 pour la barre d'intention** (le contexte du personnage) ; monde, compte, partie et personnage ne coûtent que 17 requêtes. Les chargements après affichage sont sept, pas quatre : `/sheet` (45 requêtes), **`resolved-ruleset` (30)**, `rule-entry-blocks` (8), `reference-chips` (6), `blocks` (6), `fil` (4) et `compte/ia` (3). En production, environ 196 requêtes par ouverture, dont **61 % assemblent trois fois le même ruleset et la même fiche**. Écran stable en 13 s environ depuis le cloud.

## 4. Un tour de jeu solo

`POST /api/solo/tour`, du texte saisi jusqu'au récit. **Une seule requête HTTP, en deux temps** (ADR 0146, V3.2-273) : le résultat du tour part dès que le moteur a fini, le récit suit dans la même réponse.

```mermaid
sequenceDiagram
    autonumber
    participant N as Navigateur (IntentBar)
    participant R as Route /api/solo/tour
    participant M as Moteur (turnLoop, services)
    participant DB as Supabase
    participant IA as Fournisseur d'IA
    N->>R: POST { texte, personnage, campagne }
    R->>DB: Zod, utilisateur, monde, fournisseur du compte
    R->>M: jet contre la mort, offre de quête ou négociation en attente ?
    opt Tour libre, fournisseur configuré
        R->>IA: appel 1 : « faut-il un jet ? » (solo_classify)
        IA-->>R: compétence pressentie
    end
    alt Un jet est nécessaire
        R->>M: proposeIntentRequest : le moteur choisit compétence et DD
        R-->>N: demande de jet (publiée par la fiche), le tour reprendra à « encaisser »
    else Pas de jet, ou jet déjà lancé
        R->>M: playTurn
        M->>DB: contexte du personnage, scène, combat, participants
        M->>M: dés lancés par le serveur, règles, déclencheurs
        M->>DB: effets appliqués, état de jeu, journal
        M->>DB: le monde vit : horloge, sommeil, repas, vols, intrigues,<br/>voyage, rencontres, plan, tour des PNJ
        M->>DB: écriture de la scène
        R->>M: après le tour, en série : esquisses nommées, fiches des PNJ présents,<br/>quêtes (réponse, négociation, abandon, échecs), indices, CA révélée,<br/>dissimulation, ce que les PNJ observent et entendent, découvertes
        Note over R,DB: une quinzaine d'étapes l'une après l'autre,<br/>la scène relue jusqu'à 4 fois
        R-->>N: 200, 1re ligne : le tour (faits, changements, heure)
        N->>R: GET /fil (le résultat s'affiche, les trois points restent)
        R->>M: narrateSoloTurn
        M->>DB: contexte du tour (borné par l'audience), réglages « Récit »
        alt Récit en texte simple (cran petit, moyen, ou grand sans proposition, V4-17)
            M->>IA: appel 2 : la narration (solo_turn), sans outil ni schéma
            IA-->>M: le texte au fil de l'eau (V4-18)
            M-->>N: des lignes « morceau », montrées sous les yeux
            Note over M: le texte entier est journalisé une fois, jamais relu comme une donnée
        else Texte du moteur reformulé (cran reformulé, V4-317)
            M->>IA: appel 2 : la reformulation (solo_rephrase) du texte déjà à l'écran
            IA-->>M: le texte récrit, journalisé seulement si le garde l'accepte
        else Ancien récit (cran grand, l'IA propose encore)
            M->>IA: appel 2 : la narration (solo_turn)
            IA-->>M: récit + propositions structurées
            opt Sortie refusée par la validation
                M->>IA: appel 3 : seconde tentative
            end
        end
        M->>DB: événement de récit, ai_usage_log
        R-->>N: 2e ligne : le récit (ou la raison de son absence)
    end
    N->>R: GET /fil et GET /sheet (relecture après le récit)
```

À retenir :

- **Le moteur décide avant que l'IA parle** (règle 8) : l'ordre est sain. Le problème est la longueur de la chaîne, pas sa direction.
- **Jusqu'à trois appels d'IA en série** dans une même requête, chacun avec un délai de 45 s (`DELAI_PAR_DEFAUT_MS`). Depuis V3.2-273 (ADR 0146), le résultat mécanique s'affiche **avant** la narration : seule la seconde ligne attend le modèle. Le récit en texte simple s'écrit sous les yeux (V4-18) : ses morceaux partent entre les deux lignes, et en local c'est le silence (30 s), non la durée, qui l'arrête. L'ancien récit structuré, validé d'un bloc par Zod (règle 9), ne se diffuse pas. Les routes qui attendent un modèle déclarent `maxDuration = 300`. Même forme pour `POST .../encaisser` (dé annoncé à la main) ; le jet de la fiche passe toujours par `narrer: false` puis `.../raconter`.
- **Les étapes d'après-tour sont en série**, alors que plusieurs sont indépendantes les unes des autres.
- **Mesuré (V3.2-246, `historique/cablage-mesures.md` §8)**, sans IA : un tour libre fait 10 s et 131 requêtes. **Le contexte du personnage y est calculé deux fois** (`executeIntent` 47 requêtes, puis `applyResolvedTurn` 29), soit 76 requêtes et près de 5 s ; un repos long le refait une troisième fois (+49), et la pose d'un jet coûte 77 requêtes à elle seule. Les dix étapes d'après-tour pèsent 2,4 s (150 à 400 ms chacune). La scène relue « jusqu'à quatre fois » pèse peu : ces relectures ne partent que si quelque chose a changé.

## 5. Ce qui tourne en fond

Ce qui consomme sans geste de la personne. C'est ici que se jouent les quotas (`QUOTAS.md`, Q2 et Q3).

| Écran | Mécanisme | Quoi | Rythme | S'arrête onglet caché ? |
|---|---|---|---|---|
| Solo | plus rien (V3.2-245) | `GET /fil?apres=`, `GET /sheet` et, onglet Changements ouvert, `GET /consequences` ne partent qu'à l'ouverture, après un geste et au retour sur l'onglet | au geste | sans objet |
| Jeu à distance | temps réel (`useTableADistance`) | un canal par écran, relecture du fil regroupée sur 300 ms | au signal | oui |
| Monde (MJ et joueurs) | temps réel | chat, messages non lus, dés, combat, sauvegardes | au signal | sans objet |
| Écran de bataille du MJ (≥ 1 024 px, V4-158) | signaux existants (`useCombatTempsReel`, `cle` du plan) | `GET /zones` (le plan et l'onglet Zones et effets, une seule lecture), `GET /fil?apres=` (onglet Journal ouvert), la liste des règles du monde (onglet Règles, à sa première ouverture) ; aucun sondage | au signal | sans objet |
| Écran de combat d'une joueuse (V4-163) | signal existant (`useCombatJoueur`, un canal `combats` pour TOUTE la coquille joueuse, partagé par le fournisseur du layout : la page Personnage n'en ouvre plus) | la vue filtrée relue au signal ; `GET /zones` (au signal, plan visible), `GET /fil?apres=` (historique ouvert : en plus, un appel par signal du combat), la fiche du volet (2 lectures au montage : à son tour, ou à l'ouverture de « Ma fiche »), les règles (onglet ouvert) ; la fenêtre « C'est ton tour » et la pastille de la barre ne lisent que la vue partagée ; aucun sondage | au signal | sans objet |
| Vue « Bataille » du jeu à distance (V4-165), MJ et joueuses | signaux existants : le canal `distance:` (`session_events`, `roll_requests`) et ceux du combat ; rien de neuf | le fil de l'onglet « Fil » mêle la vue du jeu à distance déjà en mémoire (messages, demandes) et `GET /fil?apres=` du combat (onglet « Fil » ouvert, masqué sous « Récit » : aucune lecture) ; au chargement de la page du MJ, seulement s'il y a un combat actif : l'outil Initiative (`loadInitiativeScreen`), sinon une lecture du combat actif ; les secrets (« Pour : ») sont retirés par la RLS de `session_events` avant d'arriver ; aucun sondage | au signal | sans objet |

Un écran solo ouvert et laissé sans y toucher n'appelle plus rien (V3.2-245). Avant V3.2-243, il faisait **30 appels par minute**, soit 1 800 par heure de jeu, et un onglet oublié 43 200 appels par jour ; le quota Vercel est de 1 000 000 d'appels par mois. Un geste coûte désormais la lecture de ce qu'il touche : le fil (sa fin seulement, V3.2-244) et la fiche.

## 6. Les nœuds et les goulets

Classés du plus rentable au plus engageant. « Constat » = ce que le code montre ; « piste » = une correction possible, pas une décision.

| # | Goulet | Constat | Piste |
|---|---|---|---|
| G1 | **Les sondages du solo ne s'arrêtent jamais** | Aucun des trois `setInterval` de `components/solo/` ne regarde `document.visibilityState`, contrairement à la règle Q2 de `QUOTAS.md` (le jeu à distance, lui, le fait). | Suspendre les trois sondages quand l'onglet est caché, relire une fois au retour. |
| G2 | **Le solo sonde alors que rien ne change sans la personne** (réglé par V3.2-245) | En solo, tout changement vient d'un geste de la personne qui joue, et chaque geste relit déjà la fiche et le fil (`apresGeste`). Le sondage date de l'époque où les deux colonnes ne se parlaient pas ; `SoloContexte` les relie depuis. | Fait : plus de sondage. Le tour des PNJ part dans la requête du tour ; un jet suspendu se reprend depuis le bandeau de réaction, qui signale son geste (`lib/ui/signalGeste.ts`). Inventaire dans le ticket V3.2-245. |
| G3 | **`/fil` relit toute la partie** (réglé par V3.2-244, et V4-374 pour l'ouverture) | `listSessionEvents` n'a ni borne ni curseur : chaque tick transporte tout le fil, qui grandit à chaque tour (sortie réseau Supabase, 5 Go par mois). | Fait : `?apres=` repart du début du tour qui contient le dernier `seq` connu (`buildFilApres`) ; annuler un tour, répondre à une offre, raconter l'ouverture et revenir de la mort relisent tout. |
| G4 | **`/sheet` recalcule tout** (réglé par V3.2-245 pour le sondage) | Chaque tick refait l'assemblage du ruleset et la fiche dérivée : c'est le temps CPU Vercel (4 h par mois). | Fait par G2 : `/sheet` ne part plus qu'après un geste. Chaque lecture recalcule encore tout : 45 requêtes, 2,9 s (mesuré par V3.2-246). |
| G5 | **L'ouverture du solo est une longue série** | Mesuré (V3.2-246) : 24 vagues côté page, ≈ 60 en tout ; le ruleset et la fiche assemblés **trois fois** (page 47 requêtes, `/sheet` 45, `resolved-ruleset` 30), soit 61 % des ≈ 196 requêtes d'une ouverture. Le fil (4) pèse peu. | Mesurer (`CABLAGE.md` §2), puis : lectures de tête ensemble, fiche et fil initiaux portés par la page (C1), contexte du personnage calculé une fois. |
| G6 | **Le tour est une seule longue requête** | Mesuré (V3.2-246), sans IA : 10 s et 131 requêtes pour un tour libre, dont le contexte du personnage calculé deux fois (76 requêtes) ; étapes d'après-tour 2,4 s en série (regroupées par V3.2-276 : `apresTour.ts`, trois phases, une seule relecture de la scène) ; la scène relue pèse peu. Jusqu'à trois appels d'IA à 45 s ; le résultat s'affiche désormais avant le récit (V3.2-273, ADR 0146). | Chronométré (V3.2-246) ; étapes regroupées (V3.2-276) ; réponse en deux temps faite (V3.2-273, ADR 0146). |
| G7 | **Deux vérifications de session par appel** | `proxy.ts` puis la route. Choix de sécurité écrit (C7). | Ne pas y toucher ; c'est une raison de plus de réduire le nombre d'appels. |
| G8 | **Les déploiements d'aperçu** | Chaque poussée sur une branche construit un aperçu Vercel (100 par jour, un à la fois) ; plusieurs fils Claude poussent en parallèle. | Ne construire que `master`, ou ignorer les branches `claude/*` (réglage Vercel, à vérifier dans sa documentation). |
