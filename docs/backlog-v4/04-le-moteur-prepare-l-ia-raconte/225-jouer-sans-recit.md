# ☑ V4-225 — Jouer sans récit : un quatrième cran, les faits du moteur seuls · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur du 21 décembre 2026 : « un mode de jeu qui n'utilise pas d'IA du tout, mais juste la sortie de notre application en format brut ». Le tour se joue déjà sans modèle (`turnLoop.ts`), et le moteur écrit une phrase pour chaque chose qu'il décide (environ 750 faits, par exemple « Bram perd courage et se rend »). Mais ce n'est qu'un repli : sans fournisseur, l'écran dit « le tour est joué sans narration ». Une fois le ticket fait, « sans récit » est un choix de la partie, à côté de `petit`, `moyen` et `grand`, et l'écran le sert comme une vraie façon de lire le tour.

**À faire.**
- **Esquisses d'abord** : le réglage (écran de nouvelle partie et volet « Réglages »), et le fil du jeu sans récit (les faits du tour mis en page : qui agit, le résultat, les chiffres en retrait).
- Le cran `aucun` rejoint ceux de V4-17 dans `campaigns.table_settings.recit` (`src/core/campaigns/recit.ts`, jsonb, aucune migration). Il reste **une seule façon de jouer** (ADR 0148, point 1) : mêmes règles, mêmes jets, même monde ; seul le récit manque.
- À ce cran, **aucun appel d'IA ne part**, même si un fournisseur est déclaré : ni récit, ni classement (`solo_classify`), ni portrait. `ai_usage_log` ne reçoit donc rien (règle 13 : il n'y a pas d'appel).
- Une phrase que le lexique ne lit pas : tant que V4-25 n'est pas fait, le tour se joue sans jet et l'écran le dit ; ensuite, le moteur propose.
- À l'arrivée dans un lieu, le fil montre ce que le wiki laisse voir au personnage (description visible, présents connus, sorties, heure, météo), filtré côté serveur (règle 5).
- Le réglage dit en une phrase ce que ce cran ne sait pas encore faire (parler aux présents avant V4-228 à V4-230).

**Sous-tâches Haiku** : libellés dans `messages/`, planche du catalogue.

**Critères d'acceptation**
- [x] Au cran `aucun`, un tour joué avec un fournisseur déclaré n'appelle aucun modèle (test).
- [x] Le même tour joué aux crans `aucun` et `petit` donne le même résultat de jeu (test).
- [x] Le cran se change en cours de partie et vaut dès le tour suivant.
- [x] Le fil sans récit montre les faits du tour dans l'ordre où le moteur les a écrits, sans clé technique.

**Dépend de.** V4-17 pour le réglage commun (peut se faire avant, le cran `aucun` arrivant alors le premier). S'enrichit avec V4-20 à V4-24, sans en dépendre.

**Ce qui a été fait** (21 décembre 2026, esquisses A et A choisies par l'auteur).
- **Le cran** : `recit.cran` (`aucun` | `recit`) dans `campaigns.table_settings.recit` (`src/core/campaigns/recit.ts`, `sansRecit()`), aucune migration. Petit, moyen et grand arrivent avec V4-17 (le cran `recit` y devient l'un d'eux).
- **Aucun appel d'IA** : `resolveProviderForCampaign` / `partieSansRecit` (`src/server/ai/resolveProvider.ts`) rendent `null` à ce cran, avant même de lire les fournisseurs du compte. Passent par là : le classement et le récit du tour, `narrerTourSoloSansFaillir` (raconter, encaisser, fenêtres de jet), l'épilogue, l'habillage des intrigues, « Demander au MJ », « Autrement ». Les portraits ne partent qu'après un récit : aucun non plus. La réponse dit `sansNarration: "sans_recit"` (état gris, pas une panne). Une lecture de `table_settings` par tour.
- **Même jeu** : le moteur du tour (`turnLoop`, `turnIntent`, `intent`) ne lit pas le cran (test de source). Le test « aucun appel » est `resolveProvider.sansRecit.test.ts`.
- **Écran** : rangée de pastilles « Sans récit / Récit » dans `ReglagesPartie` (nouvelle partie et volet Réglages, vaut dès le tour suivant), phrase de limite sous la rangée ; le fil montre les faits du `player_action` (les jets les montraient déjà), chiffres en monospace, sous un bandeau ; `LieuSansRecit` montre description visible, présents connus, pièces, sorties et heure, lus côté serveur par le lecteur « joueur » (`SceneView.lieu`, règle 5). Planche `sans-recit` du catalogue.
- **Écart avec l'esquisse** : petit, moyen et grand ne sont pas affichés grisés (ils n'existent pas encore) ; la phrase du réglage le dit.
- **Limites** : tant que V4-25 n'est pas fait, une phrase que le lexique ne lit pas se joue sans jet ; la conversation avec les présents attend V4-228 à V4-230.
