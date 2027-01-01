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
- **Le solo et le tour** (V3.2-246) : `lib/mesure/chrono.ts` ajoute une ligne `[mesure]` par **étape** (cadres `ouverture`, `tour`, `encaisser`, puis le détail `playTurn`, `application`, `narration`, `ia`), toujours sous `CREADONJON_MESURE=1` et jamais en production. L'écran solo entre au pilote avec `MESURE_SOLO_EMAIL`, `MESURE_SOLO_MOT_DE_PASSE`, `MESURE_SOLO_MONDE` (ou `MESURE_SOLO_ETAT`, un état de connexion Playwright, à la place des deux premiers ; compte superadmin désigné par l'auteur, jamais un compte neuf) ; `MESURE_ECRANS=solo` ne mesure que lui. Des tours joués à la main s'analysent sans pilote : `npx tsx scripts/analyse-mesure.ts <journal> -` rend un tableau par tour, étape par étape, avec la part de l'IA et celle de la base.
- Il faut **comparer les nombres** (requêtes, vagues, chargements) plus que les millisecondes. Le mode développement et la distance entre le conteneur et Supabase gonflent les temps ; en production ils sont plus courts, mais la forme reste la même.

## 3. Les mesures « avant » (11 octobre)

Les mesures d'octobre, écran par écran, et celles d'après la coquille refaite (18 octobre) sont dans [`historique/cablage-mesures.md`](historique/cablage-mesures.md). Elles justifient les règles du §4 ; on ne les relit que pour mesurer à nouveau un écran (§2).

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

**Jeu à distance** (`/joueur/distance` et `/mj/distance`, ADR 0103) : le fil, les demandes de jet, les joueurs et le dernier lu arrivent avec la page (`loadRemoteTable`, deux vagues). Ensuite, rien ne sonde : un canal temps réel par écran (`session_events` et `roll_requests`, filtrés sur la session) déclenche une relecture de `/distance/fil`, regroupée sur 300 ms. Revenir sur l'onglet relit aussi le fil une fois. La fiche du joueur (`FicheJouableSolo`, `relireAuRetourOnglet={false}`) se lit une fois, puis après ses propres gestes. L'onglet « MJ, en privé » est le `ChatPanel` habituel (son propre canal).

**Outil Afflictions du MJ** (page `/mj/afflictions` et fenêtre, V4-94) : la vue (porteurs, leurs afflictions, l'heure de la scène) arrive avec la page ou la route de fenêtre, en trois lectures. Rien au montage ; elle se relit une fois après chaque geste. Le formulaire « Exposer à… » lit ses listes dans les données du SRD, sans requête.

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
| `router.refresh()` | 37 | **14** | 14 | 14 | 14 (15 le 7 déc., V3.2-240) |
| `window.location.reload()` | 2 | 2 | 2 | 2 | 2 |

Le 24 octobre (57) : l'outil Initiative (V3.1-38) ne charge plus rien lui-même, ses appels vivent dans `lib/ui/initiativeApi.ts` ; il se relit sur le signal temps réel de `combats`. Le plafond est à 57 dans le test ; la cellule du 18 octobre (59) ne tenait pas compte des retraits de V3.1-80 et 87.

Depuis le 12 octobre, le cliquet ne compte plus les lignes de commentaire : 17 des 37 `router.refresh()` n'étaient que des mentions dans des explications.

**Les 15 `router.refresh()` qui restent, et pourquoi** (C5 : tout l'écran dépend du changement) :
- **Fiche d'entité** (`EditEntityForm`, 3) : après l'assistant de création (tous les blocs changent), après un changement de l'en-tête (nom et type dans l'arborescence et le titre de fenêtre ; bloc `map` créé par le serveur pour une carte), après le choix PJ/PNJ. *Le 12 octobre : quitter un champ sans l'avoir modifié n'écrit plus rien et ne recharge plus rien ; passer en PJ ou PNJ recharge une fois au lieu de deux.* Depuis ADR 0056, chacun relance aussi le calcul de la fiche : à cibler en premier si l'édition de l'en-tête paraît lente.
- **Ruleset du monde** (`RulesetSelector`, 4) : changer de ruleset ou importer des règles change tout ce qui s'affiche.
- **Règle maison modifiée** (`RuleEntryView`, 1) : la page de la règle est rendue par le serveur.
- **Restauration d'une version** (`EntityHistoryPanel`, 1) : toute la fiche change.
- **Mots de passe** (`InvitePasswordGate`, `SharePasswordGate`, 2) : le cookie posé ouvre la page, que le serveur doit rendre à nouveau.
- **Reprise d'une partie depuis un fichier** (`PanneauSauvegarde`, 1, V3.2-240, 7 décembre) : la partie reprise ou copiée change la liste « En solo » de l'accueil, sa carte et le volet ; rendus par le serveur. Seulement après une reprise réussie, jamais après un refus ni un simple enregistrement.
- **Liens de partage** (`PublicationPanel`, 1), **scène et croquis du mode solo** (`SoloScreen`, `ColonneMonde`, 2) : rendus par le serveur.

*Retirés le 12 octobre* : les cinq formulaires de règle maison et la suppression d'une règle enchaînaient `router.push` et `router.refresh()`. La page d'arrivée est dynamique : la navigation la demande déjà fraîche au serveur. La suppression vide aussi la liste latérale des règles, gardée dans un cache du navigateur que `router.refresh()` ne touchait pas : la règle supprimée y restait affichée.

**Le 60ᵉ fichier, et pourquoi** (V3.1-32) : `components/blocks/NomDeRegle.tsx`. Sur téléphone, toucher un nom de règle sur la fiche (arme, sort, état…) ouvre la règle dans une feuille du bas ; la règle est demandée **au toucher**, quand la feuille monte — jamais au chargement de la fiche (C1 respectée). Le cliquet compte les fichiers, pas le moment : celui-ci est un vrai cas « à la demande ». `useCachedGet` ne convenait pas : il avale les erreurs, et une clé cassée resterait sur « Chargement… » au lieu de dire « introuvable ».

**Écran de jeu (ADR 0120, V3.2-55 à 57, 27 novembre)** : le rail de jeu et le volet de consultation n'ajoutent **aucune** lecture au rendu de `/joueur/solo` : les présents viennent de la scène déjà chargée, le rail est rempli par un portail depuis la page. Une fiche du wiki ou une règle ouverte dans le volet se lit **au clic** : `/api/worlds/:monde/joueur/entities/:slug` (nouvelle route, la même lecture que la page `/joueur/wiki/:slug`, fond du wiki en moins) ou la route `/window` des règles, déjà lue par le panneau de renvoi. Cas « à la demande ». Un fichier de plus : `components/solo/VoletLecture.tsx`. Le cahier de notes du volet (V3.2-58) se lit à l'ouverture de l'entrée Notes (`/api/worlds/:monde/joueur/notes`, la même lecture que la page Notes) : un fichier de plus, `components/solo/VoletNotes.tsx`. Le volet d'une personne (V3.2-60) n'ajoute rien : il relit la scène déjà chargée et la page du wiki au clic, comme `VoletLecture`. Le volet Combat (V3.2-67) se lit à l'ouverture de son entrée (`/api/campaigns/:id/solo/combats`, puis `.../combats/:combatId` au dépliage d'un déroulé) : un fichier de plus, `components/solo/VoletCombat.tsx`. L'état « en combat » (entrée rouge, contour, pastille) vient de la route du fil déjà lue, qui rend `combatId` d'après la scène qu'elle lisait déjà : aucune lecture de plus. Pendant un combat, le volet ouvert se relit quand le fil s'allonge, jamais sur minuterie. Le volet « Ta réputation » (V3.2-169) se lit à l'ouverture de son entrée (`/api/campaigns/:id/solo/reputation`), jamais après : un fichier de plus, `components/solo/VoletReputation.tsx`.

**« Mes charges » (V4-299, 31 décembre)** : le volet lit `/api/campaigns/:id/solo/charges` **à son ouverture**, puis après un tour s'il est resté ouvert (l'heure du jeu change) ; jamais en sondage. L'entrée du rail dépend d'un oui déjà lu avec la scène. Pas de fichier de plus : la lecture vit dans `components/solo/useLectureDuVolet.ts`, que « Ta réputation » partage désormais.

**« Peser les décisions » et « Qui gouverne ici » (V4-300, 31 décembre)** : une lecture au clic, jamais au chargement ni en sondage ; relue après un tour si la fenêtre est restée ouverte. Même ordre de coût qu'une ouverture de « Mes charges ». Le crochet est le même, sans fichier de plus.

**L'écran de fin (ADR 0124, V3.2-78, 28 novembre)** : `components/solo/EcranDeFin.tsx` lit `/api/campaigns/:id/solo/fin` **seulement quand le personnage meurt** (l'écran s'ouvre alors), puis, la première fois, `POST …/fin/epilogue` (un appel d'IA par mort, gardé au journal ensuite). Aucune lecture au rendu d'une partie en cours, aucun sondage. Cas « à la demande ». Un fichier de plus. Revenir avant le coup fatal relit la fiche et le fil, sans `router.refresh()`.

**L'agenda du MJ (V3.2-32, 29 novembre)** : `components/solo/AgendaMj.tsx` lit `/api/solo/agenda` **seulement quand le MJ ouvre le panneau de scène** (le composant n'existe pas avant). Une requête, aucun sondage ; noter ou retirer une ligne met à jour la liste locale (C5). Cas « à l'ouverture ». Un fichier de plus. Le jeu lui-même n'en a pas besoin : la scène garde l'agenda utile (`scene.life.agenda`), lu avec la vie du lieu au changement de lieu.

**Les fils de vie du MJ (V4-361, 31 décembre)** : `components/solo/ViesMj.tsx` lit `/api/solo/vies` **seulement quand le MJ ouvre le panneau de scène**, comme l'agenda. Une requête, aucun sondage ; chaque geste rend la liste à jour (C5).

**Un fichier de plus, et pourquoi** (V3.2-27, 26 novembre) : `components/solo/OngletChangements.tsx`. L'onglet « Changements » du Monde lit `/consequences` **à son ouverture**, puis (V3.2-245) après ses gestes, quand le fil s'allonge et au retour sur l'onglet, plus jamais sur minuterie. Avant, `SoloScreen` sondait cette route toutes les 4 s pendant toute la partie, onglet ou pas : le compte de fichiers monte d'un, le nombre de requêtes baisse. Cas « à la demande », comme `NomDeRegle.tsx`.

**L'onglet Carte (V3.2-142, V5-12, 31 décembre)** : `components/solo/OngletCarte.tsx` lit `/api/campaigns/:id/paliers` **à l'ouverture de l'onglet et quand le lieu change** (le fil d'Ariane et la contrée), puis **une lecture par palier qu'on ouvre** : `/carte` pour le monde, `/paliers?autour=` pour le pays d'une autre ville, `/ville`, `/lieu`. Chacune se garde jusqu'au changement de lieu, sans sondage. Le monde et la ville ne se lisent donc plus à l'ouverture, seulement quand on y monte.

**La carte du monde (V3.2-142, 5 décembre)** : `components/solo/OngletCarte.tsx` lit `/api/campaigns/:id/carte` **à l'ouverture de son palier**, une fois, sans sondage : la carte change au rythme des découvertes, rouvrir l'onglet la relit. Cinq lectures côté serveur (campagne ; frise et découvertes ensemble ; les deux blocs de la carte ensemble), une réponse de quelques ko (Anteau : ≈ 3,5 ko pour quatre villes connues). Cas « à l'ouverture ». Un fichier de plus. Côté MJ, la carte entière se dessine sur la fiche de la frise depuis ses blocs, déjà chargés avec la fiche : aucune lecture de plus.

**Le plan de la pièce (V3.2-140, 6 décembre)** : `components/solo/OngletPlan.tsx` lit `/api/campaigns/:id/plan` **à l'ouverture de son palier dans l'onglet Carte (V5-12), puis quand la scène change** (l'heure, le lieu ou les présents : un tour joué), jamais en sondage. Côté serveur : campagne, personnage et scène ensemble, blocs du lieu, fiche (vision dans le noir, lumière portée), noms des présents vus. Toucher le plan propose un déplacement (`POST`, une écriture de la scène) et la réponse porte la vue d'après : aucune relecture. Cas « à l'ouverture ». Un fichier de plus. Dans un lieu à plusieurs niveaux (V4-359), la même réponse porte la réglette des niveaux et le mécanisme devant soi : aucune requête de plus depuis l'écran.

**L'atelier de sorts (V5-33, 31 décembre)** : `components/blocks/MagieDuMonde.tsx` lit `/api/entities/:id/magie` **à l'ouverture de l'onglet Magie, puis à chaque tour tant qu'il est ouvert et après une recherche** (par `lib/ui/atelierDeMagieApi.ts`), sans sondage. La fiche sans classe (V5-27), elle, arrive avec `/sheet` : aucune requête de plus. **À la table (V5-42)**, la même lecture `/magie` sert les prix : une fois à l'ouverture de l'onglet Actions, et au dépliage d'un PJ sans classe dans l'initiative ; `/magie/aides` est lu à l'ouverture du volet « En rituel ». L'écran de création sans classe (V5-26) lit `/api/worlds/:slug/naissance?ville=` **une fois par ville choisie**, gardée tant que l'écran est ouvert ; tout le reste se calcule dans le navigateur.

Le test échoue si un compte augmente. Une correction qui le fait baisser **abaisse le plafond dans le même commit**. Un nouveau cas vraiment nécessaire se justifie dans son commit et ici.

## 7. Le recâblage (V3.1-62, étape 3)

Terminé le 18 octobre. Le détail, correction par correction avec les mesures avant et après, est dans [`historique/cablage-mesures.md`](historique/cablage-mesures.md).
