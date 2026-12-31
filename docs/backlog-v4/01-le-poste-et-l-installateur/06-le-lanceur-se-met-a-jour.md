# ☑ V4-6 — L'app installée vérifie les mises à jour et les installe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-255

**Objectif.** Une fois le ticket fait, publier une version suffit : chaque poste la propose au démarrage suivant et l'installe en un geste.

**À faire.**
- Une action GitHub qui, à chaque version publiée (une étiquette de version, pas chaque fusion), construit l'installateur et le dépose dans les « Releases » du dépôt public.
- Au démarrage, l'app installée demande s'il existe plus récent, le dit, télécharge et s'installe avec l'accord de la personne. Sans Internet, elle démarre quand même.
- La mise à jour est vérifiée avant d'être installée (somme de contrôle fournie par l'outil de mise à jour). L'exécutable n'est pas signé pour l'instant : l'avertissement de Windows est expliqué dans la doc.
- Dire comment on publie une version dans `docs/` (une page courte), et qui le fait.
- Si la base en ligne est plus ancienne que l'app (migration pas encore appliquée par l'auteur), l'app le dit au lieu d'échouer.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une version publiée apparaît comme mise à jour sur un poste qui a la précédente, et s'installe.
- [x] Hors ligne, l'app démarre sans attendre.
- [x] Aucun secret dans l'action GitHub au-delà du jeton fourni par GitHub.

**Dépend de.** V4-5.

**Ce qui a été fait** (27 décembre 2026, ADR 0189 ; aucune migration).
- **Publier** : une étiquette `vX.Y.Z` sur `master` lance `.github/workflows/installateur.yml`, qui construit, essaie, puis dépose l'installateur dans les « Releases ». Elle refuse une étiquette hors de `master` ou qui ne dit pas la version de `poste/package.json`. Page courte : `docs/PUBLIER-UNE-VERSION.md`.
- **Proposer** : `poste/src/electron/miseAJour.ts`, après l'ouverture du jeu, par deux questions du système. electron-updater (MIT, 0,6 Mo) télécharge et compare la somme SHA-512.
- **Hors ligne** : l'app n'attend jamais GitHub. L'écran « pas d'Internet » et « la base est plus ancienne » viennent de V4-5.

**Comment c'est vérifié.** `poste/scripts/essayer-mise-a-jour.mjs`, sur un vrai Windows à chaque PR : l'app installée refuse un fichier dont la somme est fausse, puis télécharge la version suivante, l'installe et redémarre dessus. Le dépôt dans les « Releases » se verra à la première étiquette, posée par l'auteur ou à sa demande.

**Depuis le 30 décembre 2026** (ADR 0197, décision de l'auteur) : plus d'étiquette à poser, chaque fusion sur `master` qui change l'app publie une version.

**Depuis le 31 décembre 2026** (ADR 0217, demande de l'auteur) : la mise à jour se fait dans l'écran de démarrage, avec une barre et sans question ; « Jouer sans attendre » la remet à la fermeture.
