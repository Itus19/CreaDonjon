# ☑ V3.2-8 — Le moteur règle un échange · `M` · sans modèle IA — **fait (Opus)**

Thème : [04-commerce](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Le noyau d'abord, testé d'abord.** `src/core/rules/trade.ts` : un échange porte une contrepartie, ce que la personne donne et ce qu'elle reçoit. Chaque ligne est des pièces (dans le système monétaire du monde, `currency.ts`), un objet de l'inventaire (identifiant, quantité) ou un service (qui ne s'inscrit pas dans l'inventaire). Une fonction pure `settleTrade(inventory, trade, system)` rend soit `{ status: "settled", inventory }`, soit `{ status: "short", missing }`.

**Rendre la monnaie** : payer 5 pa avec une po rend 5 pa ; la conversion réutilise `applyCurrencyDelta`, sans réécrire l'arithmétique des pièces.

**L'écriture** passe par le même chemin que `changeCurrency` (`inventoryActions.ts`) : une révision du bloc `inventory`, jamais une mise à jour en place (règle absolue 17). Un échange court n'écrit rien.

**Annulable comme un tour** : `undo_before` (`turnIntent.ts`) garde aujourd'hui l'état d'exécution et la scène ; il gagne l'inventaire de la personne qui joue, et `turnUndo.ts` le restaure.

**Livré** : `settleTrade` (`src/core/rules/trade.ts`) ; `applyTrade`, `readInventorySnapshot` et `restoreInventory` (`src/server/services/inventoryActions.ts`) ; `undo_before.inventory` relevé par `journalTurn` (une lecture ciblée de plus par tour, `docs/QUOTAS.md`) et remis par `undoLastSoloTurn`. Un objet reçu rejoint la pile du même objet, sauf si elle est équipée ou harmonisée. Rien ne déclenche encore un échange depuis le solo : c'est V3.2-10.

**Critères d'acceptation**
- [x] Tests du noyau : achat exact, achat avec monnaie rendue, vente, échange objet contre objet, échange court (pièces, objet absent, quantité insuffisante), partie d'une pile (`trade.test.ts`, 12 tests).
- [x] Un échange réglé crée une révision de l'inventaire ; un échange court n'en crée aucune (`inventoryTrade.integration.test.ts`, à lancer avec `.env.local`).
- [x] Annuler le tour restitue pièces et objets (`turnUndo.test.ts` pour la lecture du relevé, `inventoryTrade.integration.test.ts` pour la restauration).
