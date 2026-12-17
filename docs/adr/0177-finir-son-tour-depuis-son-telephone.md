# ADR 0177 — Finir son tour depuis son téléphone : une demande en base, passée par l'écran du MJ

**Statut** : proposée · **Date** : 17 décembre 2026 · **Ticket** : V4-170

## Contexte

À la table, seul le MJ fait passer le tour (`POST …/combats/[id]/turn`, `advanceCombatTurnWithPcStart`). `combats` et `combat_participants` ne s'écrivent que par l'administrateur du monde (règle 3), et la bascule écrit bien plus que le tour : budgets, zones qui durent, poisons, Régénération, conduite imposée, journal, chacun avec le client du MJ (`callerIsGm: true`). Une joueuse ne peut rien de cela avec son propre client, et le client service-role reste confiné à `publicShare.ts` (règle 2).

## Options

A. Une fonction SQL qui fait la bascule elle-même : il faudrait réécrire en SQL l'ordre du tour, les tours sautés, les seconds tours du Voleur et tous les déclencheurs, une copie qui divergerait. B. Une fonction SQL qui avance seulement `turn_index`, puis le serveur joue la suite avec le client de la joueuse : la RLS refuserait la moitié des écritures, en silence (chaque étape avale ses pannes pour ne pas perdre la bascule). C. Une fonction SQL étroite qui **dépose une demande** sur la ligne du combat ; l'écran de bataille du MJ, déjà abonné en temps réel à `combats`, la voit et fait passer le tour par la route du MJ.

## Décision

C. `public.end_own_turn(p_participant, p_round, p_turn_index)` (`security definer`, `search_path` fixé) n'écrit que `combats.turn_end_request = { participant, round, turn_index, user_id, at }`, et seulement si : l'appelant pilote cette ligne (son PJ, ou une créature qu'il contrôle), le combat est `running` au round et au tour donnés, et le réglage de table `player_can_end_turn` n'est pas coupé. Elle ne connaît que « suivant » : il n'existe aucun moyen de demander « précédent ».

L'écran du MJ appelle `POST …/turn/demande` ; le serveur relit le combat, vérifie que la ligne demandée est bien celle dont c'est le tour (`orderParticipants`, la seule source de l'ordre), efface la demande par une mise à jour conditionnelle (deux onglets du MJ ne passent pas deux tours), puis appelle `advanceCombatTurnWithPcStart` : les déclencheurs se jouent exactement comme au clic du MJ. Une demande périmée (le tour a bougé) est effacée sans rien faire ; toute bascule du MJ efface la demande.

## Conséquences

Il faut l'écran de bataille du MJ ouvert : sinon la demande attend, visible (« Fin demandée… »), et passe dès qu'il s'ouvre. La demande n'est qu'un drapeau d'accès, jamais une valeur de jeu (règle 16). Le solo n'est pas concerné (la joueuse y est son propre MJ).
