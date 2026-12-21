# ☐ V4-225 — Jouer sans récit : un quatrième cran, les faits du moteur seuls · `M` · sans modèle IA · Modèle conseillé : Sonnet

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
- [ ] Au cran `aucun`, un tour joué avec un fournisseur déclaré n'appelle aucun modèle (test).
- [ ] Le même tour joué aux crans `aucun` et `petit` donne le même résultat de jeu (test).
- [ ] Le cran se change en cours de partie et vaut dès le tour suivant.
- [ ] Le fil sans récit montre les faits du tour dans l'ordre où le moteur les a écrits, sans clé technique.

**Dépend de.** V4-17 pour le réglage commun (peut se faire avant, le cran `aucun` arrivant alors le premier). S'enrichit avec V4-20 à V4-24, sans en dépendre.

**Ce qui a été fait** (à remplir à la clôture).
