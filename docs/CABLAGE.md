# Le câblage de CreaDonjon

**À quoi sert ce document.** Il dit **comment un écran va chercher ses données** : ce qui arrive avec la page, ce qui part après, en combien de vagues, et les règles qui gardent l'application rapide. Les règles C1 à C7 (§4) viennent de mesures (§3), pas d'impressions. La décision est l'ADR 0055.

**Quand le lire :** avant tout ticket qui crée ou modifie un écran, un hook de chargement (`use…` qui fait un `fetch`), une route `/api` lue par un écran, ou un `layout.tsx`. Le skill `deleguer` l'impose à Sonnet.

**Les réflexes, avant d'écrire un écran** (le détail et les raisons sont au §4) :

1. **Ce que l'écran affiche d'emblée arrive avec la page** : lu par le composant serveur et passé en props. Si le calcul est long, il part sans être attendu, en promesse (ADR 0056). Un `fetch` dans un `useEffect` au montage est un retour en arrière (C1).
2. **Une donnée demandée par plusieurs blocs passe par un chargeur partagé** : `lib/chargement/chargeurParLots.ts`, ou un fournisseur commun. Jamais une requête par bloc (C2).
3. **Côté serveur, les lectures indépendantes partent ensemble** (`Promise.all`), et une liste se lit en un lot (`.in("id", ids)`) (C3, C4).
4. **Après une écriture, on met à jour son coin d'écran** : état local, ou rechargement de la seule donnée touchée. `router.refresh()` seulement si tout l'écran change ; jamais juste après `router.push` (la page d'arrivée est déjà demandée fraîche) ; jamais `window.location.reload()` (C5).
5. **Un champ quitté sans modification n'écrit rien.** On compare aux dernières valeurs enregistrées avant d'appeler le serveur : chaque écriture évitée épargne aussi le recalcul de la page.
6. **Une promesse reçue du serveur passe par `Promise.resolve`** avant d'être enchaînée : React la reconstruit côté client en objet dont le `.then` ne renvoie rien.
7. **Un code qui ne tourne que dans le navigateur** (cache de module, chargeur) se garde de `typeof window === "undefined"` : côté serveur, ce cache serait partagé entre les utilisateurs.
8. **Aucun `catch` muet dans un chargement** : l'erreur est journalisée, et l'écran montre l'état d'erreur de la charte (C7).
9. **On mesure avant et après, pas à chaque essai** (§2 ; `docs/QUOTAS.md`, T3). Le cliquet `lib/cablage.test.ts` (§6) échoue si un chargement après affichage ou un `router.refresh()` s'ajoute.

---

## 1. Trois mots

- **Requête** : un aller-retour entre le serveur Next et la base Supabase. Depuis l'environnement cloud, chacun coûte environ 200 ms.
- **Vague** : un groupe de requêtes qui partent ensemble. Une requête qui attend la réponse d'une autre ouvre une nouvelle vague. **Le temps d'un écran suit à peu près le nombre de vagues multiplié par la latence** (constat de V2.1-20). Dix requêtes en une vague coûtent moins cher que trois en trois vagues.
- **Chargement après affichage** : un composant qui s'affiche vide, puis lance un `fetch` dans un `useEffect`. L'écran se remplit par morceaux, souvent en cascade.

**Rapidité et quotas vont ensemble.** Chaque appel `/api` évité est aussi un appel de fonction Vercel et des requêtes Supabase en moins (`docs/QUOTAS.md`, Q1). Une mesure coûte elle-même du quota : on mesure avant et après une correction, pas à chaque essai (T3).

## 2. Mesurer

Le protocole, à rejouer à l'identique avant et après chaque correction :

```bash
# 1. Le serveur, instrumenté (développement seulement, rien ne change en production)
CREADONJON_MESURE=1 npm run dev > /tmp/mesure/serveur.log 2>&1 &

# 2. Le pilote : Chromium, comptes du Banc d'essai, chaque écran chauffé puis mesuré 3 fois
node scripts/mesure-cablage.mjs /tmp/mesure/marqueurs.jsonl /tmp/mesure/navigateur.json

# 3. Le tableau des requêtes et des vagues, page par page
npx tsx scripts/analyse-mesure.ts /tmp/mesure/serveur.log /tmp/mesure/marqueurs.jsonl
```

- `lib/supabase/measuredFetch.ts` écrit une ligne `[mesure]` par requête Supabase du serveur : origine, départ, durée, chemin. La ligne ne contient jamais de jeton ni de clé.
- `src/core/mesure/vagues.ts` compte les vagues : la plus longue chaîne de requêtes dont chacune part après la fin de la précédente.
- `navigateur.json` donne le délai avant le premier octet (TTFB), le temps jusqu'à un écran stable, et la liste des chargements après affichage.
- **Le mode strict de React double les chargements en développement.** Il monte chaque composant deux fois, donc tout `fetch` lancé dans un `useEffect` part deux fois. Les « chargements après affichage » mesurés ici sont donc plus nombreux qu'en production, où ce double montage n'existe pas. On compare toujours développement avec développement.
- Il faut **comparer les nombres** (requêtes, vagues, chargements) plus que les millisecondes. Le mode développement et la distance entre le conteneur et Supabase gonflent les temps ; en production ils sont plus courts, mais la forme reste la même.

## 3. Les mesures « avant » (11 octobre)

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

## 4. Les règles

**C1. Les données initiales arrivent avec la page.** Ce dont l'écran a besoin pour son premier affichage est lu par le composant serveur (page ou layout) et passé en props. Pas de `fetch` dans un `useEffect` au montage. Un `fetch` client reste normal pour ce qui suit un geste : un clic, une recherche, un jet.

**C2. Une donnée partagée se charge une fois par écran.** Si plusieurs blocs ont besoin de la même chose (ruleset résolu, puces de référence, blocs de règles), un seul fournisseur la charge et la partage (contexte React, ou props depuis le serveur). Jamais une requête par bloc. Mesuré : la fiche de personnage demande 6 fois le ruleset résolu et lance 26 requêtes de puces.

**C3. Les lectures indépendantes partent ensemble.** Deux lectures dont aucune n'attend l'autre partent en même temps, avec `Promise.all`, dans les layouts comme dans les services. Mesuré : 28 vagues pour l'accueil du MJ.

**C4. Pas de requête par ligne.** Une liste se lit en un lot (`.in("id", ids)`), jamais un `getEntityById` par participant ou par entrée. Mesuré : la fenêtre Initiative lit `ruleset_entries` 20 fois.

**C5. Un changement met à jour son coin d'écran.** Après une écriture : mise à jour locale de l'état, ou `revalidatePath` ciblé. `router.refresh()` relance tout l'arbre serveur de la page, layouts compris ; il ne sert que lorsque tout l'écran dépend vraiment du changement. Jamais `window.location.reload()`.

**C6. Chaque zone a son propre « chargement en cours ».** Une zone lente a son `loading.tsx` ou son `<Suspense>`, avec l'état de chargement de la charte (`docs/CHARTE-UI.md`). Elle ne bloque pas tout l'écran. Pendant le chargement, jamais de valeur provisoire fausse (« PV 0/0 ») ni de clé technique.

**C7. La sécurité ne s'échange pas contre de la vitesse.** Une donnée chargée avec la page passe le même filtrage serveur qu'avant (règle absolue 5). La double vérification de session, dans le middleware puis dans la route, coûte un aller-retour par appel. C'est un choix de sécurité documenté (`lib/supabase/middleware.ts`) : on n'y touche pas sans décision écrite de l'auteur. Un hook de chargement n'a jamais de `catch` silencieux.

## 5. La carte des écrans

Ce qui se charge, quand et où. Une carte à mettre à jour à chaque recâblage.

**Fond commun de toutes les pages du monde.** *Au 18 octobre* : rien ne part après l'affichage. Les jets de dés et la radio se chargent à la première ouverture de leur volet ; les messages non lus et la prochaine séance arrivent avec le layout. Côté joueuse, la page « Prochaine session » reçoit les demandes ouvertes, le tableau de celle affichée et les séances avec elle (`chargerProchaineSession`, V3.1-190 : `getSchedulingBoard`) ; choisir une autre demande relit `requests/open?requestId=`, et la coquille joueuse reçoit le devoir de journal avec son layout, dans la même vague que la prochaine séance (V3.1-150 : il vit sous « Édition » ; le calendrier ne se lit que si un devoir existe). La page d'un devoir, dans l'onglet Édition, lit son bandeau avec la fiche, et seulement pour une page du Livre.

**Jeu à distance** (`/joueur/distance` et `/mj/distance`, ADR 0103) : le fil, les demandes de jet, les joueurs et le dernier lu arrivent avec la page (`loadRemoteTable`, deux vagues). Ensuite, rien ne sonde : un canal temps réel par écran (`session_events` et `roll_requests`, filtrés sur la session) déclenche une relecture de `/distance/fil`, regroupée sur 300 ms. Revenir sur l'onglet relit aussi le fil une fois. La fiche du joueur (`FicheJouableSolo`, `sonder={false}`) se lit une fois, sans le sondage de 4 s du solo. L'onglet « MJ, en privé » est le `ChatPanel` habituel (son propre canal).

**Outil Table du MJ** (page `/mj/table` et fenêtre) : tout arrive avec la page ou la route ; les PJ se résolvent ensemble (`getTableParty`). Reste la liste des règles du monde, demandée par la rangée chiffrée pour relier les états à leur règle (un appel par onglet, hors du chemin critique).

**Fiche de personnage** (MJ `/m/[monde]/f/[pj]`, joueuse `/joueur` et `/joueur/fiche/[pj]`) :
- avec la page : la coquille et les blocs ;
- après l'affichage, en cascade :
  - `resolved-ruleset` ×6 ;
  - `sheet` ×3 ;
  - `reference-chips` ×26 ;
  - `rule-entry-blocks` ×5 ;
  - `rule-entries` ×1.

Chaque appel refait la session, le monde et la chaîne de rulesets : d'où `ruleset_entries` ×176, `worlds` ×88 et `rulesets` ×76 pour un seul affichage. → C2 d'abord, puis C1.

**Administration** (`/admin`, superadmin, V3.1-87) : comptes, liens d'invitation, identité et nombre de titres arrivent avec la page, en une vague (C1, C3) ; rien ne part au montage. Les gestes relisent une liste seulement quand le résultat n'est pas connu d'avance (suppression d'un compte, mot de passe d'un lien). Les noms de monde et de campagne des liens se lisent encore un lien après l'autre (`listAllInvitesForAdmin`, N+1 assumé : quelques liens).

**Accueil du MJ** (`/m/[monde]`) : tout arrive avec la page, mais en 28 vagues, avec `ruleset_entries` ×18. → C3.

**Fenêtres d'outil du MJ** : la coquille est chargée par `/api/worlds/[monde]/mj/[outil]/window` après l'ouverture. Initiative : 34 requêtes en 10 vagues, `ruleset_entries` ×20. → C4.

## 6. Le cliquet

`lib/cablage.test.ts` compte, dans `components/`, `app/` et `src/` :

| Motif | Plafond au 11 octobre | Au 12 octobre | Au 17 octobre | Au 18 octobre | Au 24 octobre |
|---|---|---|---|---|---|
| Fichiers qui chargent après affichage (`useEffect` et `fetch(` dans le même fichier) | 59 | 59 | **60** | **59** | **57** |
| `router.refresh()` | 37 | **14** | 14 | 14 | 14 |
| `window.location.reload()` | 2 | 2 | 2 | 2 | 2 |

Le 24 octobre (57) : l'outil Initiative (V3.1-38) ne charge plus rien lui-même, ses appels vivent dans `lib/ui/initiativeApi.ts` ; il se relit sur le signal temps réel de `combats`. Le plafond est à 57 dans le test ; la cellule du 18 octobre (59) ne tenait pas compte des retraits de V3.1-80 et 87.

Depuis le 12 octobre, le cliquet ne compte plus les lignes de commentaire : 17 des 37 `router.refresh()` n'étaient que des mentions dans des explications.

**Les 14 `router.refresh()` qui restent, et pourquoi** (C5 : tout l'écran dépend du changement) :
- **Fiche d'entité** (`EditEntityForm`, 3) : après l'assistant de création (tous les blocs changent), après un changement de l'en-tête (nom et type dans l'arborescence et le titre de fenêtre ; bloc `map` créé par le serveur pour une carte), après le choix PJ/PNJ. *Le 12 octobre : quitter un champ sans l'avoir modifié n'écrit plus rien et ne recharge plus rien ; passer en PJ ou PNJ recharge une fois au lieu de deux.* Depuis ADR 0056, chacun relance aussi le calcul de la fiche : à cibler en premier si l'édition de l'en-tête paraît lente.
- **Ruleset du monde** (`RulesetSelector`, 4) : changer de ruleset ou importer des règles change tout ce qui s'affiche.
- **Règle maison modifiée** (`RuleEntryView`, 1) : la page de la règle est rendue par le serveur.
- **Restauration d'une version** (`EntityHistoryPanel`, 1) : toute la fiche change.
- **Mots de passe** (`InvitePasswordGate`, `SharePasswordGate`, 2) : le cookie posé ouvre la page, que le serveur doit rendre à nouveau.
- **Liens de partage** (`PublicationPanel`, 1), **scène et croquis du mode solo** (`SoloScreen`, `ColonneMonde`, 2) : rendus par le serveur.

*Retirés le 12 octobre* : les cinq formulaires de règle maison et la suppression d'une règle enchaînaient `router.push` et `router.refresh()`. La page d'arrivée est dynamique : la navigation la demande déjà fraîche au serveur. La suppression vide aussi la liste latérale des règles, gardée dans un cache du navigateur que `router.refresh()` ne touchait pas : la règle supprimée y restait affichée.

**Le 60ᵉ fichier, et pourquoi** (V3.1-32) : `components/blocks/NomDeRegle.tsx`. Sur téléphone, toucher un nom de règle sur la fiche (arme, sort, état…) ouvre la règle dans une feuille du bas ; la règle est demandée **au toucher**, quand la feuille monte — jamais au chargement de la fiche (C1 respectée). Le cliquet compte les fichiers, pas le moment : celui-ci est un vrai cas « à la demande ». `useCachedGet` ne convenait pas : il avale les erreurs, et une clé cassée resterait sur « Chargement… » au lieu de dire « introuvable ».

**Écran de jeu (ADR 0120, V3.2-55 à 57, 27 novembre)** : le rail de jeu et le volet de consultation n'ajoutent **aucune** lecture au rendu de `/joueur/solo` : les présents viennent de la scène déjà chargée, le rail est rempli par un portail depuis la page. Une fiche du wiki ou une règle ouverte dans le volet se lit **au clic** : `/api/worlds/:monde/joueur/entities/:slug` (nouvelle route, la même lecture que la page `/joueur/wiki/:slug`, fond du wiki en moins) ou la route `/window` des règles, déjà lue par le panneau de renvoi. Cas « à la demande ». Un fichier de plus : `components/solo/VoletLecture.tsx`. Le cahier de notes du volet (V3.2-58) se lit à l'ouverture de l'entrée Notes (`/api/worlds/:monde/joueur/notes`, la même lecture que la page Notes) : un fichier de plus, `components/solo/VoletNotes.tsx`. Le volet d'une personne (V3.2-60) n'ajoute rien : il relit la scène déjà chargée et la page du wiki au clic, comme `VoletLecture`. Le volet Combat (V3.2-67) se lit à l'ouverture de son entrée (`/api/campaigns/:id/solo/combats`, puis `.../combats/:combatId` au dépliage d'un déroulé) : un fichier de plus, `components/solo/VoletCombat.tsx`. L'état « en combat » (entrée rouge, contour, pastille) vient de la route du fil déjà sondée, qui rend `combatId` d'après la scène qu'elle lisait déjà : aucune lecture de plus. Pendant un combat, le volet ouvert se relit quand le fil s'allonge, jamais sur minuterie.

**L'écran de fin (ADR 0124, V3.2-78, 28 novembre)** : `components/solo/EcranDeFin.tsx` lit `/api/campaigns/:id/solo/fin` **seulement quand le personnage meurt** (l'écran s'ouvre alors), puis, la première fois, `POST …/fin/epilogue` (un appel d'IA par mort, gardé au journal ensuite). Aucune lecture au rendu d'une partie en cours, aucun sondage. Cas « à la demande ». Un fichier de plus. Revenir avant le coup fatal relit la fiche et le fil, sans `router.refresh()`.

**L'agenda du MJ (V3.2-32, 29 novembre)** : `components/solo/AgendaMj.tsx` lit `/api/solo/agenda` **seulement quand le MJ ouvre le panneau de scène** (le composant n'existe pas avant). Une requête, aucun sondage ; noter ou retirer une ligne met à jour la liste locale (C5). Cas « à l'ouverture ». Un fichier de plus. Le jeu lui-même n'en a pas besoin : la scène garde l'agenda utile (`scene.life.agenda`), lu avec la vie du lieu au changement de lieu.

**Un fichier de plus, et pourquoi** (V3.2-27, 26 novembre) : `components/solo/OngletChangements.tsx`. L'onglet « Changements » du Monde lit `/consequences` **à son ouverture**, puis toutes les 8 s tant qu'il reste ouvert. Avant, `SoloScreen` sondait cette route toutes les 4 s pendant toute la partie, onglet ou pas : le compte de fichiers monte d'un, le nombre de requêtes baisse. Cas « à la demande », comme `NomDeRegle.tsx`.

**La carte du monde (V3.2-142, 5 décembre)** : `components/solo/OngletCarte.tsx` lit `/api/campaigns/:id/carte` **à l'ouverture de l'onglet Carte**, une fois, sans sondage : la carte change au rythme des découvertes, rouvrir l'onglet la relit. Cinq lectures côté serveur (campagne ; frise et découvertes ensemble ; les deux blocs de la carte ensemble), une réponse de quelques ko (Anteau : ≈ 3,5 ko pour quatre villes connues). Cas « à l'ouverture ». Un fichier de plus. Côté MJ, la carte entière se dessine sur la fiche de la frise depuis ses blocs, déjà chargés avec la fiche : aucune lecture de plus.

**Le plan de la pièce (V3.2-140, 6 décembre)** : `components/solo/OngletPlan.tsx` lit `/api/campaigns/:id/plan` **à l'ouverture de l'onglet Plan, puis quand la scène change** (l'heure, le lieu ou les présents : un tour joué), jamais en sondage. Côté serveur : campagne, personnage et scène ensemble, blocs du lieu, fiche (vision dans le noir, lumière portée), noms des présents vus. Toucher le plan propose un déplacement (`POST`, une écriture de la scène) et la réponse porte la vue d'après : aucune relecture. Cas « à l'ouverture ». Un fichier de plus.

Le test échoue si un compte augmente. Une correction qui le fait baisser **abaisse le plafond dans le même commit**. Un nouveau cas vraiment nécessaire se justifie dans son commit et ici.

## 7. Le recâblage (V3.1-62, étape 3)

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
