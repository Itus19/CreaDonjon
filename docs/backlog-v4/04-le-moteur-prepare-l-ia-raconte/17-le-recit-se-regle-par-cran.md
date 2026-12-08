# ☐ V4-17 — Le récit en texte simple, réglé par un cran selon la machine · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui toute partie demande au modèle le récit et 28 champs de données. Une fois le ticket fait, l'IA conte en texte simple, et un cran (`petit`, `moyen`, `grand`) adapte la richesse du récit à la machine sans rien changer au jeu (ADR 0148, point 1). Demande de l'auteur du 8 décembre : « que l'app tourne toujours de la même manière ».

**À faire.**
- **Esquisses d'abord** pour le réglage (écran de nouvelle partie et volet « Réglages » en cours de partie), choix de l'auteur avant de coder. Le réglage dit en une phrase ce que chaque cran change, et ce que le chemin en texte simple ne sait pas encore faire.
- Le cran vit dans `campaigns.table_settings.recit` (`src/core/campaigns/recit.ts`, jsonb, aucune migration). Dans `src/core`, tests d'abord : pour chaque cran, la longueur visée du récit, le budget de la consigne et du contexte, et les sections du contexte qui entrent.
- `narrateSoloTurn` (`src/server/ai/soloNarration.ts`) gagne le chemin en texte simple : ni outil ni schéma, aucun champ attendu, aucune proposition écrite. L'ancien chemin structuré reste, comme transition, tant que V4-21 à V4-24 ne sont pas faits ; le réglage permet d'y revenir et dit pourquoi.
- Proposer un cran d'après la vitesse du modèle (jetons par seconde relevés sur les derniers appels) ; la personne garde la main.
- Un test verrouille le point 4 de l'ADR : rien du texte reçu ne devient une donnée.

**Sous-tâches Haiku** : libellés dans `messages/`, planche du catalogue.

**Critères d'acceptation**
- [ ] En texte simple, la requête envoyée n'a ni `tools` ni `response_format` (test).
- [ ] Le même tour joué aux trois crans donne le même résultat de jeu ; seuls le contexte et la longueur demandée changent (test).
- [ ] Le cran se change en cours de partie et vaut dès le tour suivant.
- [ ] Les tests actuels de la narration passent sans modification.
- [ ] Sur la Surface, un tour au cran `petit` reçoit un récit (vérification à la main, bloc de fin du backlog).

**Dépend de.** V4-20.

**Ce qui a été fait** (à remplir à la clôture).
