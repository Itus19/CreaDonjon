# ☑ V3.2-66 — ADR : le moteur ouvre un combat en solo · `M` · sans modèle IA · Modèle conseillé : Opus — **ADR 0121 accepté le 27 novembre ; ouverture codée, reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Qui entre, de quel côté, contre qui : décidé par le moteur d'après les relations, le rôle et le courage ; l'IA raconte. Initiative par `rollInitiativeCheck` (cible de modificateur `initiative`, fil « Rendre jouables les 7 règles partielles »).

**Vu à la partie test du 27 novembre** : trois attaques contre Mabelle, aucune n'a touché ni raté. Hors combat, `loadTargets` donne `ac: null` à un présent ; sans CA, pas de verdict ni de dégâts.

**ADR 0121.** Une attaque contre un présent ouvre le combat d'office (choix de l'auteur) ; une attaque surprise suit la règle 2024 (désavantage à l'initiative de qui est surpris). Un PNJ n'en ouvre un que par une proposition validée. Les camps sortent d'une fonction pure `campsDuCombat` (amitié et dette à la bande « fort », garde contre l'agresseur, courage et archétype pour qui reste hors du combat), recalculée à chaque fin de round. Participants par `addEntityParticipant`, surprise au désavantage.

**Critères d'acceptation**
- [x] Tests du noyau (`src/core/rules/combatCamps.test.ts`) : `campsDuCombat` range la cible et ses proches d'un côté, l'agresseur et les siens de l'autre ; un garde rejoint le défenseur ; un enfant reste hors du combat ; un présent loin n'entre pas au premier round.
- [ ] Une attaque contre un présent crée le combat, ses participants avec CA et PV, et pose `activeCombatId` ; l'attaque touche ou rate contre la CA de la fiche allégée. *(codé, reste à vérifier à l'écran)*

**Fait.** `ouvrirCombatSolo` (`src/server/services/soloCombatOpening.ts`) : appelé par `proposeIntentRequest` quand l'attaque vise un présent de la scène, hors combat, par un administrateur du monde (la personne qui joue en solo). Trois lectures groupées (attitudes envers l'agresseur et la cible, tempéraments), les camps, la surprise (`surprisDuCombat`, désavantage à l'initiative), les participants (`addEntityParticipant`), toutes les initiatives lancées par le serveur, le combat en cours et `activeCombatId`. La CA de la cible devient le DD de l'attaque ; le fait « Le combat commence : … Pris par surprise : … » passe en tête des faits du jet, pour le récit. `initiativeForParticipant` lit désormais la Dextérité du `statblock` d'un PNJ sans fiche de personnage (avant : 0, à la table du MJ aussi). « Annuler ce tour » retire le combat ouvert par l'attaque (`combat_opened_id`, `turnUndo.ts`).

**Reste.** L'initiative du personnage est lancée par le serveur en attendant sa pastille (V3.2-68) ; une demande d'attaque abandonnée avant le jet laisse le combat ouvert ; un agresseur caché n'est pas encore lu (surprise « tous ») ; les PNJ jouent leur tour avec la tactique fixe (V3.2-73). Le combat se clôt seul depuis V3.2-74.

**Remise à jour du 29 novembre.** L'ADR est accepté et l'ouverture est codée : ticket terminé. L'initiative du personnage part avec V3.2-68 ; la demande d'attaque abandonnée et l'agresseur caché suivent le chantier du combat à l'écran (V3.2-67, 68).

**Restes codés le 6 décembre.** *La demande abandonnée* : une demande qui avait ouvert un combat sans qu'aucun dé ne roule (le jet d'initiative de V3.2-68, ou l'ancienne attaque d'ouverture), remplacée par un autre geste ou jouée « sans jet », retire ce combat et la scène l'oublie (`retirerCombatNonEngage`) ; le journal le dit. Le retrait passe avant toute nouvelle ouverture, qu'un combat fantôme bloquait. Un combat déjà engagé (initiative lancée) n'est jamais retiré ainsi. *L'agresseur caché* : `agresseurCache` (noyau, testé) lit l'état Caché ou Invisible du personnage (clé ou nom français), ou une Discrétion réussie à son dernier geste encore vivant ; caché, il surprend tout le camp d'en face, et le fait d'ouverture le dit (« frappant depuis sa cachette »). Coût : deux lectures de plus à l'ouverture d'un combat, aucune par tour.
