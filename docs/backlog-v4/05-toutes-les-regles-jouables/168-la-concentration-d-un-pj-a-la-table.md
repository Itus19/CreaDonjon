
# ☐ V4-168 — La concentration d'un PJ touché à la table : une sauvegarde demandée · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Trouvé par le relevé de V4-166 le 12 décembre 2026. En solo et sur une attaque d'opportunité, un PJ concentré qu'on touche fait son jet de Constitution (`jetsDeConcentration`, tiré par le serveur). À la table, quand le MJ le touche par l'outil de dés (`targetedRoll`), rien ne se passe : seuls les monstres font leur jet (`jetsDeConcentrationDesPnj`). La personne qui joue doit pouvoir lancer elle-même ce jet, comme ses autres sauvegardes.

**À faire.**
- Serveur : dans le cœur des dégâts à la table, un PJ concentré qui perd des PV reçoit une demande de sauvegarde de Constitution (`save_requests`, DD 10 ou la moitié des dégâts, `concentrationSaveDc`), une par coup ; à 0 PV, la concentration tombe sans jet. L'avantage de la fiche (`concentrationAdvantage`) s'applique.
- La réponse : un raté rompt la concentration par le point unique (`breakConcentration`) ; une réussite est notée au journal.
- La demande passe par la fenêtre des deux côtés (V4-162) : la personne lance, ou le MJ répond pour elle avec le dé de la table (V4-159).
- Vérifier `docs/SCHEMA.md` (§ `save_requests`) : si la demande ne sait pas dire « concentration », s'arrêter et montrer la migration à l'auteur.

**Critères d'acceptation**
- [x] Le MJ touche un PJ concentré pour 24 dégâts : une sauvegarde de Constitution DD 12 lui est demandée.
- [x] Un raté rompt la concentration et retire les effets qu'elle tenait ; une réussite la garde.
- [x] Un PJ tombé à 0 PV perd sa concentration sans jet.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-162.

**Ce qui a été fait** (12 décembre 2026, partie serveur).

- Sans migration : la demande porte déjà un effet libre validé par Zod ; `zSaveRequestEffect` gagne `concentration: { label }` (ce que le PJ tient).
- Noyau : `demandeDeConcentration` (`src/core/rules/saveRequest.ts`) fige la demande, Constitution au DD de `concentrationSaveDc` (10 ou la moitié des dégâts, au plus 30), l'avantage de la fiche (`concentrationAdvantage`) en `roll_mode`. Tests d'abord (`demandeDeConcentration.test.ts`).
- Serveur : après un coup du MJ par l'outil de dés (`resolveTargetedRoll`), chaque PJ concentré qui perd des PV reçoit une demande par coup (`demandesDeConcentrationDesPj`), adressée à sa joueuse, donc ouverte des deux côtés (V4-162) ; tombé à 0 PV, la concentration tombe sans jet. À la réponse (`answerSaveRequest`), `concentrationApresReponse` rompt sur un raté par le point unique (`breakConcentration`), garde sur une réussite ; une concentration déjà changée entre-temps n'est pas touchée.
- Intégration : `concentrationALaTable.integration.test.ts` (3 tests, base réelle : demande au bon DD et ratée qui rompt, réussite saisie par le MJ qui garde, 0 PV sans demande).
- Complété le 12 décembre (choix de l'auteur : compléter avant de fusionner). La demande part du cœur des dégâts (`applyResolvedEffects`) pour tout geste de la table : l'outil de dés, un sort ou une capacité de monstre, une zone, le début d'un tour, une sauvegarde ratée à laquelle le MJ répond. Quand la joueuse répond elle-même à une sauvegarde qui la blesse, la demande s'écrit par un changement signé (genre `save_request`, ADR 0099), sans migration. Le solo et l'attaque d'opportunité gardent leur jet lancé par le serveur. Deux tests de plus contre la vraie base (le souffle raté par la joueuse, puis par le MJ).
