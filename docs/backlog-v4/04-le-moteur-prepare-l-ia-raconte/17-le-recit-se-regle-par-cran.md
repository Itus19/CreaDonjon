# ☑ V4-17 — Le récit en texte simple, réglé par un cran selon la machine · `M` · **avec modèle IA** · Modèle conseillé : Opus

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
- [x] En texte simple, la requête envoyée n'a ni `tools` ni `response_format` (test).
- [x] Le même tour joué aux trois crans donne le même résultat de jeu ; seuls le contexte et la longueur demandée changent (test).
- [x] Le cran se change en cours de partie et vaut dès le tour suivant.
- [x] Les tests actuels de la narration passent sans modification.
- [ ] Sur la Surface, un tour au cran `petit` reçoit un récit (vérification à la main, bloc de fin du backlog).

**Dépend de.** V4-20.

**Ce qui a été fait** (27 décembre 2026, esquisse A choisie par l'auteur).
- **Les crans** : `recit.cran` vaut `aucun`, `petit`, `moyen` ou `grand` (`src/core/campaigns/recit.ts`), aucune migration. `src/core/ai/cransDuRecit.ts` dit, pour chacun, la longueur (80 à 150, 150 à 250, 300 à 400 mots), les budgets de consigne et de contexte, et les sections qui entrent.
- **La conteuse** : `src/core/ai/conteuse.ts` écrit la consigne et le contexte courts, rangés du plus stable au plus changeant ; quand le budget déborde, les sections de confort sortent, jamais les faits du tour. `src/server/ai/soloConteuse.ts` fait l'appel : un seul, sans outil ni schéma.
- **Rien du texte n'est relu** (ADR 0148, point 4) : ni nom révélé, ni page, ni portrait. `soloConteuse.test.ts` le verrouille. Les secrets du MJ n'entrent à aucun cran (point 6), les prix seulement si on les demande.
- **L'ancien récit** reste au cran grand, derrière l'interrupteur « L'IA propose encore des quêtes et des rumeurs » (`ia_propose`, allumé d'office). Une partie d'avant, comme une partie neuve, y reste tant qu'on n'y touche pas : rien ne change sans un geste.
- **Le cran conseillé** : chaque récit garde le temps qu'il a pris (`payload.mesure` de son événement) ; `GET /api/solo/cran` rend le plus grand cran qui tient en 40 s (sous le délai de 45 s de l'adaptateur), ou `petit` quand la plupart des derniers appels n'ont rien rendu.
- **Aux crans petit et moyen**, ni modèle d'embedding ni portrait de PNJ ne s'ajoutent au tour.
- **Attend d'autres tickets** : ce que l'ancien récit proposait (V4-21 à V4-24), le portrait (V4-31), le récit écrit sous les yeux et le délai de 45 s (V4-18), la consigne revue par Fable et le bouton « MJ » (V4-19), la phrase que le lexique ne lit pas, qui coûte encore un appel de classement (V4-25).
