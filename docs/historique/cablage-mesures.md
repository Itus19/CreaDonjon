# Câblage : les mesures et le recâblage d'octobre

Déplacé de `docs/CABLAGE.md` (§3 et §7) le 5 décembre 2026 (V3.2-148, audit des jetons). Les règles qui en découlent restent dans `CABLAGE.md` §4.

### 3. Les mesures « avant » (11 octobre)

Banc d'essai, mode développement, médiane de 3 passages. Les fiches des PJ sont remplies (Guerrière 1, Clerc 1).

| Écran | Requêtes à la base (dont middleware) | Auth | Vagues | Chargements après affichage | Écran stable |
|---|---|---|---|---|---|
| MJ, accueil du monde `/m/[monde]` | 68 (4) | 7 | 28 | 3 | 6,7 s |
| MJ, fiche du wiki (faction) | 42 (6) | 9 | 14 | 3 | 3,3 s |
| **MJ, fiche de personnage** | **581 (47)** | **53** | **123** | **44** | **23,6 s** |
| MJ, page Initiative | 54 (4) | 7 | 14 | 3 | 5,1 s |
| MJ, fenêtre Initiative (`/api/…/mj/initiative/window`) | 34 (1) | 2 | 10 | — | 3,4 s |
| MJ, fenêtre fiche PJ (`/api/…/entities/…/window`, coquille seule) | 18 (1) | 2 | 5 | — | 0,9 s |
| Joueuse, accueil | 33 (6) | 11 | 11 | 5 | 3,1 s |
| **Joueuse, sa fiche** `/joueur` | **279 (22)** | 30 | **77** | **21** | **16,5 s** |
| **Joueuse, fiche du wiki de son PJ** | **334 (33)** | 40 | **65** | **31** | **12,8 s** |

**Après la correction 1 (§7), le 11 octobre** : les puces, les blocs de règles et le ruleset résolu passent par un chargeur par lots (`lib/chargement/chargeurParLots.ts`). Ils partent en une requête par écran, et ne sont plus redemandés tant que la réponse est fraîche.

| Écran | Requêtes à la base | Vagues | Chargements après affichage | Écran stable |
|---|---|---|---|---|
| MJ, fiche de personnage | 581 → **244** | 123 → **88** | 44 → **11** | 23,6 s → 21,4 s |
| Joueuse, sa fiche | 279 → **204** | 77 → **68** | 21 → **13** | 16,5 s → 15,6 s |
| Joueuse, fiche du wiki de son PJ | 334 → **189** | 65 → **48** | 31 → **12** | 12,8 s → 10,1 s |

Le temps ne baisse presque pas, et la mesure dit pourquoi. Ce qui reste, ce sont trois routes serveur lentes, appelées l'une après l'autre : `sheet` (≈ 6 s), `resolved-ruleset` (≈ 5 s) et `rule-entries` (≈ 4 s). C'est la correction 2.

**Après la correction 2 (§7), le 11 octobre** : `assembleResolvedRuleset` lance ensemble ses quatre lectures qui ne dépendent que du premier lot : catalogue d'armes, traits d'espèce, noms des aptitudes et maîtrises, blocs des aptitudes. `resolveCharacterActionContext` en fait autant pour la fiche, ses blocs et la campagne, puis pour le ruleset et l'équipement. La sortie a été comparée octet par octet sur six sélections (2014 et 2024, multiclassage compris), et un test fige l'ordre des choix restants.

| Écran ou route | Vagues | Écran stable (ou temps de la route) |
|---|---|---|
| Route `sheet` | 26 → **15** | ≈ 5,3 s → **3,6 s** |
| Route `resolved-ruleset` | 18 → **11** | ≈ 4,4 s → **3,2 s** |
| MJ, fiche de personnage | 123 → 88 → **55** | 23,6 s → 21,4 s → **15,5 s** |
| Joueuse, sa fiche | 77 → 68 → **45** | 16,5 s → 15,6 s → **11,4 s** |
| Joueuse, fiche du wiki de son PJ | 65 → 48 → **42** | 12,8 s → 10,1 s → **9,1 s** |
| MJ, accueil du monde | 28 → **19** | 6,7 s → **5,6 s** |

Ce qui reste visible dans les chiffres :
- *Fait le 11 octobre* : `rulesets` était lu 5 fois par appel de route, car `React.cache()` ne joue pas dans une route `/api`. `walkRulesetChain` garde maintenant sa mémoire sur le client Supabase de la requête : `sheet` passe de 42 à 38 requêtes. Le gain est faible sur le Banc d'essai, dont la chaîne n'a qu'un maillon ; il grandit avec un ruleset variante.
- La fiche calcule encore le ruleset deux fois, une fois par la route `sheet` et une fois par `resolved-ruleset`. Les deux partent en parallèle : ce n'est plus le chemin critique, mais c'est une charge serveur en double. Les réunir relève de C1 (correction 1, seconde partie).

**Après la correction 2 bis (§7), le 11 octobre** : la chronologie exacte de la fiche a montré un chemin critique qu'aucun tableau ne montrait. La fiche lançait trois GET `/sheet` identiques au même instant (double montage du mode strict, plusieurs instances). Le serveur les traitait à la file, et le troisième finissait 8 s après le premier. Les demandes simultanées partagent maintenant la même attente.

| Écran | Requêtes à la base | Vagues | Écran stable |
|---|---|---|---|
| MJ, fiche de personnage | 581 → 244 → **160** | 123 → 55 → **30** | 23,6 s → 15,5 s → **7,4 s** |
| Joueuse, sa fiche | 279 → 204 → **161** | 77 → 45 → **29** | 16,5 s → 11,4 s → **≈ 7,8 s** (chronologie) |

**Leçon de méthode** : compter les requêtes ne suffit pas. Il faut aussi relever la **chronologie** d'un écran (qui part quand, qui finit quand) pour voir ce qui fixe vraiment la fin de l'affichage.

**Après les corrections 3 et 4 (§7), le 11 octobre** :
- **Accueil du MJ** : il appelait l'assemblage complet du ruleset pour chaque PJ (catalogue d'armes, traits, aptitudes, choix), seulement pour afficher « Humain — Guerrier 1 ». Il lit maintenant les seuls noms (`resolveEntryNames`), une lecture par ruleset pour tous ses PJ. Libellés comparés sur les 8 PJ des 6 mondes : identiques.
- **Fond commun** : l'historique des jets et les stations de radio ne s'affichent que dans leurs volets. Ils se chargent à la première ouverture, avec les états chargement et erreur de la charte. Les messages non lus restent chargés tout de suite, car leur pastille est visible.

| Écran | Requêtes à la base | Chargements après affichage | Écran stable |
|---|---|---|---|
| MJ, accueil du monde | 68 → **30** | 3 → **1** | 6,7 s → **3,4 s** |
| MJ, fiche du wiki | 40 → **32** | 3 → **1** | 3,3 s → 3,2 s |
| MJ, page Initiative | 54 → **46** | 3 → **1** | 5,1 s |
| Joueuse, accueil | 33 → **24** | 5 → **3** | 3,1 s → 2,9 s |
| MJ, fiche de personnage | 160 → **144** | 9 → **7** | 7,4 s → 7,7 s (écart de mesure) |

Chaque page affichée fait deux appels `/api` de moins : c'est aussi du quota épargné (`docs/QUOTAS.md`, Q1).

**Après les corrections 5 et 6 (§7), le 11 octobre** :
- **Les listes de règles ne transportent plus le texte SRD.** `listRulesetEntries` lisait `source_raw` en entier pour toutes les entrées : 2,45 Mo pour le ruleset 2024. Les quatre lecteurs n'en gardaient que le nom, la classe ou l'espèce parente, ou les caractéristiques d'un monstre. La base n'envoie plus que ces champs (`source_raw->name`…), et seulement pour le type demandé. Les sorties ont été comparées octet par octet sur 26 cas (monstres et états dans les deux éditions et les deux langues, armes, liste des règles de chaque monde).

  | Lecture | Avant | Après |
  |---|---|---|
  | Liste de toutes les règles | 2,45 Mo | 302 ko |
  | Monstres (Initiative, Rencontres) | 2,45 Mo | 63 ko |
  | États (Initiative) | 2,45 Mo | 2 ko |
  | Catalogue d'armes (chaque calcul de fiche avec maîtrise d'armes, deux fois par affichage) | 2,45 Mo | 5 ko |

- **Fenêtre Initiative** : les PJ sont lus en un lot, en même temps que le combat actif (C4).
- **Badge « Prochaine session » de la joueuse** : ses données arrivent avec le layout joueur (C1), au lieu de deux appels `/api` sur chaque page joueuse.
- **Pastilles du Calendrier réel (V3.1-190)** : le nombre de demandes sans réponse (layout joueur) et le nombre de demandes « à fixer » (layout MJ) arrivent avec le layout, en quatre lectures légères quel que soit le nombre de demandes (`countUnansweredRequests`, `countRequestsReadyToFix`). L'outil MJ lit tout son écran en un appel (`requests/open`, réponses du MJ comprises : l'appel `availability` en lecture a disparu).

| Écran | Requêtes à la base | Chargements après affichage | Écran stable |
|---|---|---|---|
| MJ, fenêtre Initiative | 34 → **15** | — | 3,6 s → **1,6 s** |
| MJ, page Initiative | 46 → **28** | 1 | 5,1 s → **3,0 s** |
| MJ, fiche de personnage | 144 → **126** | 7 | 7,4 s → **5,4 s** |
| Joueuse, accueil | 24 → **16** | 3 → **1** | 2,9 s → 2,8 s |
| Joueuse, sa fiche | 144 → **118** | 10 → **8** | 7,8 s → **6,2 s** |

**Après les corrections 7 et 8 (§7), le 11 octobre** :
- **Messages non lus** : le compte arrive avec le layout du monde (`countUnreadChatMessages`, partagé avec la route). Plus aucun appel `/api` après l'affichage sur les accueils.
- **La fiche avec la page (C1, ADR 0056)** : la page lance le calcul de la fiche sans l'attendre et le passe en promesse ; la fiche l'adopte à la place de `/sheet` et `/resolved-ruleset`. Ces deux appels ont disparu sur les pages qui affichent une fiche par `EditEntityForm` (le Wiki joueur n’en fait plus partie depuis le 9 novembre : il n’édite plus, l’édition vit dans l’onglet Édition).

| Écran | Fin des chargements (chronologie) |
|---|---|
| MJ, fiche de personnage | 5,4 s → **4,4 s** |
| Joueuse, fiche du wiki de son PJ | 6,1 s → **4,8 s** |

Ce qui finit en dernier maintenant : la liste de toutes les règles (`/rule-entries`, ≈ 2,5 s, une fois par onglet), puis la seconde vague de puces et de blocs de règles, qui attend le ruleset résolu pour connaître ses clés.

**Le 12 octobre, deux décisions mesurées** :
- **La liste de toutes les règles** (`/rule-entries`) part dès l'arrivée du formulaire de la fiche (`prechargerReglesDuMonde`), au lieu d'attendre l'en-tête de la fiche jouable, chargé à part. En développement, aucun gain visible : la demande y attend une connexion libre, occupée par le chargement du code. Elle ne coûte aucune requête de plus, et cette liste n'est chargée qu'une fois par onglet en usage réel.
- **Les puces de la seconde vague ne partent pas avec la page.** Leurs clés ne se connaissent qu'avec le ruleset résolu : le serveur ne pourrait les préparer qu'après lui, presque au moment où la fiche les demande. Le gain serait d'environ 0,5 s, hors du chemin critique (la seconde vague finit vers 4,4 s, la liste des règles vers 5,0 s). Écarté pour sa complexité.

**Bilan, le 12 octobre (mesure « après » de V3.1-62)** : même protocole, un seul passage du pilote (`docs/QUOTAS.md`, T3), médiane de 3 essais. Avant = première mesure du 11 octobre (tableau du haut).

| Écran | Requêtes à la base | Vagues | Chargements après affichage | Écran stable |
|---|---|---|---|---|
| MJ, accueil du monde | 68 → **25** | 28 → **8** | 3 → **0** | 6,7 s → **4,0 s** |
| MJ, fiche du wiki (faction) | 42 → **29** | 14 → **11** | 3 → **0** | 3,3 s → 3,5 s |
| **MJ, fiche de personnage** | 581 → **143** | 123 → **30** | 44 → **5** | 23,6 s → **7,5 s** |
| MJ, page Initiative | 54 → **23** | 14 → **7** | 3 → **0** | 5,1 s → **2,8 s** |
| MJ, fenêtre Initiative (route) | 34 → **15** | 10 → **8** | — | 3,4 s → **1,4 s** |
| MJ, fenêtre fiche PJ (route) | 18 → 18 | 5 → 5 | — | 0,9 s → 0,9 s |
| Joueuse, accueil | 33 → **13** | 11 → **7** | 5 → **0** | 3,1 s → 3,1 s |
| **Joueuse, sa fiche** | 279 → **115** | 77 → **28** | 21 → **7** | 16,5 s → **6,7 s** |
| **Joueuse, fiche du wiki de son PJ** | 334 → **132** | 65 → **30** | 31 → **5** | 12,8 s → **7,0 s** |

« Écran stable » attend une seconde de calme réseau : il compte large. La chronologie de la fiche du MJ finit vers 4,4 s (puces) et 5 s (liste des règles, une fois par onglet). Les chargements après affichage qui restent sur une fiche : deux lots de puces, un lot de blocs de règles, la liste des règles ; ils attendent le ruleset résolu pour connaître leurs clés (décision du 12 octobre ci-dessus).

**Étape 3, le 18 octobre (après la refonte de la coquille, V3.1-20 à 36)** : même protocole, un passage avant et un après. Le pilote couvre désormais l'accueil général, l'outil Table (page et fenêtre) et la page « Prochaine session » de la joueuse. Les écrans déjà mesurés le 12 octobre n'ont pas reculé (fiche du MJ : 143 → 111 requêtes, 30 → 27 vagues).

| Écran | Requêtes à la base | Vagues | Chargements après affichage | Écran stable |
|---|---|---|---|---|
| Joueuse, sa fiche `/joueur` | 119 → **98** | 36 → **25** | 8 → **3** | 6,7 s → **5,0 s** |
| Joueuse, prochaine session | 32 → **18** | 17 → **7** | 4 → **0** | 4,4 s → **2,6 s** |
| MJ, page Table | 78 → 78 | 33 → **24** | 1 → 1 | 6,7 s → **5,6 s** |
| MJ, fenêtre Table (route) | 65 → 65 | 29 → **21** | — | 4,3 s → **3,1 s** |
| Accueil général (MJ ou joueuse) | 24 → 24 | 16 → **13** | 0 → 0 | 3,3 s → **2,9 s** |
| Joueuse, fiche du wiki de son PJ | 135 → **126** | 32 → 34 | 4 → **3** | 5,3 s → 5,2 s |

Ce qui avait reculé avec la refonte : la fiche de `/joueur` (refaite au V3.1-32) chargeait de nouveau ses blocs, `/sheet` et `/resolved-ruleset` après l'affichage ; elle les reçoit maintenant avec la page (ADR 0056), pour la campagne que la fiche demande. La Table (V3.1-34) résolvait ses PJ l'un après l'autre.

Les routes les plus lentes, en temps serveur moyen (mesure avant) :

| Route | Temps moyen | Appels par fiche de personnage |
|---|---|---|
| `GET /api/entities/[id]/sheet` | 6,7 s | 3 |
| `POST /api/worlds/[monde]/resolved-ruleset` | 5,6 s | 6 |
| `GET /api/worlds/[monde]/rule-entries` | 4,5 s | 1 |
| `POST /api/worlds/[monde]/reference-chips` | 1,1 s | 26 |
| `POST /api/worlds/[monde]/rule-entry-blocks` | 1,0 s | 5 |


### 7. Le recâblage (V3.1-62, étape 3)

Dans l'ordre des gains mesurés, une correction par commit, sans changer aucun comportement, avec une mesure après chacune :

1. **La fiche de personnage** : C2, puis C1. *C2 fait le 11 octobre (chargeur par lots) : 44 → 11 chargements après affichage, 581 → 244 requêtes. C1 fait le 11 octobre (ADR 0056) : `/sheet` et `/resolved-ruleset` partent avec la page.*
   - Un seul chargement du ruleset résolu par fiche, partagé par tous les blocs.
   - Les puces de référence d'une fiche demandées en une requête.
   - Les blocs de règles en un lot.
   - Cible : moins de 10 chargements après affichage, moins de 100 requêtes.
2. **La route `sheet`** (6,7 s) : trouver où partent ses vagues (`resolveCharacterActionContext`, `assembleResolvedRuleset`) et les mettre en parallèle (C3). *Fait le 11 octobre : 26 → 15 vagues pour `sheet`, 18 → 11 pour `resolved-ruleset`. Reste la chaîne de rulesets relue dans les routes `/api`.*
3. **Le fond commun** : dés, radio, messages non lus et calendrier arrivent avec le layout (C1). *Dés et radio chargés à la première ouverture de leur volet le 11 octobre ; messages non lus avec le layout le 12 octobre ; page « Prochaine session » et devoir de journal de la joueuse avec la page le 18 octobre.*
4. **L'accueil du MJ** : les layouts en parallèle (C3). *Fait le 11 octobre autrement : le vrai coût était l'assemblage complet du ruleset par PJ, remplacé par la lecture des noms seuls (68 → 30 requêtes).*
5. **La fenêtre Initiative** : `ruleset_entries` en un lot (C4). *Fait le 11 octobre : listes réduites aux champs utiles, PJ en un lot (34 → 15 requêtes, 3,6 s → 1,6 s).*
6. **Les `router.refresh()`** remplacés un par un par des mises à jour ciblées (C5). *Fait le 12 octobre : 20 appels réels → 14, les restants justifiés au §6.*
7. **La coquille refaite** (V3.1-20 à 36), mesurée le 18 octobre (§3) : fiche de `/joueur` avec la page (C1, ADR 0056), PJ de la Table ensemble (C3), cartes de l'accueil général en parallèle (C3). *Fait le 18 octobre.* Reste, jugé hors du chemin critique : la liste des règles demandée par la Table pour ses états.


### 8. L'ouverture du solo et le tour, étape par étape (V3.2-246, 7 décembre)

Mesuré avant toute correction, après V3.2-245 (plus aucun sondage). Mode développement, serveur dans le cloud (conteneur Claude), base Supabase hébergée : **≈ 140 ms par aller-retour**, ce qui gonfle les temps ; on compare surtout les **nombres**. Partie « test claude » (copie d'Anteau), Elisawen, guerrière gnome de niveau 1, dans une rue de Chipletown. Outils : `lib/mesure/chrono.ts` (une ligne par étape), `scripts/analyse-mesure.ts`, pilote `MESURE_ECRANS=solo`.

**L'ouverture de `/joueur/solo`** (chauffe puis 3 passages).

| Mesure | Passage 1 | Passage 2 | Passage 3 |
|---|---|---|---|
| Premier octet (TTFB) | 1,2 s | 1,7 s | 1,3 s |
| Page côté serveur | 5,1 s | 8,8 s | 7,8 s |
| Écran stable | 12,8 s | 28,5 s | 14,5 s |
| Requêtes à la base (dont middleware), en tout | 261 (13) | 261 (13) | 261 (13) |
| Vagues | 60 | 59 | 57 |
| Chargements après affichage (mode strict : doublés) | 12 | 12 | 12 |

La page elle-même (94 requêtes, 24 vagues) :

| Étape de la page | Requêtes | Temps |
|---|---|---|
| Monde, compte, partie, personnage | 17 | 0,5 à 0,7 s |
| **Barre d'intention (contexte du personnage)** | **47** | **2,7 à 3,0 s** |
| Lecteur, scène, wiki, quêtes, règles non jouables, réglages | 30 | 1,8 à 5,1 s |

Les chargements après affichage, chacun appelé seul (une fois ; le mode strict de React les double en développement) :

| Route | Requêtes | Vagues | Temps |
|---|---|---|---|
| **`GET /api/entities/:id/sheet`** | **45** | 15 | **2,9 s** |
| **`POST /api/worlds/:monde/resolved-ruleset`** | **30** | 13 | **2,4 s** |
| `POST …/rule-entry-blocks` | 8 | 7 | 1,2 s |
| `POST …/reference-chips` | 6 | 6 | 1,1 s |
| `GET …/blocks` | 6 | 4 | 0,7 s |
| `GET /api/campaigns/:id/fil` | 4 | 3 | 0,6 s |
| `GET /api/compte/ia` | 3 | 3 | 0,6 s |

En production (sans double montage), une ouverture ferait environ **196 requêtes**, dont **≈ 120 (61 %) assemblent le même ruleset et la même fiche trois fois** : la page (47), `/sheet` (45), `resolved-ruleset` (30). Les lectures de tête, elles, sont légères (17).

**Cinq tours types, sans IA** (le cloud ne joint pas LM Studio : le classement et la narration échouent tout de suite, la part de l'IA est donc nulle ici et se mesure en local, ci-dessous).

| Tour | Temps | Requêtes | Vagues | Ce qui pèse |
|---|---|---|---|---|
| Libre sans jet (« je regarde autour de moi ») | 10,4 s | 131 | 62 | `executeIntent` 3,3 s / 47 req. ; contexte du personnage refait par l'application 1,6 s / 29 ; dix étapes d'après-tour 2,4 s ; contexte de narration 1,0 s / 22 |
| Déplacement (« je marche vers le nord », rues) | 10,9 s | 135 | 66 | les mêmes ; vie du monde 1,2 s / 7 |
| Avec jet (Perception) : pose | 7,1 s | 86 | 39 | **pose de la demande 5,7 s / 77 req.** |
| Avec jet : encaissement | 9,3 s | 124 | 57 | résolution 7,4 s / 88, dont contexte du personnage 1,5 s / 34 ; contexte de narration 1,0 s / 22 |
| Sommeil (8 h, repos long) | 13,5 s | 180 | 88 | **repos long 3,9 s / 49 req.** (la fiche recalculée une troisième fois) |
| Combat | — | — | — | pas de cible dans la rue : mesuré en local |

Dans un tour libre, **le contexte du personnage (ruleset assemblé, fiche dérivée) est calculé deux fois** (`executeIntent`, puis `applyResolvedTurn`) : 76 des 131 requêtes et 4,8 des 10,4 s. Une troisième fois pour un repos, une fois de plus à la pose d'un jet. Les dix étapes d'après-tour coûtent chacune 150 à 400 ms, en série, pour 2 à 3 requêtes chacune. Ce que `FLUX.md` craignait (la scène relue jusqu'à quatre fois) pèse peu ici : ces relectures ne partent que si quelque chose a changé.

**En local, avec le modèle (LM Studio)**, relevé par l'essai de jeu local du même soir (fil « Planifier l'installateur et le jeu local », dix tours, base Supabase locale sous Docker, mode développement, gemma-4-e4b, contexte 8192, partie vierge ; chronométré de bout en bout, sans le journal par étape) :

| Tour | Temps | Ce qui pèse |
|---|---|---|
| Libre, déplacement, sommeil | ≈ 100 s | **deux délais d'IA de 45 s enchaînés** (classement `solo_classify`, puis narration `solo_turn`), tous deux dépassés : le tour finit en repli, sans récit |
| Menant à un jet | ≈ 49 s, puis 1 à 3 s pour le jet | le classement seul (45 s dépassés) |
| Attaque | 1,8 s | aucun appel d'IA avant le récit |
| Hors IA, moteur et base locale | 1 à 3 s | — |

Cause relevée sur la machine : la mémoire. Le serveur de LM Studio ne gardait que 3,1 des 6,3 Go du modèle ; 40 jetons demandés en direct prennent 12 à 19 s à 8192 de contexte, 47 s à 32 768, et 37 de ces 40 jetons partent en « réflexion ». **Avec un modèle local sur cette machine, l'IA fait plus de 90 % de la durée d'un tour**, et la base (avec la base en ligne, 10 s depuis le cloud) le reste.

**Ce que la mesure contredit dans la lecture de `FLUX.md`** : les lectures de tête de l'ouverture sont légères (17 requêtes) et ne valent pas un ticket ; la scène relue jusqu'à quatre fois pèse peu ; le vrai poids est le contexte du personnage, calculé deux à trois fois par geste, et, avec un modèle local, les deux appels d'IA en série.

**Après V3.2-274 (la fiche calculée une fois par geste), rejoué le 7 décembre au soir.** Mêmes conditions que ci-dessus (mode développement, serveur dans le cloud, base hébergée, partie « test claude », connexion au compte de l'auteur par lien à usage unique avec son accord), une chauffe puis un passage ; journal par étape, `analyse-mesure.ts <journal> -`. Le sommeil est rejoué une fois le délai de 16 h passé, pour que le repos long s'applique vraiment.

| Geste | Fiches calculées | Requêtes avant → après | Temps avant → après | Ce qui a changé |
|---|---|---|---|---|
| Tour libre sans jet | 2 → 1 | 131 → **103** | 10,4 → 10,0 s | la fiche une fois dans `playTurn` (30 req.), `executeIntent` 47 → 17, l'application 29 → 0 |
| Pose d'un jet (Perception) | 2 → 1 | 86 → **51** | 7,1 → 4,8 s | pose de la demande 77 → 48 |
| Encaissement du jet | 2 → 1 | 124 → **98** | 9,3 → 9,2 s | l'application reprend la fiche de la résolution |
| Sommeil (repos long appliqué) | 3 → 1 | 180 → **117** | 13,5 → 11,4 s | repos long 49 → 19 |

Les temps bougent peu d'un passage à l'autre depuis le cloud (≈ 140 ms par aller-retour) : le gain sûr est dans les nombres, 26 à 63 requêtes de moins par geste. Un échange, un sort ou une attaque d'arme relisent la fiche avant l'application, comme avant : ils écrivent dans ce qu'elle dérive (le sac, un effet qui dure). Les tours des PNJ (`soloNpcTurns.ts`) et les jets d'arme (`rollWeaponAttack`) gardent leur propre lecture, hors du périmètre du ticket.
