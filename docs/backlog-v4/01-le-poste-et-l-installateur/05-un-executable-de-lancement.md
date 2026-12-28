# ☐ V4-5 — Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Sur un Windows sans Git ni Node, l'installateur mène à l'écran de connexion.
- [ ] Un tour solo se joue avec LM Studio depuis l'app installée.
- [ ] Fermer la fenêtre ne laisse aucun processus de l'app.
- [ ] L'exécutable ne contient aucun secret (vérification par recherche dans le paquet).

**Dépend de.** V4-3, V4-4.

**Ce qui a été fait** (à remplir à la clôture).
