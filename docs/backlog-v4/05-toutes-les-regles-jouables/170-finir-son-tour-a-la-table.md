# ☐ V4-170 — Finir son tour depuis son téléphone, à la table · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] À son tour, une joueuse finit son tour ; hors de son tour, la route refuse (test).
- [ ] Elle ne peut pas faire reculer le tour ni finir celui d'une autre créature.
- [ ] Le MJ peut couper le droit ; le bouton disparaît sans décaler la capsule.
- [ ] Les déclencheurs de début de tour du suivant se jouent comme quand le MJ clique.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-163.

**Ce qui a été fait** (à remplir à la clôture).
