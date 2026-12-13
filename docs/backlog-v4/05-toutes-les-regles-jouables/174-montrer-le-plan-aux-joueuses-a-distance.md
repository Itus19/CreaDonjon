# ☑ V4-174 — Montrer le plan aux joueuses à distance : un interrupteur du MJ, repliable par chaque joueuse · `M` · sans modèle IA · Modèle conseillé : Sonnet (réglage : Opus)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de V4-165 (12 décembre 2026) : le critère « une joueuse à distance voit le plan si le MJ l'a montré » est resté ouvert, parce que ce réglage (cité « AD-E8 » dans le ticket) n'existe ni dans le code ni dans les docs. Décision de l'auteur du 23 novembre 2026 (jeu à distance) : un interrupteur du MJ rend le plan disponible, puis chaque joueuse peut le replier de son côté.

**À faire.**
- Esquisses d'abord (règle de l'auteur pour tout ticket d'écran) : où se place l'interrupteur dans la vue Bataille du MJ, et comment la joueuse replie le plan sur téléphone et sur grand écran. Attendre son choix avant de coder l'écran.
- Le réglage : un interrupteur du MJ par partie à distance, désactivé par défaut. Où il vit (réglage de table existant, comme `table_settings.player_can_edit`, ou colonne de la partie) est la décision de conception du ticket ; si cela demande une migration, la montrer en SQL complet à l'auteur avant de la coder (règle 14) et la RLS suit le patron existant.
- La vue filtrée des joueuses (`combat_player_view`, règle 5) ne rend pas les positions tant que le plan n'est pas montré ; le serveur, pas l'écran, tient la barrière.
- Côté joueuse (`EcranDeCombatJoueuse`, V4-163 / V4-165) : plan présent si montré ; le repli est un choix local, retenu sur l'appareil.
- À la table (même écran), le plan reste toujours visible : le réglage ne vaut que pour le jeu à distance.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Interrupteur coupé : une joueuse à distance ne reçoit aucune position (testé côté serveur).
- [x] Interrupteur allumé : elle voit le plan, et peut le replier ; son choix est retenu sur son appareil.
- [x] À la table, rien ne change.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-165.

**Ce qui a été fait** (12 décembre 2026, esquisses A1 + B1 choisies par l'auteur).
- Réglage `table_settings.remote_plan_shown` (coupé par défaut, aucune migration) ; `planVisibleAuxJoueuses` : caché seulement quand la partie est « à distance » et que le MJ n'a pas montré le plan. En « les deux » et à la table, le plan reste visible.
- Barrière serveur (règle 5) : `getPlayerCombatView` retire les positions, `lireZonesDuPlan` rend aucune zone, tant que le plan est caché.
- Route `PUT /api/campaigns/{id}/plan-aux-joueuses` (MJ seul) : écrit le réglage et touche le combat en cours pour que les joueuses relisent leur vue.
- Interrupteur « Montrer le plan aux joueuses » dans la barre au-dessus du plan de la vue Bataille du MJ à distance ; bouton « Plan ▾ / ▴ » chez la joueuse, repli retenu sur l'appareil.
- Complété sur demande de l'auteur : l'interrupteur est aussi au-dessus de la liste du MJ sur petit écran ; plan caché, une joueuse ne peut plus poser son jeton (`deplacerJetonSurLePlan` refuse, 403).
- Limite : pas de test avec deux vrais comptes.
