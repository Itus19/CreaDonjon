# ☑ V3.2-146 — L'histoire du monde : figures, maisons et trahisons (couches 2 et 3) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Demande de l'auteur (5 décembre), pour débloquer V3.2-115. Spec : `specs/generation-du-monde.md` §9.2.

- **Couche 2, les figures** : chaque État a ses maisons ; chaque règne a un souverain nommé, d'une maison. La succession va d'ordinaire à un descendant de la même maison.
- **Couche 3, les conséquences en chaîne** : une succession peut être une usurpation (une autre maison prend le trône) ; la maison déchue part en exil dans une ville voisine, et sa lignée y vit encore au présent. Une guerre perdue peut aussi coûter le trône.
- Fonction pure, à graine fixe, à la suite de la couche 1 ; mêmes plafonds.
- La frise reçoit les souverains nommés, les usurpations et les exils, réservés au MJ, avec des identifiants stables que le moteur relit (`history:usurpation:…`, `history:exile:…`).
- L'explication après coup par l'IA reste pour plus tard : la couche ne crée que des faits.

**Critères d'acceptation**
- [x] Tests : même monde, même graine, même histoire ; une usurpation est suivie de l'exil de la maison déchue ; la maison au pouvoir au présent est celle du dernier souverain (`lineages.test.ts`, `timeline.test.ts`).

**Fait (5 décembre).** `src/core/worldgen/history/lineages.ts`, appelé par `simulateHistory` (la chronique porte `lineages`) ; la frise reçoit les maisons, les souverains nommés, les usurpations et les exils (`specs/generation-du-monde.md` §9.2 ter). `npm run apercu:histoire` les montre.

**Limite.** Seuls les mondes créés après ce ticket (nouvelle carte importée, nouveau monde généré) ont ces entrées ; la frise d'un monde déjà créé ne change pas.
