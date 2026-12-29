# ☑ V4-5 — Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-251

**Objectif.** Aujourd'hui, jouer chez soi demande Git, Node et un script. Une fois le ticket fait, un seul fichier installe l'app sur un PC Windows, pose une icône, et ouvre le jeu dans sa propre fenêtre, relié à la base en ligne. Réécrit le 7 décembre après le choix de l'auteur (ADR 0142) : ce n'est plus un simple lanceur de fin de parcours, c'est la première pièce.

**À faire.**
- **Electron**, choisi par l'auteur le 7 décembre (ADR 0142, point 4). Avant d'ajouter l'outil d'empaquetage et de mise à jour qui l'accompagne, dis lequel, sa licence, sa taille, et pourquoi le faire à la main serait pire (`docs/SECURITE.md` §6).
- L'exécutable embarque Node et l'app construite, démarre le serveur de l'app sur un port libre de la machine (écoute sur `127.0.0.1` seulement) et l'affiche. Fermer la fenêtre arrête tout.
- Il pose les variables de `specs/app-sur-le-poste.md` §4 : `MODE_POSTE=1`, `POSTE_PORTAIL_URL`, `AI_ALLOW_PRIVATE_ADDRESSES=1`. À proposer à l'auteur : confier `cle-machine` (ADR 0187) à la protection de Windows.
- Il ne contient que l'adresse de la base et sa clé publique (V4-4). Aucun secret, aucun fichier `.env` de développement.
- Un écran de démarrage dit où on en est ; une erreur (pas d'Internet, base injoignable, base plus ancienne que l'app) s'affiche en une phrase.
- Le code de l'enrobage vit dans un dossier à part ; `src/core` n'en dépend pas (règle 19). `docs/ARCHITECTURE.md` et `docs/LANCER-EN-LOCAL.md` mis à jour.
- Mesurer la mémoire de la fenêtre et du serveur, à comparer au tableau de V4-8.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [x] Sur un Windows sans Git ni Node, l'installateur mène à l'écran de connexion.
- [ ] Un tour solo se joue avec LM Studio depuis l'app installée. (À vérifier par l'auteur sur la Surface, « Vérifications de l'auteur ».)
- [x] Fermer la fenêtre ne laisse aucun processus de l'app.
- [x] L'exécutable ne contient aucun secret (vérification par recherche dans le paquet).

**Dépend de.** V4-3, V4-4.

**Ce qui a été fait** (27 décembre 2026, PR #510, ADR 0188 ; aucune migration).
- **L'outil d'empaquetage** : electron-builder 26 (MIT, ≈ 110 Mo de paquets de construction, aucun livré). À la main, il faudrait écrire l'installateur NSIS, l'en-tête de l'exécutable et, pour V4-6, toute la mise à jour. Electron 45 (MIT) était déjà choisi.
- **`poste/`**, avec ses propres dépendances : `src/noyau/` (pur, testé avec le reste), `src/electron/` (la fenêtre), `scripts/construire.mjs` (tout construire), `scripts/chercherSecrets.mjs`, `scripts/essayer-installe.mjs`. Next ne rend sa sortie autonome que si `CONSTRUIRE_LE_POSTE=1` : le portail se construit comme avant.
- **La fenêtre** : isolée, sans Node, bornée à l'adresse locale ; un lien externe ou une page du portail s'ouvre dans le navigateur ; ni caméra, ni micro, ni position. Le serveur n'écoute que `127.0.0.1` et reçoit un environnement fermé, sans aucune variable de l'ordinateur.
- **L'écran de démarrage** : trois étapes, cinq pannes en une phrase (pas d'Internet, base muette, base plus ancienne que l'app, serveur arrêté, fenêtre arrêtée), avec « Réessayer » et « Voir le journal ». L'âge de la base se lit par huit témoins, sans changer son schéma.
- **`cle-machine`** est confiée à Windows ; l'ancien fichier en clair est repris, puis effacé. À confirmer par l'auteur, facile à défaire.
- **Les certificats de Windows** : le serveur leur fait confiance, comme la fenêtre. Sans cela, un antivirus qui inspecte les connexions laissait s'ouvrir l'app et échouer la connexion.
- **Trouvé en chemin** : les confinements ESLint des règles absolues 2 et 19 s'annulaient l'un l'autre, sauf un. Réparés, et testés par `lib/importsInterdits.test.ts` ; aucun fichier n'en avait profité.

**Comment c'est vérifié.** `.github/workflows/installateur.yml` construit sur un vrai Windows, installe, ouvre l'app sans Git ni Node à sa portée, attend l'écran de connexion, vérifie l'écoute, la clé, une conversion d'image, ferme, et exige zéro processus. Sous Linux, l'app empaquetée : connexion avec un compte de test, session et préférences gardées après relance, chaque panne provoquée, serveur puis processus principal tués.

| Mesure (spec §6) | Cible | Relevé (machine Windows de GitHub) |
|---|---|---|
| Du lancement à l'écran de connexion | 10 s | 3 s |
| Mémoire du serveur | 0,4 Go | 0,17 Go |
| Mémoire de la fenêtre (tous ses processus, écran de connexion) | 0,5 Go | 0,33 Go |
| Taille de l'installateur | 250 Mo | 140 Mo |
| Processus restants après la fermeture | aucun à 5 s | aucun |

À refaire sur la Surface avec une partie solo ouverte et LM Studio allumé : l'app note elle-même sa mémoire dans `journal.log`, après une minute et à la fermeture.

**Après le premier essai de l'auteur** (29 décembre 2026). Sur la Surface, le tout premier lancement a échoué, le second s'est ouvert en 7,4 s. Le serveur avait mis 10 s à démarrer et sa première page n'arrivait pas dans les 10 s laissées à chaque demande : l'app l'interrompait, la redemandait, puis renonçait après une minute. Cause la plus probable, non reproduite : des fichiers tout juste installés que l'antivirus lit un à un, et 1,6 Go de mémoire libre. Désormais (`poste/src/noyau/patience.ts`) l'app attend jusqu'à cinq minutes tant que son serveur vit, sans interrompre la première page ; elle dit à l'écran que ce lancement est plus long, note au journal chaque raison d'attendre, et redemande une fois la base avant de la dire injoignable.
