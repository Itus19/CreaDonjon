# Tester CreaDonjon

**Règle d'or : on ne crée jamais de compte pour tester.** Le projet Supabase sert à la fois à la vraie table et aux tests. Chaque compte créé « pour voir » finit au milieu des comptes des joueuses, et rien ne permet ensuite de les distinguer.

Seule exception : quand c'est la **création de compte elle-même** qu'on teste (`/login` → « Créer un compte », un lien d'invitation). Ce compte-là se supprime tout de suite après, depuis Administration › Comptes, et le compte rendu du ticket le dit.

---

## 1. Les quatre niveaux de test

| Niveau | Quoi | Commande | Base ? |
|---|---|---|---|
| **Noyau** | Les fonctions pures de `src/core` : règles, formules, visibilité, permissions. Tests écrits *avant* le code. | `npm run test:core` (quelques secondes) | non |
| **Lent** | Les fourchettes de réglage de l'histoire du monde, sur trois histoires d'une carte suivie par Git (`*.lent.test.ts`, V4-264). | `npm run test:lent` (40 secondes) | non |
| **Intégration** | Services, repos, RLS contre une vraie base (`*.integration.test.ts`). | `npm run test` | oui, sinon **sautés** |
| **À la main** | L'app dans un navigateur, avec les comptes du Banc d'essai (§3). | `npm run dev` | oui |

**Le banc de partie entière** (V4-262) joue des jours de jeu entiers sans IA, par les vraies routes de l'app, contre une base **locale** seulement (`supabase start`, puis les adresses et clés de `supabase status` dans l'environnement) : `npm run apercu:partie -- --carte <export Azgaar> --jours 100` (`--aide` dit le reste). Il compte ce que coûte chaque tour, range ce qui s'est montré, et écrit une page HTML qui s'ouvre d'un double-clic ; `--avec ancien.json` compare deux relevés. `--regles fichier.json` joue un jeu de règles exporté : sans classes, `--classe` est une origine, un personnage qui canalise cherche un sort puis le lance au combat, et le banc dit si un fait parle encore de classe (V5-50). **Attention** : si l'environnement porte déjà `NEXT_PUBLIC_SUPABASE_URL` et les clés de la base en ligne, `--env-file` ne les remplace pas ; les retirer d'abord (`env -u`), surtout pour les scripts d'ingestion, qui n'ont pas le refus du banc. À relancer après un changement du moteur ou des lectures d'un tour ; dix jours suffisent souvent (4 min). `apercu:coherence` et `apercu:budget` écrivent la même page pour l'histoire seule.

**Le banc court du présent décidé** (V4-364) : `npm run apercu:present -- carte.json` joue dix années après l'histoire, sur dix graines, deux fois (les personnes proches décident, ou penchent un tirage) et compare les guerres, les règnes, les trônes disputés et les conquêtes. Une minute et demie, sans base. À relancer quand on touche à `sim/vivants.ts`, `sim/decideurs.ts` ou aux taux des guerres et des successions.

Avant de dire qu'un ticket est fini : `npm run typecheck && npm run lint && npm run test`. Un test d'intégration sauté n'est pas un test passé : le compte rendu le signale.

### 1 bis. Ce qui a été sauté se lit en fin de suite (V3.2-264)

Un test sauté ne vérifie rien. Après le bilan de Vitest, le rapporteur `src/server/testUtils/sautes/rapporteur.ts` affiche ce qui n'a pas été vérifié, rangé par raison :

- **Configuré, mais la condition manquait au moment du test** : la note de `ctx.skip("…")`. C'est le cas « la variable est posée mais le service ne répond pas » (fournisseur d'IA injoignable, fonction absente de la base).
- **Rien de configuré, variable absente** : les variables `process.env.X` que le fichier lit et qui manquent (`describe.skipIf(!hasCreds)`).
- **Sauté sans raison connue** : ni note ni variable absente, typiquement un `.skip` oublié. Le chemin du fichier est donné.
- Les `todo` sont comptés à part.

Un test qui se saute **pendant** son exécution passe une note : `ctx.skip("fournisseur d'IA configuré mais injoignable (…)")`, jamais `ctx.skip()` muet.

**Décision : en local, un saut n'échoue pas** (une suite ne rougit pas parce qu'un modèle n'est pas lancé). Avec `TESTS_SANS_SAUT=1`, le moindre saut hors `todo` fait échouer la suite : c'est ce que posera une intégration continue, où tout doit être configuré. Le dépôt n'en a pas aujourd'hui.

## 2. Les tests d'intégration : un groupe fixe de 8 comptes

Ils passent tous par `getReusableTestAccount(role)` (`src/server/testUtils/reusableTestAccounts.ts`) : huit comptes `test-pool-…@creadonjon.local` (owner, gm, editor, player, playerB, playerC, outsider, viewer), créés une fois, réutilisés partout.

- **Jamais** de `auth.admin.createUser` dans un test. Il faut un rôle de plus ? On ajoute une ligne dans `ROLE_EMAILS`.
- Un test nettoie **les données** qu'il a créées (mondes, rulesets…), jamais le compte.
- **Seulement ce qu'il a créé, par identifiant** (V3.1-145) : jamais `delete().eq("owner_id", …)`, `created_by`, `gm_user_id` ni un motif de nom. Les comptes sont partagés : une autre exécution (une autre session, un test lancé seul pendant la suite complète) perdrait ses mondes en plein montage. `cleanupCreated` (`src/server/testUtils/cleanupCreated.ts`) supprime les mondes par identifiant (leurs fiches et campagnes suivent), les rulesets par lignée (les versions reforgées comprises) et les journaux d'IA depuis le début du fichier.
- Pourquoi : chaque connexion compte comme un utilisateur actif facturé par Supabase. Les anciens comptes jetables avaient fait déborder le quota.

## 3. À la main : le Banc d'essai

Trois comptes « tag » permanents, dans un monde à eux, **« Banc d'essai »** (`/m/banc-d-essai`, ruleset SRD 5.2.1, créé le 10 octobre) :

| Compte | Rôle dans le Banc d'essai | Sert à tester |
|---|---|---|
| **Testeur MJ** | propriétaire et MJ | outils du MJ, gestion de campagne, « Voir comme » côté MJ |
| **Testeuse A** | joueuse, avec son PJ | la fiche, les jets, ce qu'une joueuse voit et ne voit pas |
| **Testeur B** | joueur, avec son PJ | deux joueurs à la fois : visibilité entre joueurs, initiative, chat |

- **Connexion** : le nom (par exemple « Testeuse A ») et le mot de passe `MANUAL_TEST_PASSWORD` (dans `.env.local`, jamais dans Git). Le script affiche leur numéro (`#1234`).
- **Mise en place**, ou remise à niveau : `npm run test:comptes-manuels`. Le script est idempotent : il ne recrée rien de ce qui existe. Changer `MANUAL_TEST_PASSWORD` puis le relancer change le mot de passe des trois comptes.
- **Les PJ** ont leur fiche, remplie par l'assistant de création le 11 octobre : Testeuse A, Humaine Guerrière 1 Soldat (CA 16, PV 12) ; Testeur B, Nain Clerc 1 Acolyte (CA 16, PV max 11 avec la Ténacité naine, V3.1-121). Elles restent d'une fois sur l'autre.
- **Superadmin** : pour Administration et « Voir comme » côté superadmin, utiliser son propre compte. Aucun compte de test n'est superadmin.
- **Ne jouez pas la vraie campagne avec ces comptes**, et ne testez pas dans le vrai monde de la table : tout essai se fait dans le Banc d'essai.

## 4. Parcours de vérification après un ticket

Suivre la ligne de la zone touchée. Chaque étape doit marcher **et** ne rien afficher de travers (charte, mode clair et sombre, téléphone si l'écran est concerné).

| Zone | Parcours |
|---|---|
| **Connexion** | Se connecter en Testeuse A par nom et mot de passe ; se déconnecter ; un mauvais mot de passe est refusé. |
| **Wiki** | En Testeur MJ : créer une entité, ajouter un bloc, mettre un bloc en visibilité MJ. En Testeuse A : le bloc MJ n'apparaît pas, même dans le code source de la page. |
| **Fiche** | En Testeuse A : ouvrir son PJ, un jet de compétence, un repos court, puis un repos long (PV, emplacements, Inspiration si Humain). |
| **Règles** | En Testeur MJ : créer une fiche maison, la modifier (« Modifier »), vérifier l'avertissement de bloc manquant. |
| **Combat** | En Testeur MJ : lancer une initiative avec les deux PJ ; en Testeur B, dans un second navigateur, vérifier que rien de l'adversaire n'apparaît (la vue joueur du combat arrive avec V3.1-102). Ajouter un PJ au combat exige que sa fiche soit remplie. |
| **Comptes** | En Testeur MJ : « Voir comme » Testeuse A depuis Gestion de campagne, puis revenir. |
| **Solo** | Hors Banc d'essai (mode solo réservé au superadmin) : un tour, en vérifiant que les dés viennent du serveur. |

## 4 bis. Les vérifications faites par Claude

Après un ticket qui touche les droits (RLS, route, compte), **Claude vérifie lui-même** sur la vraie base, sans attendre l'auteur : il lance le test d'intégration du ticket, qui se connecte avec les comptes du groupe fixe (§2), crée son monde de test, vérifie, puis le supprime.

```bash
npx vitest run src/server/services/<ticket>Rls.integration.test.ts
```

- **Sans clé publique dans la session cloud** (`NEXT_PUBLIC_SUPABASE_ANON_KEY` absente), Claude passe la clé service comme simple clé d'API, pour ces fichiers seulement : `NEXT_PUBLIC_SUPABASE_ANON_KEY="$SUPABASE_SERVICE_ROLE_KEY" npx vitest run <fichier>`. Chaque client de ces tests se connecte avec un compte, et c'est la session de ce compte qui fixe ses droits. Une erreur ne peut que faire échouer un refus attendu, jamais le faire passer à tort. Jamais pour toute la suite : d'autres tests utilisent un client non connecté.
- **Après le test**, Claude vérifie qu'aucun monde de test n'est resté.
- Un échec sur un test de droits veut d'abord dire « migration pas appliquée » : Claude le dit, et l'état du registre (`SECURITE.md` §3) reste *en attente*.
- **L'interface** se vérifie dans une **session de vérification** : une session cloud lancée par Claude, qui démarre l'application et la pilote avec Chromium (Playwright) sur le Banc d'essai, avec les trois comptes du §3. Elle exige `NEXT_PUBLIC_SUPABASE_ANON_KEY` dans l'environnement (jamais remplacée par la clé service). Le mode sombre et le téléphone restent à l'auteur.
- **Images de Supabase dans Chromium (session cloud)** : le proxy du bac à sable ré-chiffre le HTTPS, et le Chromium de Playwright ne connaît pas son autorité ; portraits et fonds (URL signées du Storage) ne s'affichent alors jamais. Lancer Chromium avec `--ignore-certificate-errors-spki-list=` suivi des empreintes de clé des seules autorités du proxy, calculées depuis `/root/.ccr/ca-bundle.crt` (`openssl x509 -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`). On fait confiance à ces autorités-là, on ne coupe jamais la vérification (`ignoreHTTPSErrors`).

**Ne vérifier que ce qui est branché.** Beaucoup d'écrans et de règles seront refaits par des tickets V3.1 encore ouverts. Une vérification ne teste donc que **ce que le ticket vérifié a changé**, plus ce dont ce changement dépend directement. Son brief le dit explicitement. Ce qu'elle remarque en passant est trié avant de devenir un ticket :
- l'écran ou la règle est déjà prévu par un ticket ouvert : le constat devient un **critère de ce ticket**, pas un ticket nouveau ;
- rien ne le prévoit : ticket nouveau, en disant si c'est un défaut du code actuel ou un **branchement manquant**.

**Le compte rendu d'une session de vérification.** La session principale ne lit pas le fil d'une autre session, seulement son résumé. Toute session de vérification écrit donc son compte rendu dans `docs/verifications/AAAA-MM-JJ-<ticket>.md` et le pousse sur une branche à part, `claude/verif-<ticket>`, **jamais sur master**. Elle ne touche à aucun autre fichier. La session principale le lit (`git fetch origin claude/verif-<ticket>`), en tire les conclusions (backlog, registre de `SECURITE.md`). La session principale ne peut pas supprimer cette branche (refus du dépôt) : l’auteur la supprime sur GitHub quand il veut, elle ne gêne rien. Le compte rendu dit, pour chaque geste : OK, ou l'erreur exacte (route, code HTTP, message, capture) ; et si un échec vient de l'application ou du pilotage du navigateur.

**Sobriété.** Les tests, les mesures et les scripts consomment les quotas de la vraie table : voir `docs/QUOTAS.md` §3 (T1 à T5).

## 5. Le ménage des comptes

`npm run audit:comptes` liste les comptes **sans rien supprimer**, rangés par origine :
- le groupe des tests automatiques (à garder) ;
- le Banc d'essai (à garder) ;
- les comptes de démonstration ;
- les anciens comptes jetables (supprimables) ;
- les comptes « tag » sans campagne (à examiner) ;
- les comptes actifs.

Les anciens comptes jetables (`@creadonjon.local`, hors groupe des tests et comptes de démo) se suppriment avec `npm run supprimer:comptes-jetables` : liste d'abord, suppression seulement avec `-- --confirmer` ; un compte superadmin ou propriétaire d'un monde est gardé et signalé.

L'email d'un compte ordinaire n'est jamais affiché. **La suppression reste un geste de l'auteur** (Administration › Comptes), ou de Claude sur une liste d'identifiants validée par l'auteur. Un script ne peut pas distinguer un compte « tag » de test d'un compte de joueuse.

**Ménage du 10 octobre.** 69 comptes → 15.
- Supprimés :
  - les anciens comptes jetables `@creadonjon.local`, avec leurs mondes de test ;
  - les comptes de test passés par des liens d'invitation (« Claude… », « Concurrent », « test », « Compte ») ;
  - les doublons d'invitation jamais connectés et sans campagne.
- Fait en SQL dans l'éditeur Supabase, en un seul bloc « tout ou rien ». Les traces facultatives (journal d'IA, auteur d'un bloc…) sont gardées sans auteur ; une trace obligatoire arrête tout et nomme la table.
- Reste à examiner : le monde « ClaudeLand » (test), dont le propriétaire n'était pas visé.
