# ☑ V4-170 — Finir son tour depuis son téléphone, à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de la revue de V4-163 (12 décembre 2026) : l'écran de combat des joueuses n'a pas de « Finir mon tour », la route `…/combats/<id>/turn` étant réservée au MJ. L'auteur a demandé de compléter ce manque.

**Pourquoi c'est de la sécurité.** `combats` et `combat_participants` ne s'écrivent que par l'administrateur (RLS, règle 3). Une joueuse ne peut donc pas faire avancer le tour avec son propre client ; ouvrir la route `turn` telle quelle ne suffirait pas. Il faut une fonction SQL `security definer` étroite (même patron que `public.set_own_position`), ou un autre chemin décidé ici.

**À faire (à concevoir par Opus, ADR de dix lignes avant le code).**
- Une fonction (ex. `public.end_own_turn(p_combat uuid)`) qui n'accepte que : appelant membre du monde, combat `running`, participant courant piloté par l'appelant (son PJ ou une créature qu'elle pilote), direction « suivant » seulement. Jamais « précédent ».
- Réutiliser la logique de fin et de début de tour existante (`advanceCombatTurnWithPcStart`, journal, déclencheurs de début de tour) : ne pas la dupliquer côté SQL ; le choix (fonction SQL qui pose un drapeau lu par le serveur, ou service qui avance le tour après vérification) est la décision à prendre.
- Un réglage de table pour que le MJ puisse l'interdire (dans l'outil Règles actives, comme `player_can_edit`).
- Écran : le bouton « Finir mon tour » du volet joueuse (`VoletDeCombat`, prop `onFinir`), visible seulement à son tour et si le réglage l'autorise.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] À son tour, une joueuse finit son tour ; hors de son tour, la route refuse (test).
- [x] Elle ne peut pas faire reculer le tour ni finir celui d'une autre créature.
- [x] Le MJ peut couper le droit ; le bouton disparaît sans décaler la capsule.
- [x] Les déclencheurs de début de tour du suivant se jouent comme quand le MJ clique.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-163.

**Ce qui a été fait** (17 décembre 2026, ADR 0177, migration `20261217180000_finir_son_tour`).
- Décision (ADR 0177) : `public.end_own_turn` ne fait que **déposer une demande** sur `combats.turn_end_request` (sa ligne — son PJ ou une créature qu'elle contrôle —, combat en cours au round et au tour vus, réglage non coupé) ; l'écran de bataille du MJ la voit par le temps réel et la passe par `POST …/turn/demande`, qui juge avec `orderParticipants`, la prend d'une écriture conditionnelle (un seul onglet) et appelle `advanceCombatTurnWithPcStart` : déclencheurs, zones, poisons et journal comme au clic du MJ. Rien n'est recopié en SQL. Un déclencheur efface la demande à toute bascule (Annuler compris).
- Réglage `player_can_end_turn` (défaut permis) dans Règles actives ; « Par défaut » le remet.
- Écran (esquisse A) : « Finir mon tour » à côté du nom dans le bandeau du volet, même fenêtre de confirmation qu'au MJ s'il reste quelque chose, puis « Fin demandée… » à la même place ; absent hors de son tour ou droit coupé.
- Tests : `finDeTour.test.ts` (cœur), `finDeTourJoueuse.test.ts` (service, base simulée), `finDeTourJoueuse.integration.test.ts` (RLS et fonction sur la vraie base, à lancer une fois la migration appliquée).
- Limites : l'écran de bataille du MJ doit être ouvert pour que le tour passe (sinon la demande attend et passe à l'ouverture) ; le bouton n'est posé que sur la ligne du PJ (une créature pilotée passe par la base mais n'a pas encore de bouton) ; la planche du catalogue (`OutilsMJ.dc.html`, sections `ecran-de-bataille` et `regles-actives`) reste à mettre à jour après la PR 395, qui touche ce fichier.
