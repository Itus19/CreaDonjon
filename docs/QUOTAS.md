# Rester dans les plans gratuits (Vercel Hobby, Supabase Free)

**À quoi sert ce document.** CreaDonjon tourne sur deux plans gratuits. Si l'un d'eux déborde, il ne facture rien : **il coupe**. L'app tombe alors pour toute la table, jusqu'au mois suivant ou jusqu'à un passage au plan payant. C'est arrivé une fois : les anciens tests créaient un compte par exécution (`SECURITE.md` §3, 10 octobre). Ce document dit **ce qui est compté**, **ce qui le consomme dans notre code** et **les réflexes à avoir**.

**Quand le lire :**
- avant tout ticket qui ajoute un chargement, une route, un sondage, un abonnement temps réel, des images ou une tâche planifiée ;
- avant de lancer des tests, des mesures ou des scripts contre la vraie base.

Le skill `deleguer` l'impose aux sous-agents.

Les chiffres ont été relevés le 11 octobre 2026 dans la documentation officielle (liens en bas). Ils changent : **relis la source avant de te fier à un chiffre**, et mets ce tableau à jour.

---

## 1. Ce qui est compté

### Supabase, plan Free

| Ressource | Limite | Ce qui la consomme chez nous |
|---|---|---|
| Taille de la base | 500 Mo par projet | Le SRD importé (deux éditions, traductions, blocs), le wiki, le journal de session, `ai_usage_log`, les vecteurs (`pgvector`) |
| **Sortie réseau (egress)** | **5 Go par mois** (+ 5 Go en cache), partagés par toute l'organisation | Chaque réponse de la base vers le serveur Next ou le navigateur : listes de règles, fiches, images du stockage |
| **Journaux ingérés (log ingestion)** | **1 Go par cycle** ; marqué « Upcoming » au tableau d'usage, facturation et restriction annoncées pour début 2027 | Une ligne de journal par requête et par service traversé : passerelle d'API, PostgREST, Auth, Storage, Realtime, Postgres. Les suites d'intégration complètes et les mesures de câblage font les pics (T6) |
| Stockage de fichiers | 1 Go, 50 Mo par fichier | Portraits, images de blocs, fonds de page, cartes |
| Utilisateurs actifs par mois | 50 000 | Chaque compte qui se connecte dans le mois, comptes de test compris |
| Temps réel | 200 connexions simultanées, 2 millions de messages par mois | Le chat, les messages non lus, les jets de dés (un abonnement par onglet ouvert) |
| Fonctions Edge | 500 000 appels par mois | Aucune aujourd'hui |
| Projets actifs | 2 | La vraie table ; aucun projet de test séparé |
| **Inactivité** | **Pause après 1 semaine sans activité** | Rien à faire en jeu ; à surveiller pendant une longue pause de la campagne |
| Sauvegardes | Aucune sauvegarde automatique | Nos exports, faits à la main |

**Au-delà d'une limite**, Supabase prévient par email, puis laisse un délai de grâce. Ensuite il restreint **toute l'organisation**, jusqu'au prochain cycle de facturation :
- projets mis en pause ;
- base en lecture seule ;
- requêtes refusées en HTTP 402.

Il n'y a **pas de second délai de grâce** si l'on déborde à nouveau.

### Vercel, plan Hobby

| Ressource | Inclus par mois | Ce qui la consomme chez nous |
|---|---|---|
| **Appels de fonction** | **1 000 000** | Chaque rendu de page serveur et **chaque appel `/api`** : une fiche de personnage en lançait 44 avant V3.1-62 |
| **Temps CPU actif** | **4 heures** | Le calcul des routes : assemblage du ruleset, fiche dérivée, résolution des blocs |
| Mémoire provisionnée | 360 Go·h | La durée des fonctions × leur mémoire (une route qui attend la base longtemps coûte aussi) |
| Transfert rapide (navigateur ← Vercel) | 100 Go | Pages, scripts, réponses JSON |
| Transfert d'origine | 10 Go | Les réponses qui ne viennent pas du cache |
| Optimisation d'images | 5 000 transformations | Aucune : nous n'utilisons pas `next/image` |
| Déploiements | 100 par jour, un à la fois | Seul `master` se déploie (`vercel.json`, `git.deploymentEnabled`) : une fusion = un déploiement. Plus d'aperçu par branche ni par demande de fusion ; on vérifie en local (`npm run dev`) ou sur le poste. Le 7 décembre, les aperçus avaient épuisé les 100 du jour |
| Durée de construction | 45 min par déploiement | `npm run build` |
| Journaux | gardés 1 heure | Un incident se diagnostique vite, ou pas du tout |
| Usage | **personnel, non commercial** | Aucune publicité, aucun paiement, aucun don détourné en vente |

**Au-delà**, Vercel peut mettre le déploiement **en pause** après un usage « durable » hors limites. En général, il prévient d'abord. La reprise se fait projet par projet, à la main, après avoir réduit la consommation ou changé de plan.

**GitHub** (V4-7) : la page d'accueil demande la dernière version de l'app installée une fois par heure au plus pour tout le portail (60 demandes par heure permises sans compte). Le téléchargement part de GitHub : il ne coûte rien à Vercel ni à Supabase.

## 2. Les réflexes, dans notre code

Chaque réflexe renvoie à une règle déjà écrite ailleurs. Ce sont les mêmes règles : la rapidité et les quotas vont dans le même sens.

**Q1. Moins d'appels `/api`.** Chaque appel est une fonction Vercel (appel compté, CPU, mémoire) **et** plusieurs requêtes Supabase (sortie réseau). Les règles C1 et C2 de `CABLAGE.md` sont aussi des règles de quota : données avec la page, une donnée partagée chargée une fois par écran, demandes simultanées regroupées (`lib/chargement/chargeurParLots.ts`).

**Q2. Pas de sondage périodique sans raison écrite.** Un `setInterval` qui appelle le serveur toutes les 4 s, sur un onglet oublié, fait environ 650 000 appels par mois : les deux tiers du quota Vercel. Préférer le temps réel de Supabase pour ce qui change rarement. Si un sondage est indispensable :
- il s'arrête quand l'onglet est caché (`document.visibilityState`) ;
- il dit son intervalle et sa raison en commentaire.

Aujourd'hui, **plus rien ne sonde** : depuis le 7 décembre (V3.2-245), le solo non plus. *18 octobre* : il lisait `/sheet` deux fois toutes les 4 s (le Jeu pour la demande en cours, la fiche pour elle-même) ; seule la fiche la lit désormais et publie la demande par `SoloContexte`. Par tick : `/sheet`, `/fil`, `/consequences`, soit trois appels au lieu de quatre. *7 décembre* (V3.2-243) : les trois sondages passent par `sonderSiVisible` (`lib/ui/sondageVisible.ts`) : onglet caché, aucun appel ; au retour, une relecture puis le rythme reprend. *7 décembre* (V3.2-245) : les sondages sont retirés. En solo, rien ne change sans un geste de la personne qui joue : l'écran relit la fiche et le fil à l'ouverture, après chaque geste (la colonne qui agit prévient l'autre par `SoloContexte` ; les bandeaux de réaction et de sauvegarde de la coquille, par `lib/ui/signalGeste.ts`), et une fois au retour sur l'onglet (`lib/ui/relireAuRetour.ts`). Un écran laissé ouvert sans y toucher n'appelle plus rien. *26 novembre* (V3.2-27) : `/consequences` n'est plus sondé qu'onglet « Changements » ouvert (toutes les 8 s) ; `/fil` lit en plus la scène (une ligne). Par tick : `/sheet` et `/fil`.

**Q3. Un abonnement temps réel par besoin, refermé au démontage.** Chaque `channel()` ouvert compte dans les 200 connexions simultanées. Un abonnement filtre côté serveur (`filter`) au lieu de recevoir toute une table.

**Q4. Ne lire que les colonnes utiles.** `select("*")` sur une table de règles envoie des blocs entiers et leur prose : c'est de la sortie réseau facturée au quota. Lister les colonnes ; dans une colonne JSON, extraire les seuls champs utiles (`source_raw->name`). Filtrer par type côté base plutôt qu'après réception. Paginer toute liste qui peut grandir.

*Cas réel, 11 octobre* : chaque ouverture de l'Initiative transportait 4,9 Mo (deux fois le texte SRD complet de 1 907 entrées), soit un millier d'ouvertures pour épuiser les 5 Go du mois. Chaque affichage de la fiche d'un Guerrier en transportait autant. Après correction : 65 ko et 10 ko (`docs/CABLAGE.md` §3).

**Q5. Les images restent légères, et ne laissent rien derrière elles.** Les images vont dans le **stockage de fichiers** (1 Go), pas dans la base (500 Mo) : la base n'en garde qu'une ligne de description (`assets`).

*Ce que fait déjà l'app, à garder pour toute image nouvelle.* Tout envoi passe par `uploadAsset` (`src/server/services/assetUpload.ts`), qui, sur le serveur, avec `sharp` :
1. n'accepte que PNG, JPEG et WebP, et refuse un fichier qui n'est pas vraiment une image ;
2. **réduit** l'image à la taille utile de son usage, sans jamais l'agrandir ;
3. la **réencode en WebP**, qualité 85 (perte invisible à l'œil).

| Usage | Côté le plus long | Fichier reçu au plus | Poids typique stocké |
|---|---|---|---|
| Portrait | 640 px | 5 Mo | ≈ 30 ko |
| Image de bloc | 1600 px | 5 Mo | ≈ 170 ko |
| Fond d'écran | 1920 px (+ vignette 64 px en base, ≈ 1 ko) | 5 Mo | ≈ 220 ko |
| Carte | 4096 px, **plus** une vignette de 1600 px | 25 Mo | ≈ 540 + 170 ko |

*Mesuré le 12 octobre* (`sharp` 0.35.5, réglages de l'app) : une carte PNG de 19,6 Mo (5760 px) devient 537 ko ; une photo JPEG de 1,2 Mo devient 28 à 539 ko selon l'usage. À ≈ 200 ko par image, 1 Go tient environ 5 000 images.

*Les réflexes :*
- **Une image nouvelle passe par `uploadAsset`** avec une `maxDimension` choisie pour son affichage réel. Jamais d'envoi direct au stockage, jamais l'original gardé « au cas où ».
- **Remplacer ou supprimer une image efface l'ancien fichier** (`deleteAsset`, qui retire la ligne `assets` *et* le fichier). Un fichier sans ligne qui le désigne est un orphelin : invisible dans l'app, il occupe le stockage pour toujours. Portraits, images de blocs et fonds d'écran le font (V2-L1), les cartes aussi depuis V3.1-128. Une image **partagée** (fiche ou bloc dupliqué) ne s'efface que lorsque plus rien ne la désigne : `deleteAssetIfUnreferenced`, qui compte les références dans tout le monde (ADR 0057).
- **Recenser les orphelins** : `npm run recenser:images-orphelines`, en lecture seule, de temps en temps et avant de s'approcher du quota. **Les effacer** : `npm run effacer:images-orphelines`, qui affiche la même liste et son empreinte, puis `-- --confirmer <empreinte>` pour effacer exactement cette liste (refus si elle a changé entre-temps) ; `--monde <id>` pour un seul monde. Une image de moins d'une heure n'y entre jamais (envoi en cours). Irréversible : sauvegarde d'abord (`docs/SECURITE.md` §7). Le 12 octobre : 19 images, 27,8 Mo sur 31,5 Mo stockés, toutes des essais de carte remplacés, et 12 fichiers sans ligne (0,4 Mo).
- **Effacer un fichier avant sa ligne `assets`**, jamais l'inverse : sans ligne, la règle du stockage rend le fichier invisible et sa suppression ne fait rien, sans erreur (`deleteAsset`, corrigé le 12 octobre).
- **Dupliquer un monde copie ses images** (V3-F3, ADR 0058) : chaque copie occupe de nouveau leur place dans le stockage. Seules les images que le wiki désigne sont copiées ; une copie qui ne sert plus se supprime (« Supprimer le monde » efface ses images).
- **Une image ne part pas dans la base**, ni en `data:` dans une colonne JSON, sauf une vignette de quelques ko : la base est le quota le plus petit.
- **Pas de `next/image`** : son optimisation compte dans les 5 000 transformations mensuelles de Vercel, et l'app réduit déjà ses images à l'envoi.
- **Les images s'affichent par `/api/assets/[id]`**, redirection mise en cache vers une adresse signée : chaque affichage est de la sortie réseau, d'où l'intérêt de fichiers légers.

**Q6. Les valeurs dérivées ne sont jamais stockées** (règle absolue 16). C'est aussi une règle de place : la base reste petite.

**Q7. Les journaux se purgent.** `ai_usage_log`, `session_events`, `dice_rolls` grandissent à chaque partie. Tout nouveau journal dit dans `SCHEMA.md` combien de temps il garde ses lignes, ou pourquoi il les garde toutes.

## 3. Les réflexes, quand on teste et mesure

Les tests, les mesures et les scripts tournent **contre la vraie base**, celle de la table. Ils consomment donc les mêmes quotas.

**T1. Jamais de compte neuf.** Les tests d'intégration utilisent le groupe fixe (`docs/TESTS.md` §2), les vérifications à la main le Banc d'essai (§3).

**T2. Pas de suite complète en boucle.** Une exécution complète de `npm run test`, tests d'intégration compris, fait quelques milliers de requêtes. Pour itérer, on lance le seul fichier concerné, et la suite complète avant de pousser.

**T3. Les mesures de câblage coûtent.** Un passage de `scripts/mesure-cablage.mjs` charge neuf écrans quatre fois : environ 2 000 requêtes à la base. On mesure avant et après une correction, pas à chaque essai.

*Constaté sur le graphique de sortie réseau du cycle 13 septembre - 13 octobre* (4,47 Go sur 5 le 12 octobre) : les jours de mesure et de tests en série font les pics. Environ 1,1 Go vers le 25 septembre, **689 Mo le 11 octobre**, jour de six passages du pilote de câblage et de plusieurs suites complètes, avec des listes de règles qui pesaient encore 2,45 Mo chacune. Un jour d'usage ordinaire ne dépasse pas quelques dizaines de Mo. Le 12 octobre, avec les listes allégées, une journée entière de travail (plusieurs suites complètes, un parcours de 36 pages) est restée sous 100 Mo. **Avant une séance de mesures ou de tests, regarder le compteur du cycle** : au-delà de 80 %, on attend la remise à zéro.

**T4. Les scripts d'import se lancent rarement.** `npm run ingest:srd` réécrit des milliers de lignes, et il efface ce qu'il ne connaît pas : relancer ensuite les scripts qu'il rappelle. On ne le lance que pour une raison écrite.

**T5. Les sessions de vérification se ferment.** Une session cloud qui garde `npm run dev` ouvert ne consomme rien chez Vercel, mais garde des abonnements temps réel et des requêtes vers Supabase. On arrête le serveur à la fin.

**T6. Les journaux suivent les requêtes.** Supabase journalise chaque requête dans chaque service qu'elle traverse : une suite complète ou un passage du pilote de câblage pèse donc aussi sur les journaux ingérés (1 Go par cycle). *Constaté sur le cycle 13 octobre - 13 novembre* : 0,99 Go le 3 novembre, avec des pics de 80 à 140 Mo les jours de travail en série (17-18, 24-26 et 31 octobre), presque rien les autres jours. Avant de corriger quoi que ce soit, regarder dans le *Logs Explorer* quel service domine ; côté Postgres, vérifier `show log_statement;` (attendu `none`), `show log_min_duration_statement;` et `show log_connections;` dans l'éditeur SQL. Ce sont des réglages du projet, pas des migrations.

## 4. Surveiller

- **Une fois par mois, et avant une séance importante** : le tableau d'usage de Supabase (*Organization › Usage*) et celui de Vercel (*Usage*). Repérer ce qui approche 80 %.
- **Supabase prévient par email** quand une limite approche. Un tel email est une **alerte de panne prochaine** : on regarde le jour même ce qui consomme.
- **Une hausse sans raison** se diagnostique avec les outils de `CABLAGE.md` (§2) : quel écran fait le plus de requêtes, quelle route est la plus appelée.

### Ce que consomme un tour de solo, en entier (V4-262)

*Mesuré le 30 décembre* par le banc de partie entière (`npm run apercu:partie`), sur Anteau et 2 000 ans d'histoire, sans récit. Le relevé complet est dans `docs/historique/2026-12-30-banc-de-partie.md`.

- **Un tour ordinaire** (médiane) : 128 requêtes, 59 allers-retours, 912 Ko lus, 56 Ko écrits, 46 ms de moteur.
- **La relecture de l'écran après le tour** en refait presque autant : 106 requêtes et 696 Ko.
- **Les tours lourds** : une arrivée en ville (456 requêtes, 6,6 Mo, jusqu'à 967 requêtes), un changement de saison (120 requêtes, 5,6 Mo lus, 1,4 Mo écrits), un passage d'année (1 194 requêtes, 10,7 Mo lus, 2,8 Mo écrits).
- **En somme** : un tour joué lit environ **260 requêtes et 2 Mo** en moyenne, écran compris (JSON en clair ; ce qui sort de Supabase est compressé). Cent jours font 1 306 tours. Les règles, qui ne changent pas en cours de partie, font le tiers de ce total : c'est le premier endroit où gagner.
- **Le banc lui-même** ne coûte rien en ligne : il refuse toute base qui n'est pas locale. Cent jours joués font 338 000 requêtes et 2,7 Go par passage, qui videraient le plan gratuit en une fois.

### Ce que coûte le journal d'une longue partie (V4-374)

*Mesuré le 30 décembre* contre une base locale, sur 2 500 événements inventés (500 tours, une scène de 21 Ko relevée à chaque tour, comme après cent jours au banc). Avant, chacune de ces lectures demandait tout le journal, et n'en recevait que les mille premiers événements (environ 4,4 Mo).

| Lecture | Quand | Requêtes | Ko lus |
|---|---|---|---|
| Tout le journal | plus jamais dans un tour | 3 | 11 030 |
| Ouvrir le fil, ou remonter de quarante tours | à l'ouverture, au bouton | 2 à 3 | 900 |
| Relire la fin du fil | après chaque geste | 2 | 22 |
| « Annuler ce tour », ouvrir un combat | au geste | 2 | 110 |
| Les quêtes | une offre, une réponse, un tour qui parle à quelqu'un | 1 | 10 |
| L'écran de fin, la relève | une fois | 3 | 1 380 |

### Ce que consomment les règles jouables (V3.1-129 à 132)

- **Ouvrir une fiche de personnage** : une lecture de plus (`entity_active_effects` du personnage), dans la même vague que la fiche et ses blocs.
- **Une activation** (`actions/activate`) : une seule demande, sans lecture en boucle. Lectures : la fiche, le bloc `activation` de la règle, la campagne, le combat et ses participants (signés pour un joueur), un bonus de sauvegarde par cible et par caractéristique. Écritures : l'état de jeu (usages), les effets immédiats et états (une écriture par cible touchée), une ligne par effet qui dure (ou un seul changement signé pour un joueur), le journal.
- **Expiration** : rien en tâche de fond. Elle ne tourne que sur un geste déjà fait — bascule de tour, dégâts, concentration rompue, repos — et lit les effets du combat une fois par geste.
- **Recharge d'une créature** : au plus un d6 et une écriture par instance qui commence son tour avec une capacité dépensée.
- **Éditeur de briques** (V3.1-132) : à l'ouverture, une lecture des ressources déclarées (blocs `resources` de la base et surcharges des variantes) ; à l'enregistrement, une surcharge par bloc changé (trois au plus) et une résolution de la règle dans le ruleset parent.
- **Les options au jet** (V4-211) : rien de plus sur la fiche et en solo (le lot résolu les porte ; les blocs des sorts connus se lisent dans la requête qui lisait déjà leur niveau). À l'écran du MJ, déplier un personnage lit ses aptitudes en trois lectures groupées au plus, gardées en cache par monde.
- **Vue « règles non jouables »** (V3.1-132, MJ, à la demande) : la liste des règles (celle de la barre latérale, deux pages pour le SRD), les types de blocs mécaniques de la base (155 lignes pour le SRD, mesuré le 4 nov. : 0,5 s) et les surcharges des variantes, paginées.
- **Mode solo** (V3.1-132) : le même calcul à l'ouverture de l'écran solo, pour avertir des règles non jouables du personnage ; jamais en boucle.
- **Le point de décision du tour solo** (V3.1-216) : **rien** pour la quasi-totalité des tours — la garde est la fiche déjà chargée (aucune activation à déclencheur de jet : aucune lecture de plus). Quand le personnage en porte une : la scène, le combat en cours et ses participants, les effets du personnage, son état de jeu, et les activations de ses sorts. Écriture : une ligne de `roll_windows` **seulement** si une réaction se propose vraiment ; la reprise rejoue le tour sans relancer de dé, et n'ajoute aucune écriture à un tour ordinaire.
- **Le classement « faut-il un jet ? »** (V3.2-24, ADR 0113) : avant chaque tour libre en campagne, quand un fournisseur est configuré et que le joueur n'a ni corrigé l'action ni saisi de DD. Trois lectures légères (la scène, le combat en cours et ses participants, le nom du personnage) et une ligne de `ai_usage_log` (`solo_classify`). Il ne compte pas dans la limite de 30 appels d'IA par heure (choix de l'auteur, `PURPOSES_HORS_LIMITE`) : un tour libre n'en consomme toujours qu'un, la narration. Une fois la limite atteinte, il est refusé comme les autres appels et le tour retombe sur le lexique. V4-25 : aucun appel ni aucune de ces lectures quand l'IA ne fait que conter (crans sans récit, petit, moyen, et grand sans proposition) ; la question se pose dans le navigateur, sans requête.

### Ce que consomme le fournisseur d'IA par compte (V3.1-224)

- **Un appel d'IA** : **une lecture de plus**, sur `ai_providers`, par sa clé primaire (une ligne par compte). Rien n'est mis en cache : un compte peut changer de fournisseur entre deux tours, et une clé révoquée doit cesser de servir tout de suite.
- **L'écran du compte** : une lecture à l'ouverture de la page, aucun sondage.
- **Aucun appel de vérification** : l'application ne teste jamais le fournisseur « pour voir ». Son état se lit du dernier tour joué (V3.2-3).

### Ce que consomme l'app installée (V4-4, ADR 0187)

- **Une signature demandée au portail** : un appel Vercel, une vérification de session et deux à trois lectures légères (la campagne, les rôles). Seulement quand une réaction est possible en combat, ou pour un jet signé à la table ; rien pour un tour ordinaire.
- **Un démarrage** (V4-5) : huit questions à la base, sans une ligne en réponse, pour savoir si elle a les migrations attendues. Rien ensuite.
- **Le reste** ne passe plus par Vercel : le poste parle à la base directement. Les clés d'IA se lisent sur le disque, sans requête.

### Ce que consomme le RAG sur le wiki (V3.2-261, ADR 0143)

- **Sans modèle d'embedding déclaré** : une lecture de plus par tour (les fournisseurs du compte, pour constater qu'il n'y en a pas), deux avec le pas d'indexation. Rien d'autre.
- **Avec un modèle d'embedding** : par tour, un appel d'embedding (journalisé, hors limite de débit, sans lecture de la fenêtre), la recherche (`match_chunks`), une lecture des blocs trouvés et une des découvertes. Après la réponse : deux lectures de synchronisation quand rien n'a changé, une lecture de la file, et quand elle a du travail un appel d'embedding, une écriture des vecteurs (un upsert) et une suppression dans la file. Compter une dizaine de requêtes par tour.
- **La première indexation** d'un monde lit toutes ses fiches et ses blocs texte, par pages de mille, puis encode seize chunks par tour. Chaque partie solo copie son monde : son index se refait dans la partie.
- **La place** : un chunk pèse ≈ 4 ko de vecteur et ≈ 1 ko de texte ; un monde comme Anteau (76 blocs) ≈ quelques centaines de chunks, soit de l'ordre du mégaoctet par partie avec l'index.

### Ce que consomme un monde par partie (V3.2-89, V3.2-90, ADR 0126)

- **La taille d'une copie**, *mesurée le 28 novembre* sur le JSON des lignes copiées (fiches, blocs, relations, révisions), avant compression de Postgres : la carte **Anteau** importée (G-7b : 84 fiches, 76 blocs, 74 relations) pèse **≈ 370 ko**, dont 208 ko pour le bloc réservé au MJ qui garde toute la carte et 120 ko pour la chronique ; **Faerûn** (68 fiches, 148 blocs) ≈ 260 ko ; le **Banc d'essai** (150 fiches) ≈ 210 ko. Avec les index, compter ≈ 0,5 Mo par partie : les 500 Mo de la base tiennent quelques centaines de parties à côté du SRD. Les images du wiki sont copiées aussi (ADR 0058) : une carte ≈ 0,7 Mo de stockage par partie.
- **La géométrie de la carte** (V3.2-141, ADR 0133), *mesurée le 5 décembre* : un monde importé d'Azgaar depuis ce ticket porte en plus un bloc MJ `map_geometry` de **≈ 441 ko** pour Anteau (4 741 cellules), copié avec chaque partie. Compter ≈ 1 Mo par partie avec les index : la base tient encore quelques centaines de parties. L'import envoie ≈ 0,8 Mo en une requête (limite de Vercel : 4,5 Mo). Ouvrir la fiche de la frise côté MJ charge ce bloc, comme le monde généré ; la carte dessinée (V3.2-142) le lira une fois à l'ouverture.
- **Les traits et le portrait d'un PNJ** (V4-31, V4-26), à tous les crans : trois lectures par tour (le droit, la scène, les blocs des présents). Puis, une fois par PNJ, une lecture de ses attaches (V4-32 ; deux de plus s'il vient d'une autre ville) et une création de bloc avant le récit (deux pour une personne sur quatre), et après la réponse un appel de modèle court (deux s'il est refusé, aucun sans fournisseur) et une création de bloc.
- **L'air de famille** (V4-33) : quand un présent reçoit ses traits (une fois par personne), **une lecture** des relations de famille du monde, et deux de plus si un parent est connu ; de même à l'écriture de son portrait, avec les découvertes. Rien les autres tours. Une relève par un enfant : une dizaine de lectures et une écriture ; une absence : autant, plus une écriture par naissance.
- **La frise de l'histoire simulée** (V3.2-193), *mesurée le 7 décembre* sur le JSON des entrées de la fiche `world_timeline` d'Anteau, maisons et usurpations comprises : le tamis garde au plus **1 300 événements** (`PLAFOND_PAR_DEFAUT`), soit **1 363 entrées et ≈ 380 ko à 300 ans, 1 338 et ≈ 363 ko à 1 000 ans, 1 336 et ≈ 381 ko à 2 000 ans**, sous le plafond de 400 ko par partie. La cible de 1 500 événements donnait ≈ 435 ko : on a baissé le plafond plutôt qu'ajouter une table. Le journal complet (5 500 à 22 500 événements) n'est jamais écrit en base.
- **Le résumé de l'histoire** (V3.2-193, `generated_world.history`), *mesuré le 7 décembre* pour Anteau : **≈ 86 ko à 300 ans, ≈ 90 ko à 1 000 ans, ≈ 148 ko à 2 000 ans**, sous la cible de 150 ko. Les villes en pèsent les quatre cinquièmes. Pour tenir, les fléaux s'écrivent à plat et par rang de genre, un peuple compte dès 5 %, et une rancune par paire d'États et par ville. Ce bloc est déjà lu par la carte, les voyages et la révélation des lieux : chacune de ces lectures porte ces octets en plus. Le tamis des rancunes le lit aussi, en une lecture de plus au rattrapage d'une ville tirée d'une carte.
- **La section « Histoire » du wiki** (V3.2-194) : un bloc `text` réservé au MJ par page d'État et de ville notable, écrit dans le même lot que les autres blocs de l'import, donc sans écriture de plus. À la découverte d'une ville, son bloc Histoire part dans la même écriture que son bloc Ville, avec une lecture de plus : la frise du monde, une fois par geste. Depuis la deuxième partie du ticket, les ruines à une journée de marche (dix au plus par arrivée) et les royaumes disparus qu'elles nomment naissent dans la même création de pages, le même lot de blocs et la même mise à jour de la carte.
- **Le présent de l'histoire** (V3.2-195, `generated_world.history.present`), *mesuré le 7 décembre* pour Anteau : **≈ 6,3 ko à 300 ans, ≈ 6,6 ko à 2 000 ans** (une centaine de villes touchées par une famine, une épidémie ou des réfugiés, les États vivants, les régions). Le résumé passe ainsi à **≈ 155 ko à 2 000 ans**, un peu au-dessus de la cible de 150 ko. Les peuples et le climat du présent sont recopiés dans le bloc Ville à l'import, si bien que les occupants et la météo ne relisent rien. Le présent de chaque ville (stabilité, fléaux, réfugiés, guerre) est posé sur le bloc Ville de sa page, quelques dizaines d'octets, si bien que régime, événements et rumeurs ne lisent rien de plus.
- **L'instantané de la simulation** (V3.2-196, `versInstantane`), *mesuré le 7 décembre* sur Anteau : **≈ 305 ko de JSON à 300 ans, ≈ 312 ko à 2 000 ans** (nombres à trois chiffres utiles, mémoires du récit d'avant le présent vidées), soit **≈ 43 à 53 ko compressé** (gzip). Au-dessus de la cible de 200 ko en clair : il sera donc gardé compressé (≈ 70 ko en base64), ce que fait la deuxième partie du ticket. Le temps : un an d'après le présent ≈ 27 ms, dont ≈ 1 à 5 ms pour le pas lui-même et le reste pour la mise en route (copie de l'état, index du monde, tableaux de travail) ; dix ans d'un coup ≈ 40 à 80 ms (`avancerDesAnnees` met le contexte en route une seule fois). Lire ou écrire l'instantané : ≈ 5 ms.
- **L'instantané gardé et les absences** (V3.2-196, deuxième partie), *mesuré le 7 décembre* sur Anteau : l'instantané compressé pèse **≈ 58 ko en base64 à 300 ans, ≈ 70 ko à 2 000 ans** dans le bloc `generated_world` (champ `simulation`), compressé dans le navigateur à l'import et relu par le serveur à chaque absence. Une absence (`vivreLAbsence`, dans la route de la relève) prend **≈ 50 à 105 ms** pour 1 à 25 ans, et ajoute à la frise **≈ 3 entrées par an** (≈ 9 ko pour dix ans, ≈ 22 ko pour vingt-cinq). Requêtes en plus de celles d'avant : **trois lectures** (les blocs « Ville » des villes qui ont leur page, leurs `part_of`, celui du lieu de la scène) ; les écritures restent une frise, un monde généré (avec l'instantané), une par ville à page dont la population change, deux par ville à page qui change d'État. Une fois par mort, sur demande. **L'année de jeu** (troisième partie) : chaque tour qui fait passer un jour lit le calendrier du monde (une lecture) ; quand l'année change, le même chemin que l'absence s'exécute une fois (≈ 50 ms de calcul ; deux lectures du monde, trois du wiki, puis une écriture du monde généré, une de frise, une par ville à page dont le bloc change, et une par page dont la section « Histoire » s'allonge), soit une fois par année de jeu.
- **Le rattrapage d'une ville à l'arrivée** (V3.2-201), *mesuré le 7 décembre* sur Anteau : à chaque arrivée dans une ville (`setScene`) et à chaque jour qui passe (`turnLoop`), une lecture du calendrier ; **rien de plus tant que la saison de la ville n'a pas changé depuis la dernière visite**. Sinon, une fois par ville et par saison : **deux lectures** (la fiche de la frise et ses blocs), un calcul de ≈ 15 ms (rattrapage) et ≈ 5 à 17 ms (comparaison avec la visite), puis **au plus deux écritures** (le monde généré avec l'instantané, ≈ 60 à 72 ko en base64 ; la frise, quelques entrées). L'instantané garde désormais les fléaux des trois dernières années de chaque ville (≈ 1 ko de plus compressé). La dernière visite de quarante villes au plus vit dans la scène (≈ 150 octets chacune), sans lecture de plus. **V4-286** (*mesuré le 30 décembre* sur Anteau, 2 000 ans) : les villes à trois jours de route (dix au plus) rattrapent au même pas, dans le même calcul (≈ 29 ms en médiane, autant qu'une ville seule : l'instantané et l'index se font une fois) et la même écriture de la saison ; une voisine déjà à jour ne récrit rien en y arrivant, sauf sa page (une lecture, deux écritures au plus) quand sa famine ou son épidémie a changé.
- **Le monde généré rangé par rythme** (V4-285, ADR 0215), *mesuré le 30 décembre* sur Anteau à 2 000 ans. Avant, un seul bloc `generated_world` de **1 350 ko** était récrit en entier à chaque saison rattrapée, à chaque page née et à chaque année. Après, il y a trois blocs. La carte, soit le monde et le résumé sans son présent, pèse **940 ko** et ne s'écrit qu'à l'import et au passage d'année. Les pages pèsent **5 ko** et s'écrivent seules quand une page naît. La saison, soit le présent (181 ko) et l'instantané (223 ko), pèse **404 ko** et s'écrit seule à chaque saison. Une saison écrit donc 404 ko au lieu de 1 350 ; une page, 5 ko au lieu de 1 350 ; une année, les deux grands blocs, une fois. Les lectures sont les mêmes qu'avant : une requête rend les trois blocs, et la carte du joueur ne lit pas la saison. Un monde d'avant se range à sa première écriture : il faut deux insertions de bloc, une fois par monde. **La cible de 150 ko du résumé est récrite** : le résumé hors présent pèse 251 ko, dont 151 ko pour les villes. Il n'est plus récrit qu'une fois par an. Le rogner demanderait d'amputer la mémoire des villes, ce qui sera un autre ticket si une mesure de lecture le demande.
- **Un monde au présent libre** (V4-266), *mesuré le 31 décembre* sur deux cartes générées : l'export grossit de 12 à 23 % (3 531 → 4 353 ko pour la plus grande) et la création écrit plus de fiches (120 → 278) et de blocs (236 → 473), par les mêmes insertions en lot. Une seule fois, à la création de la partie. En jeu : aucune requête de plus, les frontières se calculent à la lecture de la carte (11 à 85 ms).
- **La fiche de la frise ne fait pas de révision quand le moteur l'écrit** (V4-260) : chacune recopiait le monde entier dans `entity_revisions` (≈ 220 ko en base, *mesuré le 30 décembre*), à chaque saison de ville, année de jeu, route ou lieu découvert. `updateBlockContent` reçoit `sansRevision` ; **toute nouvelle écriture du moteur sur cette fiche le pose aussi**. Un geste du MJ garde sa révision. Une lecture de fiche, une de ses blocs et une insertion de moins par écriture. Purge des anciennes, à lancer à la main dans l'éditeur SQL (garde la première et la dernière de chaque monde, irréversible) :

  ```sql
  with rangees as (
    select r.id,
           row_number() over (partition by r.entity_id order by r.revision_number) as depuis_le_debut,
           row_number() over (partition by r.entity_id order by r.revision_number desc) as depuis_la_fin
    from entity_revisions r
    join entities e on e.id = r.entity_id
    where e.entity_kind = 'world_timeline'
  )
  delete from entity_revisions
  where id in (select id from rangees where depuis_le_debut > 1 and depuis_la_fin > 1);
  ```

- **La frise filtrée et la carte à une date** (V3.2-198), *mesurée le 7 décembre* sur Anteau : **aucune requête de plus**. Le filtre par famille trie des entrées déjà chargées ; la carte à une date lit le résumé de l'histoire et la géométrie que la fiche de la frise charge déjà. Chaque année du curseur coûte ≈ 1 ms (état du monde) et ≈ 3 à 5 ms (vue de la carte) dans le navigateur, rien côté serveur.
- **Le bouton « MJ »** (V4-19) : une question relit la scène comme un tour au même cran (page du lieu, personnage, météo ; l'embedding au cran `grand` seulement). Rien hors d'un clic, et rien ne s'écrit que la note.
- **Ce que font les présents** (V4-21) : hors combat, un tour lit la scène, la graine, les derniers `rule_application` et six lectures groupées sur les présents (rien de ces six sans personne), et écrit un événement quand quelqu'un fait quelque chose. La scène ne se réécrit que si un air change (toutes les trois heures de jeu), une fiche ou un inventaire qu'une fois par personne. En échange, le récit n'écrit plus après coup (humeurs, notes, façades, détails de pièce) et un figurant ne demande plus un second appel à l'IA.
- **Ce que disent les présents** (V4-22) : une lecture groupée de plus par tour avec des présents (`npc_knowledge`), qui remplace celle que faisait le contexte du récit. Le reste ne se lit que si la phrase ou un présent le met en jeu : les absents (six lectures) quand on demande où est quelqu'un, les lieux voisins pour un rendez-vous, les rumeurs déjà entendues, et pour une légende les seuls champs `history->legends` du monde (quelques ko, jamais la carte) et le texte de la page de la ville.
- **Les gestes du personnage** (V4-23) : rien pour une phrase sans geste, ni pour un jet qui n'en porte pas. Sinon les noms, les surnoms et l'état des présents en trois lectures groupées (quatre en combat), les cinq derniers tours si plusieurs personnes sont là, les souvenirs de la personne pour un bienfait, puis l'écriture des souvenirs et du haut fait. Le surnom ne lit rien de plus que les rumeurs déjà chargées.
- **Les suites d'un jet** (V4-242) : un tour à jet lit et écrit maintenant ce qu'un tour sans dé faisait déjà (`apresTour.ts`), une fois par geste, plus le réglage du récit. Les faits de ces suites coûtent un événement de journal, seulement quand il y en a, et une lecture de plus quand un récit est demandé après coup. Depuis V4-303, le même événement garde aussi ce que le monde a fait du tour (route, faim, poison, vol, repos) : un tour où le monde bouge écrit donc un événement de quelques centaines d'octets, un tour calme n'écrit toujours rien.
- **La scène dite par le moteur** (V4-226) : aucune lecture pour un tour ordinaire. En entrant quelque part, le nom du lieu ; en entrant ou quand l'heure de jeu a changé, la météo (quatre lectures) ; le nom des personnes parties, s'il y en a. Le texte voyage dans l'événement des présents, déjà écrit ; un tour calme n'en écrit pas, sauf une fois quand la météo perçue change.
- **La conversation par sujets** (V4-228) : rien pour une phrase qui ne parle à personne. Sinon, quatre lectures pour reconnaître le sujet, puis une douzaine, groupées, sur ce que la personne sait (relations, pages, intrigues, réputation) ; la famille, les légendes et les proches seulement pour leur sujet. Les mêmes lectures se refont au moment de jouer, dans le même tour. En échange, aucune parole n'est tirée ce tour-là. S'écrivent : une ligne de mémoire, un témoignage, les noms appris, une attitude, la scène. La liste seule n'écrit rien. V4-230 : après un échange, la liste se relit dans la même réponse (une douzaine de lectures groupées de plus) ; l'écran n'envoie rien pour l'obtenir, et relit la page seulement si le wiki a gagné quelque chose.
- **Le savoir comme monnaie** (V4-275) : trois lectures groupées de plus quand la personne à qui l'on parle est reconnue, aucune sinon. Ouvrir une sous-liste n'écrit rien. Une vente écrit la bourse, le savoir de l'acheteur, et, si la personne vendue l'apprend, un haut fait et un tort. Une recette accordée lit la liste des objets magiques, puis quarante fiches d'un coup.
- **Les quêtes du tour** (V4-24) : à chaque tour, la campagne, la scène et les quêtes du monde (trois lectures). Une étape à vérifier ajoute une lecture par sorte de fait (le sac, les morts, les affaires de la ville). Parler à quelqu'un ajoute les noms, les surnoms, le réglage et les attitudes, puis les affaires si cette personne peut demander de l'aide, et le journal pour savoir ce qu'elle a déjà offert. Tirer une petite quête lit les gens et les lieux autour (une dizaine de lectures), seulement quand elle tombe. Une case cochée : une requête, qui fait relire la fiche et le fil, pas la page. En échange, le récit n'écrit plus de quête après coup.
- **Les faits qui pèsent** (V4-220) : rien à un tour ordinaire. Un tour qui déplace de l'argent, brûle des réserves ou passe la nuit avec une contagion ajoute une lecture (le calendrier), deux pour la contagion ; la scène s'écrivait déjà. Une fois par année de jeu, trois lectures de plus, sept au pire (le personnage a tué quelqu'un), et une écriture par ville dont le régime change. Une saison où une famine ou une épidémie commence ou finit dans la ville du personnage : une lecture et deux écritures.
- **Le trafic des routes** (V4-214) : aucune lecture de plus en voyage. L'instantané de l'histoire est dans la carte que chaque tour de route lit déjà ; il n'est décompressé qu'au départ (ou à un changement de cap). La page d'une route naît avec un bloc de plus. La première halte à un relais écrit sa page (deux insertions), relit la carte et la réécrit une fois ; ensuite, une relecture de la carte par halte. L'instantané grossit de trois nombres par lien de terre.
- **Les gens qui passent** (V4-215) : une lecture de plus (le calendrier du monde), à l'arrivée dans un lieu d'une ville qui a une foire ou un pèlerinage, et une au départ d'un voyage quand quelqu'un passe sur son chemin. Croiser un groupe écrit la scène une fois de plus, et le laisser derrière aussi. L'instantané grossit de deux nombres par ville, la scène en voyage de quelques centaines d'octets par tronçon.
- **Les bandes** (V4-216) : aucune lecture de plus en voyage ni en ville. Une embuscade par une bande relit la scène une fois ; un chef recroisé ne crée pas de page. Un combat fini où des gens d'une bande sont morts ajoute trois lectures (la scène, la partie, le calendrier) et une écriture. L'instantané grossit d'environ 200 octets par bande vivante, soixante-quatre au plus.
- **Le tamis du présent** (V4-222) : aucune lecture de plus à un tour où rien ne se présente. Un fil montré ajoute une lecture (la graine), puis une relecture et une écriture de la scène, trois fois par jour de jeu au plus ; une demande d'aide ajoute les lectures d'une offre de quête. La scène grossit d'environ 5 ko au pire (vingt-quatre faits, vingt fils montrés), dans les lectures et écritures qui existaient. Les rumeurs des autres villes gardent leurs deux lectures par semaine de jeu, qui ont lieu maintenant aussi dans un lieu sans vie calculée.
- **Le cran conseillé du récit** (V4-17) : quand le réglage « Le récit » s'affiche, **deux lectures** de six lignes au plus (`ai_usage_log` et le seul champ `mesure` des derniers récits du compte) ; rien pendant un tour. Aux crans `petit` et `moyen`, le tour n'appelle plus le modèle d'embedding ni le portrait d'un PNJ.
- **Les prix au marché de la ville** (V4-85) : quand la carte d'un lieu porte une offre qui suit une denrée, dans une ville de la carte, **une lecture légère** de plus (l'identifiant et la version du monde généré, sans son contenu) à chaque affichage de l'écran solo, chaque tour, chaque récit et chaque lecture de la page du lieu ; la page du wiki lit aussi le lieu et les `part_of` du monde, y compris pour une joueuse ou par un lien de partage (ADR 0185). Le monde généré lui-même (**≈ 660 ko** pour Anteau, *mesuré le 25 décembre*) ne se relit que si sa version a changé ou au réveil d'une instance du serveur ; le calcul (≈ 40 ms) reste en mémoire, quatre mondes au plus. Le tirage d'une carte ne lit plus la frise ni la carte du monde.
- **Le comptoir des denrées** (V4-86) : dans une ville de la carte, la barre du solo lit la version de la carte du monde (la lecture légère de V4-85) dès que le sac tient un objet qui a un prix, ou devant un comptoir. Devant un comptoir seulement (un marché de jour, une personne qui fait commerce), une lecture de plus : les blocs « Cours connus » du monde, en une requête. Après le tour, devant un comptoir : la scène, le bloc de la ville, et une fois par jour et par ville une écriture. Une rumeur de prix (à l'arrivée dans une auberge, une taverne ou un marché, six fois sur dix ; ou demandée) lit le calendrier et la graine, puis écrit une ligne sur la page de la ville citée, née au besoin. Hors d'une ville de la carte : rien.
- **La récolte** (V4-76) : seulement au tour où la phrase cueille, chasse, pêche ou cherche de quoi manger. Quatre lectures (la carte du monde, les réglages, les lieux qui en contiennent d'autres, au plus une page), puis, si l'on trouve quelque chose, trois lectures (la page du lieu, les blocs « Espèce » du monde, le bloc du lieu) et quelques écritures : le sac, le bloc du lieu, une page par espèce nouvelle. La page garde tout : deux récoltes du même jour au même endroit ne créent rien de plus.
- **Une plante du sac** (V4-77) : goûter, étudier, montrer ou manger ne lit la base qu'au tour où la phrase le dit et où le sac porte une chose cueillie (le sac, ses secrets, les blocs « Espèce » du monde) ; le repas du soir, seulement s'il manque des rations. Écritures : le sac, et la page et le lieu si une plante prend son nom.
- **La carte qui suit le pays** (V4-80) : quand une carte tirée ou un étal se lit, deux petites lectures de plus que son prix : le calendrier du monde, et la graine de la partie (en jeu) ou la dernière scène du monde (page du wiki). Un monde sans carte générée lit une fois les blocs « Ville » des lieux parents. Une carte saisie à la main n'en lit aucune. Rien n'est écrit : la carte de la semaine se recalcule.
- **Les politiques de prix** (V4-87) : la page d'un lieu, dans le wiki, lit une fois de plus les blocs « Ville » de ses lieux parents quand sa carte suit une denrée (en jeu, rien : la scène les porte). L'arrivée d'un voyage lit le bloc « Ville » de l'arrivée ; l'inventaire et la monnaie seulement s'il y a un péage. Devant un comptoir, une fois par jour, ou en demandant la loi, une écriture de facettes, seulement si l'État règle quelque chose ici.
- **Le marché noir** (V4-88) : rien sans une phrase qui le cherche. Une recherche lit la scène, la version de la carte et la réputation dans la ville ; la première rencontre fait naître une page, et une fois par mois de jeu lit le catalogue des objets et quatre fiches. Un échange vu, ou une fouille réussie par la garde, écrit un haut fait et une facette. L'arrivée dans une ville qui interdit une denrée lit l'inventaire.
- **Le marché des connaisseurs** (V4-102) : à la lecture de la barre, rien de plus (les fiches du sac y sont déjà), sauf une lecture groupée des sorts inscrits si le sac tient un parchemin de sort. Estimer relit la fiche du personnage une fois. Chercher quelqu'un : la carte gardée en mémoire (V4-85), la graine de la partie, les hauts faits ; à la rencontre, une page, deux blocs et la fiche de règle du PNJ. Sa réserve se tire une fois par mois de jeu, et une commande une fois : la liste des objets du ruleset (une dizaine de requêtes), puis une à douze fiches en un lot.
- **La nature dans l'histoire** (V4-79), *mesurée le 27 décembre* sur Anteau : aucune requête de plus. Le résumé de l'histoire gagne **≈ 9 ko** (≈ 134 ko à 300 ans, ≈ 195 ko à 2 000 ans, mœurs comprises) ; l'instantané garde trois nombres de plus par ville et par région.
- **Les langues dans l'histoire** (V4-380, V4-381), *mesurées le 31 décembre* sur Anteau à 1 000 ans, au seul réglage `langues` « nées du monde » : aucune requête de plus. Le résumé garde **≈ 9 ko** de langues, l'instantané **≈ 36 ko** de plus (**≈ 9 ko** compressé), naissances et morts de langues comprises (V4-381). Aux autres réglages, rien.
- **L'empreinte magique d'une contrée** (V4-98) : calculée de la carte du monde gardée en mémoire, rien de stocké. Une heure de récolte ou de traque : la version de la carte en plus (une ligne), et la page du lieu seulement si la terre est nettement marquée. Sonder la terre ou interroger quelqu'un : la version de la carte, les lieux parents, au plus deux lectures pour les présents, puis une lecture et une ou deux écritures si le personnage apprend quelque chose. Toute autre phrase : rien.
- **Les plantes altérées** (V4-99) : aucun appel de plus en cueillant (la carte et les pages d'espèces sont déjà lues). Une phrase qui vise un pied altéré du sac : le sac et ses secrets (deux lectures, une écriture) ; l'apprendre, la page de l'espèce (une lecture, une écriture) ; s'en servir, les porteurs et leurs effets comme une dose bue. Manger un pied encore étrange avec la faim activée : une lecture des secrets de plus.
- **Les bêtes altérées** (V4-100) : aucun appel de plus. L'empreinte de la contrée se calcule d'après la carte déjà en mémoire (0,5 ms), sur la route, la nuit et à la traque ; leurs restes s'estiment sans lire de fiche.
- **Les terres perdues et les fossiles** (V4-101) : calculés de la carte déjà en mémoire, rien de stocké. Une phrase sur les os (fouiller, demander, étudier, montrer) : la version de la carte et les lieux parents, puis le sac et la page du lieu seulement si l'on trouve ou apprend quelque chose ; demander ou montrer, au plus deux lectures pour les présents. Battre le pays : la page du lieu, une seule fois par site. Toute autre phrase : rien.
- **Les denrées altérées** (V4-103) : calculées avec l'abondance, de la carte déjà en mémoire (moins d'une milliseconde), rien de stocké. À la carte d'une auberge et dans les rumeurs, aucun appel de plus. Ouvrir un lot : le sac et ses secrets (deux lectures, une écriture) ; boire ou manger une portion : comme un pied altéré.
- **Les substances et la dépendance** (V4-218) : les fiches du ruleset se lisent une fois (quelques lectures), puis restent cinq minutes en mémoire du serveur, comme les états ; seulement devant qui en vend, devant une personne qui consomme, ou quand la phrase en prend une. Une prise : la scène, les porteurs, leurs effets et le sac (lectures), le sac et un ou deux effets (écritures). Le jet de l'aube suit les afflictions, sans lecture de plus. L'état d'un PNJ se recalcule, rien n'est écrit. Les trois sorts qui soignent lisent les porteurs et les effets de leur cible.
- **La nature à raconter** (V4-81) : à chaque récit d'une scène dehors, hors combat, la version de la carte (gardée en mémoire), les réglages de la partie et, hors d'un voyage, les lieux parents ; loin des rues, les pages d'espèces du monde en plus (une lecture). Dedans, en mer ou en combat : rien.
- **Les bêtes de la contrée** (V4-78) : sur la route, aucune lecture de plus (un calcul par bout de tronçon). Un sommeil dehors lit la version de la carte du monde (la lecture légère de V4-85) et les `part_of`. Une traque, au tour où la phrase la dit : les lectures d'une récolte, la partie et la table de budget ; une piste trouvée, la fiche de règle, puis la page de la bête et le combat, comme une rencontre de la route. La fin d'un combat lit la scène une fois, et ne l'écrit que si des bêtes en étaient. Dépecer : le sac, et les pages de l'espèce et du lieu. Au changement de jour : rien si le sac n'a pas de viande gâtée.
- **La violence racontée** (V4-390) : au cran sobre, aucune lecture de plus. Aux deux autres, un tour de combat où un coup est grave ou abat lit les lignes touchées et leurs fiches (deux requêtes). À la fin d'un combat qui laisse un corps ou un blessé, à tout cran : le journal du combat (200 événements au plus), les fiches, la scène relue puis écrite. Entrer là où il y a un corps lit les facettes du lieu, déjà lues à la première visite. Un lieu d'aventure neuf écrit la scène une fois de plus, une fois sur deux.
- **L'intime** (V4-388) : rien pour une phrase sans geste intime. Une avance lit le réglage du récit, les noms et surnoms des présents, puis quatre lectures groupées ; une réponse qui touche écrit un à trois souvenirs. Scènes intimes permises, parler à quelqu'un coûte ces mêmes lectures une fois par personne et par jour de jeu.
- **Les figures de l'histoire** (V3.2-200, première partie), *mesurées le 7 décembre* sur Anteau : au plus une figure pour dix entrées de frise, soit **130 figures**, gardées en tuples dans le résumé (`generated_world.history.figures`) : **≈ 14 ko**, ce qui porte le résumé à **≈ 104 ko à 300 ans, ≈ 107 ko à 1 000 ans, ≈ 165 ko à 2 000 ans** (au-dessus de la cible de 150 ko, comme depuis V3.2-195). Le tirage se fait après la simulation, en quelques millisecondes ; aucune requête de plus : les noms entrent dans les entrées de frise déjà écrites.
- **Les pages des figures** (V3.2-200, deuxième partie) : à l'arrivée dans une ville (et au geste « révéler » du MJ), les figures de cette ville, des villes et des ruines qui naissent avec elle naissent aussi, **six au plus**, dans la même création de pages, le même lot de blocs (infobox et « Histoire »), le même lot de liens et la même mise à jour de la carte (`figurePages`). Une figure vivante reçoit en plus sa fiche allégée et son équipement : **une lecture de fiche de règle et deux créations de bloc par figure vivante**, une fois. Ensuite rien : une figure ne renaît pas.
- **Les religions de l'histoire** (V3.2-199, première partie), *mesurées le 7 décembre* sur Anteau (24 religions) : la couche coûte **≈ 30 ms à 300 ans, ≈ 55 ms à 1 000 ans, ≈ 110 ms à 2 000 ans** dans le calcul (navigateur ou Web Worker), et l'instantané gardé passe de **≈ 70 à ≈ 77 ko** en base64 (les parts de religions de chaque ville). Aucune requête de plus : les schismes et les changements de religion d'État entrent dans la frise déjà écrite.
- **Les légendes** (V3.2-199, deuxième partie), *mesurées le 7 décembre* sur Anteau : au plus 60, en tuples dans le résumé (`legends`) : **≈ 0,3 ko à 300 ans, ≈ 1 ko à 1 000 ans, ≈ 3 ko à 2 000 ans**. Tirées après la simulation, en quelques millisecondes ; aucune requête.
- **Les artefacts** (V3.2-199, V4-51) : 126 au plus, *mesurés le 28 décembre* sur Anteau : ≈ 2 ko en 300 ans, ≈ 11 ko en 2 000 ans dans le résumé. En prendre un lit la carte et les fiches de son genre (une lecture groupée), écrit son secret, le sac et, la première fois, sa page ; découvrir sa nature relit et réécrit un bloc. Le rattrapage hebdomadaire d'une ville lit en plus le sac du personnage (une lecture). À l'arrivée, ceux du lieu naissent dans la même création de pages, le même lot de blocs et de liens et la même mise à jour de la carte (`artefactPages`), **quatre au plus** ; ensuite rien.
- **Les lieux d'aventure** (V4-43), *mesurés le 27 décembre* sur Anteau : ≈ 200 en tuples dans le résumé (`places`), ≈ 15 ko. Une rumeur ou une question sur les environs lit la carte (deux lectures) ; la première fois, une page, ses trois blocs en une écriture et la carte mise à jour. Chaque changement de lieu lit une fois les blocs `infobox` et `rooms` de la page d'arrivée ; la première entrée lit la carte et écrit trois ou quatre blocs.
- **Les récits du passé** (V4-45), *mesurés le 28 décembre* sur Anteau : ≈ 11 ko dans le résumé (`accounts`, `erased`). Une histoire demandée lit la scène, la carte (deux lectures), les pages de récits déjà nées (une) et la fiche des présents (trois), puis crée au plus une page de récit et une page de lieu ; une version déjà entendue n'écrit rien. À l'arrivée dans une auberge ou une taverne, un jour sur quatre, le même coût.
- **Les usages de l'intime** (V4-49) : quatre petits nombres par ville dans le résumé. Chaque tour dans une ville aux usages connus lit en plus les unions écrites des présents (une lecture). Demander les coutumes : une lecture et une écriture de facettes. Une demande en mariage : cinq lectures ; un oui, une lecture et deux écritures de plus. Rien sans ces phrases, ni dans un monde plus ancien.
- **Le calcul de l'histoire en fond** (V3.2-197) : la simulation d'une carte importée tourne dans un Web Worker du navigateur (ou, sans worker, dans la page par tranches d'un siècle). **Aucune requête de plus** : le calcul ne parle qu'à l'écran, et l'écriture reste la seule route d'import, après le calcul (même poids qu'avant : le monde importable, instantané compris). Annuler n'écrit rien.
- **Le coût de la copie**, une fois, au lancement : une lecture par table copiée, puis les fiches, blocs, relations et révisions par lots (G-7b). Pour Anteau, une dizaine d'écritures. Aucune lecture en boucle ensuite.
- **La graine du monde** : une lecture de plus (`table_settings` de la campagne, une ligne par sa clé) au calcul de la météo (ouverture de la scène et chaque tour), au changement de lieu, et à la fiche d'un PNJ ou d'une esquisse qui s'ancre. Rien n'est stocké en plus.
- **Faire de la place** : supprimer une partie finie, c'est supprimer son monde (accueil, « Supprimer », avec le nom en confirmation) ; tout ce qui en dépend part en cascade. Ses images deviennent orphelines et partent avec `npm run effacer:images-orphelines` (Q5).

## 5. Où cette règle est appliquée

- `CLAUDE.md` : la ligne de ce document dans le tableau, et la méthode de travail.
- `docs/CABLAGE.md` : chaque requête évitée est aussi du quota épargné.
- `docs/TESTS.md` : les comptes fixes et la sobriété des tests.
- `docs/SECURITE.md` §1 : « l'usage lui-même » fait partie du modèle de menace (faire tomber l'app pour tout le monde).
- Skill `deleguer` : le brief d'un ticket concerné cite ce document.

## Sources

- Vercel, [Limits](https://vercel.com/docs/limits) et [Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) (mises à jour du 14 et 16 septembre 2026).
- Vercel, [Why has my account or deployment been paused?](https://vercel.com/kb/guide/why-is-my-account-deployment-blocked).
- Supabase, [Pricing](https://supabase.com/pricing) et [Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq).
