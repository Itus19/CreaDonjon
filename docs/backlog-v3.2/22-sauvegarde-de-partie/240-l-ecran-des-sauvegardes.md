# ☑ V3.2-240 — L'écran des sauvegardes : enregistrer, reprendre · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une fois le ticket fait, la personne qui joue enregistre sa partie dans un fichier et la reprend depuis un fichier, sans passer par un script.

**À faire.**
- **Des esquisses d'abord**, et le choix de l'auteur avant de coder (consigne du 7 décembre pour tout ticket d'interface).
- Dans la liste des parties solo : « Enregistrer dans un fichier » et « Reprendre depuis un fichier ». Chercher les éléments au catalogue (`docs/CHARTE-UI.md` §9) avant d'en créer.
- Quand le fichier et la partie ont divergé : dire les deux numéros de tour et les deux dates, et proposer de garder l'une, l'autre, ou les deux (la seconde devient une partie à part). Jamais de fusion.
- Libellés dans `messages/fr.json` et `messages/en.json`, écriture inclusive ; règles de câblage C1 à C7.

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [x] Enregistrer puis reprendre une partie se fait à l'écran, sans rechargement manuel.
- [x] Un fichier refusé affiche la raison en une phrase.
- [x] Le cas de divergence propose les trois issues.

**Dépend de.** V3.2-238, V3.2-239.

**Ce qui a été fait** (7 décembre, esquisse A choisie par l'auteur : un onglet « Sauvegarde » dans le volet du monde).
- `components/solo/PanneauSauvegarde.tsx`, onglet de `HomeScreen` pour un monde solo dont on est propriétaire : « Enregistrer dans un fichier » (avertissement du jet en attente avant l'enregistrement), « Reprendre depuis un fichier » (zone de dépôt ou choix du fichier), retours en une phrase (fichier illisible, trop gros pour l'app en ligne, plus ancien, identique, repris).
- Fenêtre de divergence : les deux tours, les deux dates, trois issues (garder la partie d'ici, garder le fichier, garder les deux).
- **Complément serveur** (le verdict ne portait ni tours ni dates, ni issues) : `importGameSave` rend `fichier` et `ici` (tour et date) avec les trois verdicts qui ne changent rien ; `choice: "fichier"` remplace malgré la divergence ; `choice: "copie"` passe par `copySaveAsNewGame` (`src/core/saves/gameSave.ts`), qui renumérote chaque ligne du fichier, jusque dans le contenu des blocs, et donne au monde et à la partie un nom et un `slug` « copie du… ». La copie n'a pas d'ancêtre.
- Aucune migration. Aucun chargement au montage (C1) ; `router.refresh()` après une reprise seulement (C5, la liste de l'accueil en dépend).
- Libellés `sauvegarde` dans `messages/fr.json` et `en.json` ; planche « Onglet Sauvegarde d'une partie solo » dans `Solo.dc.html`.
- **Limite connue** : « Reprendre » vit dans l'onglet d'une partie existante ; reprendre un fichier dans une base qui n'a pas encore la partie demande une porte au niveau de la colonne « En solo » (à ticketer si l'usage le réclame, V3.2-242).
