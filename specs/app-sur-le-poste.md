# Lignes directrices — L'app sur le poste (V4)

**Version :** 1.0 — 7 décembre 2026 · rédigées par Fable, qui coordonne la V4 à la demande de l'auteur.
**Décisions :** ADR 0140 (sauvegarde de partie), 0141 (wiki hors ligne), 0142 (l'app sur le poste, Electron). **Tickets :** `docs/BACKLOG_V4.md`.

**Quand le lire.** Avant tout ticket V4 : les sections 2, 3 et 9 toujours, puis la consigne de ton ticket en section 8. Ce document dit le *comment* commun ; le ticket dit le *quoi*. S'ils se contredisent, arrête-toi et demande.

---

## 1. La cible

```
   Poste du MJ (Windows)                         En ligne
 ┌──────────────────────────────┐        ┌───────────────────────────┐
 │ Fenêtre de jeu (Electron)    │        │ Portail (la même app,     │
 │   └ affiche http://127.0.0.1 │        │ sur Vercel) : joueurs,    │
 │ Serveur de l'app (Next,      │        │ wiki, liens de partage,   │
 │   mode production)           │──────▶ │ comptes                   │
 │ IA : LM Studio ou distante   │  base  ├───────────────────────────┤
 │ (plus tard) base du poste    │        │ Base (Supabase)           │
 └──────────────────────────────┘        └───────────────────────────┘
        ▲ mises à jour : versions publiées sur GitHub
```

Étape B (d'abord) : le poste parle à la base en ligne. Étape C (V5, en cours) : une base sur le poste pour le solo, hors ligne, à côté de la table en ligne (`specs/deux-bases-une-app.md`), avec échange des sauvegardes (ADR 0140) puis du wiki (ADR 0141).

## 2. Vocabulaire

| Terme | Sens |
|---|---|
| **poste** | L'app installée sur l'ordinateur d'une personne qui mène une table ou joue en solo. Fenêtre, serveur local, et plus tard base locale |
| **portail** | La même app déployée sur Vercel, pour les personnes qui jouent dans leur navigateur |
| **base en ligne** | Le projet Supabase de l'auteur. Source de vérité de la table |
| **base du poste** | Une base sur la machine (étape C). Source de vérité des parties solo de ce poste |
| **version publiée** | Une étiquette de version sur `master`, avec son installateur déposé sur GitHub |
| **mode poste** | L'app sait qu'elle tourne sur un poste (variable d'environnement serveur) et se comporte en conséquence |

## 3. Les principes qui ne se négocient pas

- **P1. Une seule base de code.** Le poste et le portail sont la même app. Une différence de comportement passe par le mode poste, jamais par une copie de fichier. Aucun moteur dupliqué côté fenêtre ; `src/core` ignore Electron (règle 19).
- **P2. Aucun secret du serveur sur un poste.** Voir la section 4. Un secret trouvé dans un paquet d'installation est un incident : on fait tourner la clé.
- **P3. Le poste n'ouvre rien que le navigateur n'ouvre déjà.** Toute personne connectée peut déjà parler à la base avec la clé publique et sa session ; la barrière réelle est la RLS (règle 3). Un ticket V4 ne doit donc jamais compter sur « le serveur de l'app fera le filtrage » pour protéger une donnée d'une personne qui possède le poste. S'il découvre une protection qui ne vit que dans le serveur de l'app, il le signale.
- **P4. Le portail ne change pas de comportement.** Chaque PR V4 dit comment elle l'a vérifié.
- **P5. La fenêtre n'est pas un navigateur.** Elle n'affiche que l'app locale. Un lien externe s'ouvre dans le navigateur de la personne. Pas d'accès à Node depuis la page.
- **P6. Le serveur local n'écoute que la machine** (`127.0.0.1`), sur un port libre choisi au démarrage.
- **P7. Production seulement.** Un poste ne lance jamais le mode développement. Les mesures du 7 décembre le justifient : 0,26 Go et 0,3 s par page en production, 1,37 Go et jusqu'à 53 s à la première page en développement.
- **P8. Le poste ne modifie jamais le schéma de la base en ligne.** Les migrations y restent appliquées à la main par l'auteur (règle 14). Un poste plus récent que la base le dit clairement.
- **P9. Une dépendance se demande** (`docs/SECURITE.md` §6) : nom, licence, taille, et pourquoi le faire à la main serait pire. Electron est accepté ; rien d'autre ne l'est d'avance.

## 4. Les secrets, un par un

| Variable | À quoi elle sert aujourd'hui | Sur un poste |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Adresse et clé publique de la base | **Présentes.** Elles sont publiques par nature |
| `POSTE_BASE_URL`, `POSTE_BASE_CLE_PUBLIQUE`, `POSTE_CLE_COMPTES`, `POSTE_CLE_MOTEUR` | La base de la machine (V5-72) | **Données au serveur par l'app**, à chaque lancement, jamais à la page. Tirées d'un secret confié à Windows, elles n'ouvrent que cette machine |
| `SUPABASE_SERVICE_ROLE_KEY` | Trois fichiers seulement : `publicShare.ts` (liens de partage), `accountAuth.ts` (création de compte, mots de passe), `accountProvisioning.ts` (rattacher un compte à une invitation) | **Absente.** Ces trois fonctions restent au portail. Le poste y renvoie (ouvrir le portail dans le navigateur) ou le lui demande ; il ne les réimplémente pas |
| `AI_SECRETS_KEY` | Chiffre en base les clés de fournisseur d'IA de chaque compte | **Absente.** Les clés d'IA d'un poste vivent sur la machine, dans un fichier chiffré avec une clé propre à l'ordinateur (choix de l'auteur, ADR 0187). Un fournisseur local sans clé marche sans rien |
| `ENGINE_SIGNING_KEY` | Signe les changements que le moteur écrit pour un joueur qui cible un adversaire | **Absente.** V4-4 a montré que le solo et la table menée en ont besoin dès qu'une réaction peut interrompre un jet. Le poste demande donc la signature au portail (`POST /api/moteur/signature`), qui ne signe que pour la personne qui administre le monde (ADR 0187) |
| `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`, `AI_LOCAL_*` | Fournisseurs d'IA de l'environnement | **Absentes du paquet.** Sur un poste, le fournisseur est celui que la personne règle elle-même |
| `MANUAL_TEST_PASSWORD`, `PERF_LOG` | Tests et mesures | **Absentes** |

**Ce que l'installateur pose** (V4-5), en plus de l'adresse et de la clé publique de la base : `MODE_POSTE=1`, `POSTE_PORTAIL_URL` (l'adresse du portail), `AI_ALLOW_PRIVATE_ADDRESSES=1` (LM Studio, V4-3), et s'il le veut `POSTE_DOSSIER` (par défaut `%APPDATA%\CreaDonjon`).

Vérification obligatoire de V4-5 : chercher dans le paquet construit les préfixes de ces valeurs et les noms de variables ; le résultat va dans le compte rendu.

## 5. La forme du poste

- **Un dossier à part** pour l'enrobage (proposition : `poste/`), avec son propre `package.json` si cela évite de mêler ses dépendances à celles de l'app. Rien hors de ce dossier n'importe Electron.
- **Le processus principal** : verrou d'instance unique ; choisit un port libre ; lance le serveur de l'app construit (sortie autonome de Next à étudier, `output: "standalone"`, sans casser le déploiement Vercel) ; attend qu'il réponde ; ouvre la fenêtre ; arrête le serveur à la fermeture, y compris si la fenêtre plante.
- **La fenêtre** : isolation du contexte activée, intégration de Node désactivée, bac à sable activé, navigation bornée à l'adresse locale, ouverture de nouvelles fenêtres refusée (lien externe confié au système).
- **Les modules natifs** : `sharp` embarque des binaires par plateforme. La note de `next.config.ts` ne traite que Linux pour Vercel ; le paquet Windows doit contenir les siens. À tester en téléversant une image depuis le poste.
- **Les réglages du poste** (fournisseur d'IA, dernière vérification de mise à jour) vivent dans le dossier de données de l'application de la personne, jamais dans le dossier d'installation.
- **Un écran de démarrage** dit l'étape en cours ; une panne dit en une phrase ce qui manque (pas d'Internet, base injoignable, base plus ancienne que l'app, port indisponible).
- **Construit par V4-5** (ADR 0188) : `poste/src/noyau` (pur, testé), `poste/src/electron` (le seul endroit qui importe Electron), `poste/scripts/construire.mjs`. Une page de l'app ouverte « dans un nouvel onglet » donne une fenêtre d'appoint, avec les mêmes gardes : la refuser aurait cassé des liens du jeu.
- **La base de la machine** (V5-66, V5-67, ADR 0232), éteinte jusqu'à V5-72 : `poste/src/base` ouvre Postgres, PostgREST et l'aiguilleur, sans importer Electron ; `npm run essayer:base` l'essaie seule.
- **Un journal** local, court, sans secret ni contenu de partie, pour diagnostiquer un démarrage raté.

## 6. Objectifs de performance

Mesurés sur la Surface de l'auteur (15,8 Go, i5-1145G7), LM Studio allumé. **La mémoire est la contrainte première** : l'essai V4-8 a montré que, dès que le modèle (6,3 Go) ne tient plus entier en mémoire, chaque appel d'IA dépasse son délai et le jeu perd sa narration. Tout ce que le poste ajoute se compte donc contre le modèle. Ce sont des cibles : V4-5 les mesure, et un écart se dit, il ne se cache pas.

| Mesure | Cible |
|---|---|
| Du double-clic à l'écran de connexion (démarrage à froid) | 10 s au plus |
| Mémoire du serveur de l'app au repos | 0,4 Go au plus (mesuré : 0,26 Go) |
| Mémoire de la fenêtre, une partie solo ouverte | 0,5 Go au plus |
| Première ouverture d'une page | 2 s au plus (hors appel d'IA) |
| Taille de l'installateur | 250 Mo au plus |
| Vérification de mise à jour | avant l'ouverture ; abandon après 15 s sans réponse, ou dès « Jouer sans attendre » (ADR 0217) |
| Fenêtre réduite ou cachée | aucun appel périodique (V3.2-243 à 245) |
| Fermeture | aucun processus de l'app après 5 s |

Le temps d'un tour solo dépend surtout de l'IA et de la base en ligne : il se mesure par V3.2-246, pas ici.

**Ajout du 8 décembre (V4-15).** La cible de l'auteur est le plus petit modèle local possible : un modèle de 3 à 4 milliards de paramètres en Q4 (2,5 à 3 Go, fenêtre de contexte de 8 192 au plus), et non plus les 6,3 Go de l'essai. Le budget de mémoire, la taille du prompt et les délais se lisent dans `docs/audit/2026-12-08-petit-modele-local.md` §2 ; V4-16 les mesure.

## 7. Versions et mises à jour

- Chaque fusion sur `master` qui change l'app publie une version, étiquetée `vX.Y.Z` par l'action GitHub (ADR 0197). De la documentation ou des tests seuls ne publient rien.
- Une action GitHub construit l'installateur sur une machine Windows et le dépose dans les « Releases » du dépôt (public). Elle n'utilise que le jeton fourni par GitHub.
- Le poste compare sa version à la dernière publiée, télécharge, vérifie l'intégrité et installe dans l'écran de démarrage, avec « Jouer sans attendre » (ADR 0217). Jamais de mise à jour au milieu d'une partie.
- **L'app et la base doivent s'entendre.** Le poste doit savoir si la base en ligne a reçu les migrations qu'il attend. V4-5 le lui apprend sans changer le schéma : il demande à la base ses dernières tables et colonnes, sans lire une ligne (`poste/src/noyau/temoins.ts`, ADR 0188).
- L'exécutable n'est pas signé (un certificat est payant). La doc explique l'avertissement de Windows à l'installation.

## 8. Ordre, dépendances et consignes par ticket

**8 décembre 2026 :** les tickets du hors ligne portent désormais un numéro V5 (`docs/BACKLOG_V5.md`) et attendent la fin de la V4.

```
V4-2 ──────────────────────────────▶ (tout de suite, seul)
V4-3 ─┐
V4-4 ─┴─▶ V4-5 ─▶ V4-6 ─▶ V4-7
                └─▶ V5-1 ─▶ (tickets de la base embarquée, à écrire)
V4-8 (à conclure) ─▶ V5-2 ─▶ V5-3 ─▶ V5-4 ─▶ V5-5 ─▶ V5-6
```

**Calendrier (décision de l'auteur, 7 décembre) :** seul V4-2 part maintenant ; le reste de la V4 attend la fin des tickets ouverts de la V3.2. Le moment venu, V4-3 et l'inventaire de V4-4 peuvent avancer en même temps. Un seul fil à la fois touche à `src/server/ai/resolveProvider.ts` (V4-3 puis V4-4).

| Ticket | Modèle | Consigne propre |
|---|---|---|
| V4-2 Vercel sans aperçus | Sonnet | Relire la documentation Vercel du jour avant d'écrire. Ne rien régler dans le tableau de bord à la place de l'auteur |
| V4-3 IA locale en production | Opus | La variable est lue côté serveur seulement et vaut « non » par défaut. Le test de refus sans variable est le critère principal. Ne pas élargir : seules les adresses privées de fournisseur d'IA sont concernées |
| V4-4 Poste sans secret | Opus | **Inventaire et plan soumis à l'auteur avant tout code.** C'est le ticket qui porte P2 et P3. Deux choix à lui présenter : où vivent les clés d'IA d'un poste ; comment se fait la connexion depuis un poste. Met à jour `docs/ARCHITECTURE.md` et `docs/SECURITE.md` |
| V4-5 Installateur | Opus | Nommer l'outil d'empaquetage avant de l'ajouter (P9). Suivre la section 5 point par point. Rendre le tableau de la section 6 rempli. La vérification finale se fait sur la Surface de l'auteur : dire ce qu'il doit faire, en trois gestes au plus |
| V4-6 Mises à jour | Opus | Suivre la section 7. Tester le cas sans Internet et le cas « base plus ancienne » |
| V4-7 Téléchargement | Sonnet | Esquisses d'abord, choix de l'auteur avant de coder. Le portail n'héberge pas le fichier |
| V4-8 Essai Docker | Fable | **Conclu le 7 décembre** : Docker marche, mais sur 16 Go il ne laisse pas assez de mémoire à l'IA locale (elle s'est tue aux dix tours). La mémoire est donc la contrainte première de toute la V4 |
| V5-1 Essai sans Docker | Opus | Aucun code livré, aucune dépendance ajoutée. Rend une estimation par voie et une recommandation |
| V5-2 à V5-5 | Opus, Sonnet pour le script | Attendent V5-1, sauf demande de l'auteur. V5-2 touche à la règle 14 : arrêt et demande |
| V5-6 Wiki hors ligne | Fable | Fait : `specs/wiki-hors-ligne.md`, ADR 0243, sans migration. Chantier : V5-86 à 96, le noyau de comparaison (Opus) d'abord |
| V4-16 à V4-29 Le moteur prépare, l'IA raconte | voir chaque ticket | Lire `docs/backlog-v4/04-le-moteur-prepare-l-ia-raconte/00-contexte.md` et l'ADR 0148. Tout tirage vit dans `src/core`, à graine fixe, tests d'abord. Ce thème n'attend pas l'installateur et ne le retarde pas |

## 9. Grille de relecture d'une PR V4

Chaque PR V4 répond à ces questions dans sa description. Fable relit contre cette grille.

1. Quel ticket, et quels critères d'acceptation sont vérifiés, par quel test ou quel geste ?
2. Le portail se comporte-t-il comme avant ? Comment l'as-tu vérifié ?
3. Un secret de la section 4 est-il lu sur un chemin que le poste exécute ? (Réponse attendue : non.)
4. Une protection repose-t-elle sur le serveur de l'app seul, face à la personne qui possède le poste ? (P3)
5. Une dépendance a-t-elle été ajoutée ? Laquelle, quelle licence, quelle taille, acceptée où ?
6. Les mesures de la section 6 concernées, avant et après.
7. Le schéma a-t-il changé ? Si oui, le SQL complet est dans la description et `docs/SCHEMA.md` est à jour.
8. `docs/ARCHITECTURE.md`, `docs/LANCER-EN-LOCAL.md` et `docs/QUOTAS.md` sont-ils à jour si une frontière ou une consommation change ?
9. `npm run typecheck && npm run lint && npm run test` passent, la suite complète une seule fois avant de pousser.

## 10. Ce que la V4 ne fait pas

- Pas de version macOS ou Linux pour l'instant.
- Pas de signature de l'exécutable.
- Pas de second client ni de moteur dans la fenêtre.
- Pas de base embarquée avant le résultat de V5-1.
- Pas de migration automatique de la base en ligne par un poste.
- Pas de fusion de sauvegardes de partie (ADR 0140) ; le wiki de la table suit l'ADR 0141, en dernier.
