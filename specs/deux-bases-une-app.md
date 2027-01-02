# Lignes directrices — Deux bases dans une app (V5-72)

**Version :** 1.0 — 2 janvier 2027 · rédigées par Fable. **Décision :** ADR 0238. **Ticket :** V5-72.
**Quand le lire.** Avant toute étape de V5-72, et avant tout ticket qui ajoute un client Supabase, une mémoire de module ou un travail hors requête. Complète `specs/app-sur-le-poste.md` (§2, §3, §9), qu'il ne contredit pas.

## 1. Vocabulaire

| Terme | Sens |
|---|---|
| **côté** | `table` (la base en ligne) ou `machine` (la base du poste). Identifiant technique : `cote`, valeurs `"table"` et `"machine"` |
| **origine de la table** | `http://127.0.0.1:P`, l'origine d'aujourd'hui, inchangée |
| **origine de la machine** | `http://solo.localhost:P`, même serveur, même port |
| **la porte** | Le lien, toujours visible, qui mène d'un côté à l'autre |
| **le billet** | Un jeton à usage unique qui porte l'identité en ligne vers l'origine de la machine |

Sur le portail (Vercel), il n'y a qu'un côté, `table`, et aucune de ces règles ne change son comportement.

## 2. Invariants

- **I1. Le côté d'une requête vient de son en-tête `Host`, et de rien d'autre** : ni cookie, ni paramètre, ni en-tête posé par le proxy, ni émetteur d'un jeton. `x-forwarded-host` le remplace quand Next redemande une page pour une action ; il doit être lui aussi un hôte connu (`coteDesEntetes`).
- **I2. Un hôte inconnu est refusé** (421, sans corps utile), avant toute construction de client, toute lecture de cookie et toute redirection. Il n'y a pas de côté par défaut sur un poste.
- **I3. Un client garde le côté de sa naissance**, et refuse d'envoyer une requête à une autre origine que celle de sa base (garde dans son `fetch`).
- **I4. Un seul module lit l'adresse et les clés des bases**, et lui seul appelle `createServerClient`, `createBrowserClient` et `createClient` de `supabase-js`.
- **I5. Rien de ce qui vient d'une base ne se garde entre deux requêtes sans son côté dans la clé.**
- **I6. Aucune page, aucune route, aucun service ne lit les deux bases dans la même requête.** Passer une donnée d'un côté à l'autre est le métier de V5-73, V5-74 et V5-5, par un fichier, jamais par deux clients côte à côte.
- **I7. Les clés de la base du poste ne portent jamais `NEXT_PUBLIC_`** : elles arrivent au serveur par son environnement, à l'exécution, et ne partent pas au navigateur.
- **I8. Le côté `machine` n'appelle jamais le portail ni la base en ligne** : ni signature, ni version publiée, ni temps réel. Débranché, rien n'attend.
- **I9. Le côté se voit toujours**, par un texte, pas par une couleur seule.

## 3. Le module unique

Deux fichiers, pour que le proxy et les tests lisent le premier sans rien charger.

**`lib/poste/cote.ts`**, sans import (comme `lib/poste/mode.ts`). Une fonction pure : elle reçoit l'en-tête `Host` et l'environnement, elle rend `table`, `machine` ou `refus`.
- Hors mode poste : toujours `table`, sans lire l'hôte.
- En mode poste : `127.0.0.1:P` rend `table` ; `solo.localhost:P` rend `machine` si l'adresse de la base du poste est dans l'environnement, `refus` sinon ; tout le reste rend `refus`. `P` est le `PORT` du serveur. La comparaison est exacte, après passage en minuscules : ni `localhost`, ni `[::1]`, ni point final, ni autre port, ni hôte absent.
- Une seconde fonction rend l'origine d'un côté (pour les redirections et la porte).

**`lib/supabase/cote.ts`**, serveur seulement. En mots :
- *le côté de la requête en cours* : lit `Host` par `headers()`, mémoïsé par rendu ; jette sur `refus` ;
- *le côté d'un client* : rend le côté sous lequel ce client est né (une `WeakMap` du module) ; jette pour un client qu'il n'a pas construit ;
- *les réglages d'un côté* : adresse, clé publique, nom du cookie de session. Table : les deux variables `NEXT_PUBLIC_SUPABASE_*`, figées à la construction comme aujourd'hui. Machine : `POSTE_BASE_URL` et `POSTE_BASE_CLE_PUBLIQUE`, lues à l'exécution ;
- *construire un client* : reçoit un côté, un genre (cookies, anonyme, porteur) et rend le client, son `fetch` gardé (I3). La mesure du câblage (`measuredFetch`) s'empile dessus ;
- *la clé d'une mémoire* : reçoit un client et une clé, rend la clé préfixée du côté.

### Les points d'entrée

| Point d'entrée | Aujourd'hui | Après |
|---|---|---|
| `lib/supabase/server.ts` `createClient` | cookies, adresse figée | côté de la requête ; signature et mémoïsation inchangées |
| `lib/supabase/middleware.ts` `updateSession` | cookies de la requête | reçoit le côté du proxy, qui a déjà refusé l'hôte inconnu |
| `lib/supabase/client.ts` (8 composants) | adresse figée | toujours la table ; rend `null` sur l'origine de la machine (§6) |
| `lib/supabase/anon.ts` | sans session | reçoit le côté en argument (il sert sous `unstable_cache`, qui ne lit pas d'en-tête) |
| `lib/supabase/porteur.ts` | jeton d'un poste, reçu par le portail | toujours `table` ; jette sur le côté `machine` |
| `service.ts`, `serviceAccountAuth.ts`, `serviceAccountProvisioning.ts` | clé service, refusée sur un poste | inchangés ; `cleServiceRole()` refuse déjà |
| `src/server/services/publicShare.ts:83` | **un dixième client, hors de `lib/supabase`** | passe par `anon.ts`, côté `table` |
| `src/server/testUtils/reusableTestAccounts.ts` | tests | liste d'exceptions du test de structure |

## 4. Les caches et le travail hors requête

Recensement du 2 janvier 2027 dans `src/server` et `lib`. « Mêle » : peut servir à un côté ce qui a été lu de l'autre.

| Où | Clé | Mêle ? | Consigne |
|---|---|---|---|
| `React.cache` : `createClient`, `getAuthUser`, dépôts mémoïsés | le rendu | non | rien |
| `rules.ts:169` `chainsByClient` | le client (`WeakMap`) | non | rien |
| `memoireDesRegles.ts` `retenir` et ses 12 mémoires (`parRuleset`, `parCampagne`, `parMonde`, `annees`, `parEspece`) | id de ruleset, de campagne, de monde | **oui** : les rulesets officiels ont le même id des deux côtés (ADR 0236) | `retenir` reçoit le client et préfixe la clé ; ses appelants ont tous le client en main |
| `sortsDIntervention.ts:35`, `reglesDesSubstances.ts:27` | ruleset et langue | **oui** | même préfixe |
| `contree.ts:53`, `marche.ts:69` | id et version de bloc | **oui** dès V5-74 : un monde descendu garde ses ids, et ses versions divergent | même préfixe |
| `epoqueDesRegles.ts` | un compteur du processus | non : une écriture d'un côté périme aussi l'autre, sans dommage | rien |
| `appIdentity.ts:38` `unstable_cache` | `["app-identity"]`, gardé sur le disque | **oui** | le côté devient un argument de la fonction mise en cache |
| `versionPubliee.ts:10` `unstable_cache` | GitHub, aucune base | non | jamais appelé côté `machine` (I8) |
| `engineSigning.ts` `cleDesJetons` | une clé du processus | non : un jeton de dégâts ne quitte pas la page qui l'a reçu, et une page est d'un seul côté | rien |
| `engineSigning.ts` `signer` | le côté du client | non : côté `machine`, la clé de la machine signe ; côté `table`, le portail | fait ; l'émetteur du jeton ne se lit plus |
| `after()` : `api/solo/tour/route.ts:651`, `soloNarration.ts:475` | le client capturé | non (I3) | ne jamais y reconstruire un client ; passer celui de la requête |
| `ai/fileLocale.ts:69` (file d'attente de l'IA) | le fournisseur | non : aucune donnée de base, et une seule file pour la machine est voulu | rien |
| `ai/clesDuPoste.ts:69` | un fichier de la machine | non : les clés d'IA sont celles de la machine, des deux côtés | rien |
| `eclatsDesConvoques.ts:25`, `suitesAutomatiques.ts:24` | une fonction enregistrée | non | rien |
| Minuteurs de `src/server` et `lib` | délais d'appel d'IA et de calcul | non | rien |
| Le billet (§5, nouveau) | un tirage | non : une identité, pas une donnée de base | `globalThis`, 30 secondes, usage unique |

Toute mémoire de module nouvelle dans `src/server` s'ajoute à ce tableau ; le test T3 échoue sinon.

## 5. La sécurité, point par point

- **`Host`, `Origin` et le détournement de DNS.** I2 suffit contre le détournement : un nom d'attaque qui pointe sur `127.0.0.1` arrive avec son propre `Host`. Next vérifie déjà que l'`Origin` d'une *server action* égale l'hôte. Le proxy ajoute : une requête qui écrit (tout sauf `GET` et `HEAD`) et porte un `Origin` différent de l'origine de son côté est refusée (403). L'origine de la table n'est donc pas une origine permise sur celle de la machine, ni l'inverse.
- **Cookies.** Pas d'attribut `Domain` (le cookie reste à son hôte), pas de `Secure` (les deux origines sont en `http` sur la boucle locale ; Chromium les tient pour sûres), `SameSite=Lax` comme aujourd'hui. Le nom est dit, pas déduit : celui de la table ne change pas (déduit de l'adresse en ligne, comme aujourd'hui) ; celui de la machine est `sb-poste-auth-token`. Un cookie posé du mauvais côté n'est donc lu par personne.
- **Redirections du proxy.** `lib/supabase/middleware.ts:176` et `:183` clonent `request.nextUrl` ; un Next autonome peut y mettre son `HOSTNAME` (`127.0.0.1`) à la place de l'hôte demandé, ce qui ferait passer de la machine à la table. Toute redirection interne se construit depuis l'origine du côté validé. Les `redirect("/…")` relatifs des pages et des actions sont sûrs.
- **Images et adresse signée.** La route rend une redirection vers l'aiguilleur (`http://127.0.0.1:<port de la base>`), gardée cinq minutes par le navigateur (`storage.ts:52`). Trois conséquences : (a) le port de la base est choisi par `main.ts` avant tout, gardé d'un lancement à l'autre comme celui du serveur, et passé à `ouvrirLaBase` ; (b) l'aiguilleur accepte l'origine `solo.localhost` (un nom en `.localhost` ne mène jamais hors de la machine) et refuse toute autre ; la lecture d'un fichier signé répond déjà `Access-Control-Allow-Origin: *`, puisque c'est la signature qui donne le droit : les images dessinées dans un canevas (carte, plan) se lisent ; (c) la CSP ne porte que `frame-ancestors` (`next.config.ts:88`) et ne bloque rien : ne pas y ajouter `img-src` dans ce ticket.
- **La fenêtre.** `destination()` (`poste/src/noyau/navigation.ts:13`) ne connaît qu'une origine : la porte s'ouvrirait dans le navigateur de la personne. Elle reçoit les deux origines.
- **La session de la machine** ne s'ouvre jamais pour une requête sans cookie : seulement par le billet, ou par le cookie déjà posé. La clé des comptes (`POSTE_CLE_COMPTES`) reste au serveur.

## 6. Les écrans

Un choix par point. Les textes vont dans `messages/`, les éléments viennent du catalogue (`docs/CHARTE-UI.md` §9), sans émoji.

| Point | Choix |
|---|---|
| **Où se voit le côté** | Une mention sous le nom de l'app, dans le rail et la barre du bas : « Table en ligne » ou « Cette machine », avec un glyphe au trait. Le titre de la fenêtre la répète. Sur le portail, rien |
| **Passer de l'un à l'autre** | La porte, sous la mention : un lien ordinaire vers l'accueil de l'autre origine. Pas de bascule en place : on change de page, d'adresse et de session |
| **Pages qui mêlent** | Aucune (I6). L'accueil de la table liste les mondes en ligne ; celui de la machine, les parties de la machine. Une partie solo restée en ligne reste listée et jouable côté table, avec la mention « en ligne », jusqu'à V5-74 |
| **Où naît une partie solo neuve** | Sur un poste dont la base est prête : côté table, « Jouer en solo sur cette machine » mène à la porte ; « Jouer en solo en ligne » reste à côté jusqu'à V5-74, parce que les règles personnelles et les mondes à copier n'y sont pas encore (A4). Sur le portail et sur un poste sans base : comme aujourd'hui. Avant V5-73, seules les règles officielles y sont : l'écran le dit |
| **Sans Internet** | `main.ts:137` montre aujourd'hui une panne. Si la base du poste est prête, la fenêtre s'ouvre sur l'origine de la machine ; la porte vers la table dit « Hors ligne » et ne mène nulle part. Si elle ne l'est pas : la panne d'aujourd'hui |
| **Première session sur la machine** | La porte, côté table, appelle une action qui relit l'identité en ligne (`getUser`), tire un billet et redirige vers `/auth/poste` sur l'origine de la machine ; cette route consomme le billet, ouvre la session auprès de l'aiguilleur avec la clé des comptes, pose le cookie. Il faut donc avoir été en ligne une fois. Ensuite la session se renouvelle seule |
| **Changement de compte** | Un billet d'un autre compte remplace la session de la machine. La RLS sépare les parties de chaque compte |
| **Déconnexion** | Côté table : ferme la session en ligne, et rien d'autre. Côté machine : pas de bouton ; le nom du compte, et « Changer de compte » qui mène à la table (question A1) |
| **Partage et invitation** | Restent au portail des deux côtés (`renvoiAuPortail`). Côté machine, les écrans qui créent un lien sont cachés : une adresse de la machine n'ouvre rien ailleurs |
| **Compte** | Côté machine : nom, identifiant et email en lecture, avec « se change en ligne » ; mot de passe absent. Les clés d'IA sont celles de la machine, identiques des deux côtés. L'apparence est propre à chaque côté |
| **Administration** | Côté table seulement ; la destination est absente côté machine (les comptes vivent en ligne) |
| **Temps réel** | Les 8 composants reçoivent `null` côté machine et ne s'abonnent à rien. Avant de coder, vérifier que `useCombatJoueur` et `useCombatTempsReel` ne portent pas seuls le rafraîchissement d'un combat solo |
| **Vue joueur** | `app/m/[worldSlug]/joueur/layout.tsx:41` renvoie au portail qui n'administre pas le monde : côté machine, ce renvoi ne s'applique pas (I8) |

## 7. Les tests exigés

Aucun n'ouvre une vraie base. Le critère « un test échoue si une requête part vers la mauvaise base » est tenu par T2 et T4 ensemble.

- **T1. La table de vérité du côté** (`lib/poste/cote.test.ts`) : les deux hôtes, puis chaque refus de §3 (autre port, `localhost`, `[::1]`, point final, majuscules, hôte absent, base du poste absente), et le portail.
- **T2. Le `fetch` espion** : deux adresses factices, une par côté, et un `fetch` remplacé qui note chaque adresse. Pour chaque point d'entrée du tableau §3, sous chaque hôte : toutes les requêtes vont à l'adresse du côté, aucune à l'autre. Cas obligatoires : le cookie de la table présenté à la machine est ignoré ; un client né d'un côté et employé dans un `after()` ; un client à qui l'on force une autre adresse jette (I3).
- **T3. La structure**, sur le modèle de `cleService.test.ts` : hors de `lib/supabase/` et de la liste d'exceptions, aucun fichier ne lit `NEXT_PUBLIC_SUPABASE_URL` ni `POSTE_BASE_URL`, ni n'appelle une fabrique de client ; toute `Map` ou tout `let` de module de `src/server` figure dans la liste tirée du tableau §4.
- **T4. Les mémoires** : le même identifiant de ruleset lu des deux côtés produit deux lectures et deux valeurs, pour `retenir`, `sortsDIntervention`, `contree`, `marche` et `getAppIdentity`.
- **T5. Le proxy** : hôte inconnu, 421 et zéro appel du `fetch` espion ; une redirection vers `/login` garde l'origine demandée, pour les deux ; une écriture dont l'`Origin` est l'autre côté est refusée.
- **T6. Le billet** : usage unique, expiré, rejoué, présenté à l'origine de la table.
- **T7. L'aiguilleur et la fenêtre** (`poste/`) : l'origine de la machine est acceptée, une autre refusée ; la porte reste dans la fenêtre.
- **T8. À la main, sur Windows, câble débranché** : une partie solo entière, images comprises ; puis rebranché, une séance de table. C'est le seul essai qui prouve que `solo.localhost` se résout sur la machine cible.

## 8. Les étapes

Chacune laisse l'app utilisable et se fusionne seule. Les étapes 1 à 4 ne changent rien de visible.

1. **Le module, un seul côté.** `lib/poste/cote.ts`, `lib/supabase/cote.ts`, les points d'entrée repliés dessus (dont `publicShare.ts:83`), la garde du `fetch`. T1, T2 (côté table), T3. Portail et poste identiques à aujourd'hui.
2. **Le proxy refuse et redirige juste.** Hôte inconnu, `Origin`, redirections depuis l'origine validée ; la fenêtre connaît deux origines. T5, T7 (fenêtre).
3. **Les mémoires rangées par côté.** Tableau §4. T4. Avant toute requête côté machine : c'est l'étape qu'il ne faut pas sauter.
4. **Le poste donne l'adresse.** Port de la base choisi d'avance et gardé, variables `POSTE_BASE_*` et `POSTE_CLE_COMPTES` dans `environnementDuServeur`, aiguilleur et origine de la machine. Toujours derrière `POSTE_BASE=1`. T7.
5. **La session et les écrans**, derrière `POSTE_BASE=1` : billet, accueil de la machine, mention, porte, temps réel, Compte, administration. T6.
6. **Sans Internet, et l'interrupteur.** `main.ts` ouvre sur la machine quand la table ne répond pas ; T8 ; puis la base s'allume par défaut (`POSTE_BASE=0` l'éteint). Mise à jour de `docs/ARCHITECTURE.md`, `docs/QUOTAS.md` (le côté machine ne consomme rien en ligne), `docs/LANCER-EN-LOCAL.md`, `specs/app-sur-le-poste.md` §1 et §4, et de l'index des ADR.

L'interrupteur, dit une fois : tant que `POSTE_BASE_URL` manque au serveur, `solo.localhost` est un hôte inconnu. Une base qui ne s'ouvre pas laisse donc la table intacte.

## 9. Questions pour l'auteur

On avance sur la recommandation ; une réponse contraire ne défait qu'une étape.

- **A1. Se déconnecter de la table ferme-t-il aussi la machine ?** Recommandation : non. Hors ligne, personne ne pourrait rouvrir la session ; la session Windows protège déjà les parties (ADR 0234).
- **A2. Qui a droit au solo côté machine ?** Aujourd'hui le solo est réservé (`isSuperadmin`, `app/page.tsx:32`), pour borner la dépense d'IA en ligne. Recommandation : sur sa machine, toute personne connectée, puisque l'IA y est la sienne. Décidé au même endroit que le droit en ligne (`peutJouerEnSolo`, `src/server/services/account.ts`), par le côté du client ; le rôle `superadmin` n'est pas donné sur la machine, car il ouvrirait les parties des autres comptes du même ordinateur.
- **A3. La table garde-t-elle son adresse (`127.0.0.1`) ?** Recommandation : oui (ADR 0238). L'autre choix, deux noms symétriques, déconnecte chaque poste une fois et perd ses préférences d'écran.
- **A4. Une partie solo neuve peut-elle encore naître en ligne depuis un poste ?** Recommandation : non une fois V5-73 et V5-74 faits ; d'ici là les deux chemins sont proposés, pour ne rien retirer. Les parties déjà en ligne restent jouables jusqu'à V5-74.
- **A5. L'apparence (thème, fond) est-elle commune aux deux côtés ?** Recommandation : non pour ce ticket ; la copier relève de V5-73. *(V5-73 : elle ne se copie pas. Chaque côté garde la sienne, qui se règle dans Compte.)*
