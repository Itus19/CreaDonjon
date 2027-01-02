# Sécurité de CreaDonjon

**À quoi sert ce document.** Les règles de sécurité existent déjà :
- les règles absolues 1 à 7 de `CLAUDE.md` ;
- les trois barrières d'[`ARCHITECTURE.md`](ARCHITECTURE.md) §4 ;
- la RLS dans [`SCHEMA.md`](SCHEMA.md) §19 ;
- les ADR.

Ce document ajoute ce qui manquait :
- **contre quoi on se protège** (§1) ;
- **comment on vérifie qu'un changement est sûr** (§2) ;
- **ce qui a été trouvé et ce qui reste ouvert** (§3) ;
- **l'hygiène de l'application elle-même** : secrets et navigateur (§4), en-têtes HTTP (§5), dépendances (§6), sauvegardes (§7).

**Quand le lire :** avant tout ticket qui touche une route API, une action serveur, une migration ou un compte. Le skill `deleguer` l'impose aux sous-agents.

---

## 1. Le modèle de menace

CreaDonjon est un outil personnel : un MJ et sa table. Les menaces réalistes ne sont pas des attaquants organisés. Ce sont :

| Qui | Ce qu'il peut faire sans effort | Exemple |
|---|---|---|
| **Une joueuse curieuse** | Ouvrir les outils du navigateur, lire les réponses JSON, rejouer une requête en changeant un identifiant | Lire les PV d'un adversaire, changer ceux d'une autre joueuse |
| **N'importe qui avec un compte** | Créer un compte en libre-service depuis `/login`, puis créer son propre monde : il en devient administrateur | Utiliser ce droit d'administrateur de **son** monde pour agir sur un compte ou un objet d'un **autre** monde |
| **Quelqu'un qui a un lien** | Un lien d'invitation ou de partage public qui circule au-delà de la table | Rejoindre une campagne, lire une page partagée |
| **Une session Claude** | Les sessions cloud ont la clé service de Supabase, qui contourne toute la RLS | Une suppression ou une écriture faite trop vite, sur la vraie base |
| **L'usage lui-même** | Les plans gratuits de Supabase et de Vercel ont des quotas : au-delà, ils coupent l'app (`docs/QUOTAS.md`) | Des tests qui créent des comptes en boucle, un sondage oublié dans un onglet, et l'app tombe pour la table |

**Ce qu'aucun d'eux ne doit jamais obtenir :**
1. un **secret du MJ** : bloc ou segment caché, PV et CA des adversaires, notes privées ;
2. **le compte d'un autre** : sa session, son mot de passe, un lien de connexion ;
3. **modifier ce qui n'est pas à lui** : la fiche d'une autre, un combat, une règle d'un autre ruleset ;
4. **faire tomber l'app** pour tout le monde (quotas).

**Où sont les portes**, c'est-à-dire tout ce qu'un client peut appeler :
- les routes `app/api/**/route.ts` ;
- les actions serveur (`app/actions.ts`, `"use server"`) ;
- les tables, directement, avec la clé publique (la RLS est alors la seule barrière) ;
- les trois fichiers qui passent outre la RLS (ARCHITECTURE §4).

## 2. La liste de contrôle

Pour **toute** route, action serveur, migration ou fonction SQL nouvelle ou modifiée. Chaque case correspond à une faille réellement trouvée (§3).

**Entrée**
- [ ] Les paramètres d'adresse **et** le corps sont validés par un schéma Zod (règle 4). Un paramètre d'URL est une entrée comme une autre.
- [ ] La session est exigée (`auth.getUser()`), sauf page publique voulue et documentée.

**Droit**
- [ ] Le droit est vérifié **côté serveur**, avant toute lecture sensible ou écriture.
- [ ] Il porte sur **l'objet visé** et sur **son appartenance** : ce combat est-il bien dans cette campagne ? Ce participant dans ce combat ? Ce compte membre de cette campagne ?
- [ ] Être administrateur de *son* monde ne donne **aucun** droit ailleurs : on compare toujours le monde de l'appelant au monde de l'objet.
- [ ] « Refusé » est répondu **avant** « introuvable » : la différence ne doit pas trahir ce que l'appelant n'a pas le droit de voir.

**Confiance**
- [ ] Aucun identifiant venu du client n'est cru sur parole, qu'il arrive par l'URL, le corps ou un **cookie**. httpOnly empêche le JavaScript de lire un cookie ; il n'empêche personne d'en envoyer un forgé.
- [ ] Un geste qui donne la main sur un compte (« voir comme », réinitialisation, lien de connexion) ne vise jamais un compte à email réel, sauf superadmin pour la réinitialisation ; un MJ ne vise que les membres de sa campagne (ADR 0052).

**Base**
- [ ] La RLS de chaque table touchée est écrite pour **le rôle le plus faible** qui peut s'y connecter : joueuse, compte sans campagne.
- [ ] Une fonction `security definer` vérifie elle-même l'appelant (`auth.uid()`, appartenance) et fixe son `search_path`.
- [ ] Une valeur cachée n'est **pas envoyée** au client, même dans un champ inutilisé (règle 5).

**Secrets**
- [ ] Aucune nouvelle variable `NEXT_PUBLIC_` qui porte un secret : tout ce qui porte ce préfixe est lisible par n'importe qui (§4).
- [ ] Une nouvelle variable secrète est ajoutée à `.env.example` (nom seul, sans valeur) et à la liste de `scripts/verifier-secrets-build.mjs`.

**Preuve**
- [ ] Un test prouve qu'une joueuse, ou un compte d'un autre monde, est **refusé** : une règle pure dans `src/core` avec ses tests, et un test d'intégration RLS.
- [ ] `/security-review` (Claude Code) sur la branche, pour un changement qui touche une porte.

## 3. Le registre des failles

Le registre complet, une ligne par faille trouvée depuis septembre avec sa date, sa correction et son état, vit dans [`historique/registre-des-failles.md`](historique/registre-des-failles.md). On ne le lit pas avant chaque ticket ; on le lit quand on enquête sur une faille, ou pour vérifier qu'un défaut n'a pas déjà été vu.

**Pour ajouter une ligne :** à chaque faille trouvée, même corrigée dans la foulée, avec le commit, dans le registre. Tant qu'elle n'est pas *corrigée* et vérifiée en ligne, recopie-la aussi ci-dessous ; retire-la d'ici quand elle l'est.

**Encore ouvertes ou à vérifier** (état au 5 décembre) :

| Date | Faille | Gravité | Correction | État |
|---|---|---|---|---|
| 23 nov. | **Journal de session usurpable** : tout membre du monde pouvait insérer un événement signé du compte d'un autre (`actor_user_id` libre) et parler en MJ (`narration` / `gm`). Sans conséquence tant que le fil n'était lu que par le solo ; bloquant pour le jeu à distance, où ce fil est la parole du MJ. | moyenne | ADR 0103, migration `20261123120000_jeu_a_distance` : `actor_user_id` nul ou soi-même, voix du MJ réservée à l'administrateur ; vérifiée sur une base Postgres locale (19 contrôles) | corrigée : migration appliquée par l'auteur le 23 nov. (SQL Editor) ; `jeuADistanceRls.integration.test.ts` reste à passer sur la base |
| 1er nov. | **Verdict d'un jet contre un DD privé envoyé aux joueurs** (vu en faisant V3.1-22). Un jet public du MJ contre un DD privé garde son verdict dans `dice_rolls.detail` ; les routes `dice-rolls` et du salon le lisaient tel quel pour un joueur. | faible | `rollDetailForReader` retire le verdict côté joueur dans ces routes ; le temps réel (`postgres_changes` sur `dice_rolls`) envoie encore la ligne brute, l'écran le masque | atténuée : routes corrigées ; reste le temps réel (il faudrait ne pas écrire le verdict dans une ligne lisible des joueurs) |
| 23 nov. | **Redirection ouverte après confirmation** (vu en faisant AG-6) : `auth/confirm` suivait le paramètre `next` tel quel, donc `//autre-site` faisait de l'app un tremplin. | moyenne | AG-6 : `cheminInterne` (noyau, testé) n'accepte qu'un chemin de l'app ; le retour de « Voir comme » passe par lui et par un cookie httpOnly (`c6f95bc`) | en attente : PR 9 fusionnée le 24 nov., à vérifier en ligne |
| 24 nov. | **Lien vers une fiche cachée** (AG-11) : la mention partait avec l'identifiant de la fiche et s'affichait en rouge ; la table apprenait qu'une fiche secrète existait, et l'identifiant restait lisible. | basse | AG-11 : `retirerCiblesCachees` (noyau, testé) change ces liens en texte côté serveur (texte, Encadré, chronologie, quête), vue joueur et partage public (`b628563`) | en attente : PR 9 fusionnée le 24 nov., à vérifier en ligne |
| 24 nov. | **Historique lisible par toute la table** : `entity_revisions.snapshot` garde un instantané complet de la fiche, blocs réservés au MJ compris ; la politique de lecture, et la politique d'écriture `for all` (qui vaut aussi pour la lecture), ne demandaient que d'être membre du monde. Une joueuse pouvait lire la table directement avec sa propre session et y trouver les secrets du MJ. | haute | Lecture réservée au MJ, au superadmin et à qui peut modifier la fiche ; écriture en insertion seule, numérotation en security definer (migration `20261124130000_historique_reserve_aux_editeurs`, ADR 0105) | en attente : migration appliquée et PR 9 fusionnée le 24 nov., à vérifier en ligne |
| 24 nov. | **Adresse du fournisseur d'IA : redirections suivies, aucun délai** (vu en préparant le branchement d'une IA distante). L'ADR 0103 promettait « aucune redirection suivie, délai court, réponse bornée » ; l'adaptateur n'en faisait rien. Une adresse publique validée pouvait rediriger notre serveur vers une adresse privée (`169.254.169.254`), et un fournisseur pendu retenait la requête jusqu'à la coupure de l'hébergeur. | moyenne | `openAiCompatible.ts` : `redirect: "manual"` (une redirection est un échec), délai de 45 s, réponse bornée à 4 Mo, et `isLocal` déduit de l'adresse au lieu d'être toujours vrai | corrigée (`openAiCompatible.test.ts`) ; à vérifier en ligne avec un fournisseur distant |
| 25 nov. | **Choisir le fournisseur d'un autre** (ADR 0108, conception) : avec plusieurs fournisseurs par compte, une ligne de choix désigne un fournisseur par son identifiant. Une politique limitée à `user_id = auth.uid()` aurait laissé un compte pointer vers le fournisseur d'un autre, donc vers sa clé. | moyenne | migration `20261125120000_plusieurs_fournisseurs_ia` : insertion et modification du choix exigent `exists (… ai_providers p where p.id = provider_id and p.user_id = auth.uid())` ; la route `compte/ia/choix` vérifie aussi que le modèle est dans la liste du fournisseur | conception : `aiProviders.integration.test.ts` à passer sur la base après application de la migration |
| 28 nov. | **Indices à table** (V3.2-87, conception) : pour montrer à une joueuse les détails découverts d'un PNJ, il fallait lire ses blocs `statblock` et `inventory`, réservés au MJ. Une fonction `security definer` qui rendrait le bloc entier, filtré ensuite par le serveur, aurait laissé une joueuse l'appeler directement (PostgREST l'expose) et lire toute la fiche. | haute (conception) | `public.npc_player_view` construit la vue EN BASE, champ par champ, avec les seules facettes de la table et de l'appelant, vérifie l'appartenance à la partie et le monde du PNJ, et fixe son `search_path` ; le serveur relit la sortie avec un schéma Zod qui retire tout champ inconnu | conception : `indicesEtSavoirRls.integration.test.ts` à passer après application de la migration `20261128120000_indices_a_table` |

## 4. Secrets et navigateur

**La règle du préfixe.** Next copie dans les fichiers envoyés au navigateur toute variable qui commence par `NEXT_PUBLIC_`. N'importe qui peut la lire, en ouvrant les outils du navigateur. Une variable sans ce préfixe reste sur le serveur.

| Variable | Où | Pourquoi c'est sans danger |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | navigateur | L'adresse du projet n'est pas un secret. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | navigateur | **Publique par conception.** Elle identifie le projet, elle ne donne aucun droit : ce que chacun peut lire ou écrire est décidé par la RLS, avec la session de la personne. C'est pourquoi la RLS est obligatoire sur toutes les tables (règle absolue 3). |
| `NEXT_PUBLIC_SITE_URL` | navigateur | L'adresse du site. |
| `SUPABASE_SERVICE_ROLE_KEY` | **serveur seulement** | Contourne toute la RLS : qui l'a lit et écrit toute la base. Confinée à un fichier par une règle ESLint (règles absolues 1 et 2). |
| `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY` | **serveur seulement** | Facturées à l'usage : volées, elles se vident. |
| `MANUAL_TEST_PASSWORD` | **serveur et scripts** | Mot de passe des comptes de test (`docs/TESTS.md`). |
| `ENGINE_SIGNING_KEY`, `ENGINE_SIGNING_KEY_ID` | **serveur seulement** | Signe les changements que le moteur écrit au nom d'un joueur (ADR 0041, V3.1-104) : volée, elle permet de fabriquer des changements acceptés par la base. Même valeur dans `app_private.engine_signing_keys`, que seule la fonction `apply_engine_change` lit. Rotation : `docs/CLE-MOTEUR.md`. |
| `AI_SECRETS_KEY` | **serveur seulement** | Chiffre (AES-256-GCM) les clés d'API que les comptes déclarent dans leurs options (V3.1-224, ADR 0103). Volée **avec** une copie de la base, elle rend les clés de tous les comptes ; seule, elle ne sert à rien. Sans elle, l'application tourne : seule la pose d'une clé est refusée, avec un message. |
| `AI_LOCAL_API_KEY` | **serveur seulement**, facultative | Le jeton du serveur d'IA local quand LM Studio exige l'authentification (en-tête `Bearer`). Indispensable si le serveur est exposé par un tunnel : sans elle, n'importe qui sur Internet utilise le modèle. Lue par le seul adaptateur `openAiCompatible.ts`. |
| `AI_ALLOW_PRIVATE_ADDRESSES` | **serveur seulement**, facultative, **jamais en ligne** | Pas un secret, une porte (V4-3). Posée à `1` sur le poste du MJ, elle laisse l'app lancée en production (`next start`) appeler une adresse privée, comme LM Studio sur `localhost`. Sur un serveur hébergé, elle rouvrirait la SSRF ci-dessous vers le réseau privé de l'hébergeur, métadonnées d'instance (`169.254.169.254`) comprises : elle n'existe donc **jamais** sur Vercel, et `adressesPriveesAutorisees()` l'ignore quand `VERCEL` est posé. Toute autre valeur que `1` vaut absence. Son nom est cherché par `npm run verifier:secrets`. |
| `MODE_POSTE`, `POSTE_PORTAIL_URL`, `POSTE_DOSSIER` | **serveur seulement**, sur l'app installée, **jamais en ligne** | Pas des secrets : elles disent que cette app est un poste, où est le portail, et où ranger les réglages de la machine (V4-4, ADR 0187). `MODE_POSTE` est ignorée quand `VERCEL` est posé. |
| `POSTE_CLE_MACHINE` | **serveur seulement**, posée par la fenêtre de l'app installée, **jamais à la main** | La clé qui chiffre les clés d'IA de cet ordinateur, ouverte par Windows au démarrage (V4-5, ADR 0188). Elle ne vit que dans la mémoire des deux processus de l'app. |
| `POSTE_CLE_MOTEUR` | **serveur seulement**, posée par la fenêtre de l'app installée (V5-72), **jamais à la main** | Signe les changements du moteur pour la base de cet ordinateur, et pour elle seule (V5-76, ADR 0234). Elle ne vaut rien en ligne. |

**Où vivent les valeurs.**
- En local : `.env.local`, ignoré par Git (`.gitignore` : `.env*`, sauf `.env.example`, qui ne porte que des noms).
- En ligne : les variables d'environnement de Vercel et de l'environnement cloud de Claude Code.
- **Jamais** dans le code, un commit, un message de discussion ou une capture d'écran. Une valeur collée par erreur se change aussitôt dans Supabase (« API keys », régénérer) ou chez le fournisseur, puis partout où elle sert.

**La vérification.** Après un build, `npm run verifier:secrets` parcourt `.next/static`, c'est-à-dire tout ce que le navigateur télécharge. Il y cherche la valeur et le nom de chaque variable secrète, sans jamais les afficher. Il sort en erreur s'il en trouve une. Vérifié le 12 octobre : 148 fichiers, aucun secret ; un faux secret placé exprès est bien détecté. À relancer avant une mise en ligne qui touche un fichier `"use client"` ou une variable d'environnement.

**Les clés des autres.** Depuis V3.1-224, la base porte des secrets qui n'appartiennent pas à l'hébergeur : la clé d'API que chaque compte déclare. Trois règles s'y appliquent, et aucune n'est négociable.
- Elle est **chiffrée avant de quitter le processus** (`src/server/ai/secrets.ts`) : ni la requête SQL, ni les journaux du serveur de base ne voient la valeur.
- Elle ne **redescend jamais vers un client**, pas même vers son propriétaire : l'écran dit « une clé est posée depuis le 18 novembre », et le champ reste vide. Un champ pré-rempli la remettrait dans le HTML, donc dans le cache du navigateur et dans n'importe quelle capture d'écran. La changer veut dire la retaper.
- La RLS de `ai_providers` exige `user_id = auth.uid()` **sur les quatre opérations** : aucun rôle applicatif, pas même l'administrateur d'un monde, ne lit la ligne d'un autre (vérifié par `aiProviders.integration.test.ts`).
- Quand un fournisseur refuse un appel, l'écran du solo montre sa phrase d'erreur (`extraireMessageFournisseur`, 200 caractères au plus) à la personne qui l'a déclaré, et à elle seule. Tout ce qui ressemble à une clé y est masqué, au cas où le fournisseur la recopierait.
- Depuis l'ADR 0108, un compte a plusieurs fournisseurs et un choix (`ai_provider_choices`). La RLS du choix exige en plus que le fournisseur désigné soit au compte : on ne choisit pas la clé d'un autre (vérifié par le même test).

**L'app installée n'a aucun secret du serveur** (V4-4, ADR 0187). Tout ce qu'un poste contient est lisible par qui l'a : aucune protection ne repose sur lui.
- `SUPABASE_SERVICE_ROLE_KEY` n'a qu'un lecteur, `lib/supabase/cleService.ts`, qui refuse sur un poste même si la variable y est posée (`cleService.test.ts` échoue si un autre fichier la lit).
- Une clé d'IA saisie sur un poste reste sur la machine, chiffrée par une clé propre à l'ordinateur (`src/server/ai/clesDuPoste.ts`). L'installateur confie cette clé à Windows (V4-5) : une copie du dossier entier ne s'ouvre pas ailleurs. Rien ne protège contre un programme lancé dans la session de la personne.
- `POST /api/moteur/signature` donne au poste les signatures du moteur, jamais la clé. La session arrive par l'en-tête `Authorization`, sans cookie, donc hors de portée d'un autre site. La route ne sert que la personne qui administre le monde de la partie : une joueuse qui signerait elle-même fixerait ses touches et ses dégâts. Le poste n'envoie ce jeton qu'à `POSTE_PORTAIL_URL`, en `https`, sans suivre de redirection.

**L'adresse que l'utilisateur fournit est une SSRF.** Une URL saisie dans les options sera appelée par **notre** serveur, avec ses privilèges réseau. `verifierUrlFournisseur` (noyau pur, testé) la refuse si elle n'est pas en `http(s)`, si elle porte des identifiants, si elle est en clair hors machine locale, ou si elle désigne une adresse privée en production — `169.254.169.254`, les métadonnées d'instance, en tête. Seule exception, l'app lancée en production sur le poste du MJ avec `AI_ALLOW_PRIVATE_ADDRESSES=1` (ci-dessus). Elle est revérifiée **avant chaque appel**, pas seulement à l'enregistrement, parce qu'une ligne peut avoir été écrite autrement depuis. Limite connue et assumée : un nom public qui résout vers une adresse privée (*DNS rebinding*) passerait ; les deux autres gardes (aucune redirection suivie, délai court) bornent ce que cela permettrait.

**Les données, pas seulement les clés.** Un secret du MJ envoyé au navigateur est exposé comme une clé : il ne se cache ni par CSS, ni par `spoiler`, ni dans un champ inutilisé du JSON (règles absolues 5 et 6). Le filtrage se fait sur le serveur, avant l'envoi.

**Le paquet de l'installateur** (V4-5) est public : `poste/scripts/construire.mjs` le construit sans l'environnement de la machine, efface tout `.env`, puis cherche un secret dans chaque fichier livré (`chercherSecrets.mjs` : valeurs, formes de clés, jeton autre que la clé publique). Un constat fait échouer la construction. Un secret trouvé dans un paquet déjà publié est un incident : on change la clé.

**Les mises à jour du poste** (V4-6, ADR 0189) viennent des « Releases » du dépôt, vérifiées par leur somme SHA-512. Le programme n'est pas signé : qui prend la main sur le dépôt GitHub publie sur tous les postes. Le compte GitHub garde donc la double authentification.

**Une barrière d'import se teste.** ESLint ne cumule pas deux blocs qui règlent la même règle pour un même fichier : le dernier remplace les autres. Les confinements des règles absolues 2 et 19 s'étaient ainsi annulés, sauf un, sans que le lint le dise (trouvé par V4-5 ; aucun fichier n'en avait profité). `lib/importsInterdits.test.ts` soumet désormais chaque import interdit et exige le refus.

## 5. Les en-têtes HTTP

Des consignes que le serveur donne au navigateur avec chaque page. Posées le 12 octobre dans `next.config.ts` (`headers()`), sur toutes les adresses :

| En-tête | Ce qu'il empêche |
|---|---|
| `X-Frame-Options: DENY` et `Content-Security-Policy: frame-ancestors 'none'` | Qu'un autre site affiche CreaDonjon dans un cadre invisible pour faire cliquer à l'insu de la personne (piège au clic). Seule exception, `/azgaar/` (ADR 0191) : l'app l'affiche dans ses propres pages, et l'en-tête du dossier l'isole d'elle. |
| `X-Content-Type-Options: nosniff` | Que le navigateur « devine » qu'une image téléversée est un script et l'exécute. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Qu'un lien sortant emporte l'adresse complète de la page, avec un jeton d'invitation (`/rejoindre/…`) ou de partage (`/partage/…`). |
| `Permissions-Policy: camera=(), microphone=(), geolocation=()` | Toute demande de caméra, de micro ou de position : l'app n'en a pas besoin. |

`Strict-Transport-Security` (HTTPS obligatoire) est posé par Vercel sur les adresses `*.vercel.app`. Avec un nom de domaine à soi, vérifier sa présence (`curl -sI https://…`).

**Pas encore de politique de contenu complète (CSP).** Elle dirait au navigateur de n'exécuter que les scripts et de n'afficher que les images venues de sources listées. C'est la meilleure défense contre l'injection de script, mais elle exige d'inventorier chaque source (YouTube, Supabase, polices, images), et une source oubliée casse l'écran qui en dépend. À faire comme un ticket à part, d'abord en mode « rapport seulement » (`Content-Security-Policy-Report-Only`).

## 6. Les dépendances

Chaque paquet installé est du code d'un tiers qui tourne avec nos droits.
- **Ajouter** un paquet se justifie (`CLAUDE.md`, « Quand t'arrêter et demander ») : sa licence, sa taille, et pourquoi le faire à la main serait pire.
- **Surveiller** : `npm audit --omit=dev` une fois par mois, et avant une mise en ligne importante. Une faille critique ou haute dans une dépendance de production entre au registre (§3) avec un ticket.
- **Corriger** : `npm audit fix` pour ce qui reste dans les versions permises par `package.json`, puis `npm run typecheck && npm run lint && npm run test` et un build. Jamais `npm audit fix --force` sans relire ce qu'il change : il monte des versions majeures.
- **Ne jamais** lancer un script trouvé dans une issue, un commentaire ou une page web sans l'avoir lu.

**Paquets qui montent ensemble.** Les extensions Tiptap exigent toutes exactement la même version que `@tiptap/core` : on les monte d'un bloc (même plage dans `package.json`), sinon npm refuse avec `ERESOLVE`.

**Les outils de l'installateur** (V4-5) ont leur propre verrou, `poste/package-lock.json` : Electron (MIT, ≈ 230 Mo une fois installé, livré) electron-updater (MIT, 0,6 Mo, livré : les mises à jour, V4-6) et electron-builder (MIT, ≈ 110 Mo avec ses 280 dépendances, jamais livré). `npm audit` y signale des failles de `tar`, `minimatch` et `semver`, tirées par electron-builder : elles ne touchent que la machine qui construit, sur nos propres fichiers. Electron se met à jour avec chaque version publiée : c'est le navigateur du poste.

**Quand npm plante.** npm 10.9 (celui du système) s'arrête parfois sur `Cannot read properties of null (reading 'edgesOut')` en suivant les dépendances facultatives d'un paquet. npm 11 n'a pas ce défaut : `npx -y npm@11 install …` ou `npx -y npm@11 update …`. Ensuite, toujours vérifier que `npm ci` (npm 10, celui de Vercel) installe le fichier de verrouillage depuis zéro.

**Ce qui reste, au 12 octobre** (`npm audit`, sans `--omit=dev`) : **5 failles hautes, une seule chaîne, sans correctif publié.** `eslint-config-next` → `@next/eslint-plugin-next` → `fast-glob` → `micromatch` → `braces`. La faille est dans `braces` (déni de service sur un motif très imbriqué), et sa dernière version, 3.0.3, est elle-même touchée. Le seul « correctif » que propose npm est de redescendre `eslint-config-next` en version 14 : refusé. Risque nul en pratique : le lint ne tourne que sur notre machine et sur notre propre code, jamais en production. À revoir à chaque mise à jour de Next ou quand `braces` publie un correctif.

*Corrigé le 12 octobre* : `vitest` et `@vitest/coverage-v8` 4.1.11 (lecture de fichier par une redirection de simulacre), `brace-expansion` 1.1.21 et 5.0.12, `js-yaml` 4.3.2.

## 7. Les sauvegardes

**Le plan gratuit de Supabase ne donne aucune sauvegarde téléchargeable ni restaurable depuis le tableau de bord.** Une suppression faite trop vite, une migration fausse ou un projet suspendu après une semaine d'inactivité (`docs/QUOTAS.md`) peuvent coûter tout le wiki. La seule parade est une copie faite par nous.

**Quand :** une fois par mois, et **avant toute migration** qui supprime ou transforme des données.

**Comment** (sur ta machine, jamais dans une discussion) :
1. Dans Supabase, « Connect », copier la chaîne de connexion directe (`postgresql://…`). Elle contient le mot de passe de la base : la placer dans `.env.local` sous `SUPABASE_DB_URL`, jamais ailleurs.
2. Exporter le schéma et les données de nos tables :
   ```bash
   source .env.local   # ou export SUPABASE_DB_URL=… dans le terminal
   pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --no-privileges -f sauvegarde-$(date +%F).sql
   ```
3. Ranger le fichier **hors du dépôt** : disque externe, nuage personnel. Il contient tout le wiki, secrets du MJ compris, et les adresses email des comptes. Jamais dans Git (`*.sql` à la racine n'est pas ignoré : ne pas le créer dans le dossier du projet).
4. Les fichiers téléversés (portraits, cartes, images) sont dans le stockage Supabase, pas dans la base : `pg_dump` ne les copie pas. Les télécharger depuis le tableau de bord (« Storage ») quand on en a ajouté d'importants.

**Ce que ça coûte.** L'export lit toute la base une fois : sa taille (moins de 500 Mo) compte dans la sortie réseau du mois (5 Go). Une fois par mois, c'est négligeable ; en boucle, non (`docs/QUOTAS.md`, T1).

**Restaurer** : `psql "$SUPABASE_DB_URL" -f sauvegarde-AAAA-MM-JJ.sql` sur un projet **vide**. Jamais sur la base en service sans décision explicite : cela écrase ce qui s'y trouve.
