# ☑ V3.2-128 — Le récit lit le plan · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le contexte de narration reçoit les repères et les sorties de la pièce, et où sont les présents, encadrés comme donnée (règle 10).
- Un objet ou une sortie que la narration invente et que le plan n'a pas est refusé, ou posé s'il trouve une place (`narratedItem.ts`, ADR 0104 §2).

**Critères d'acceptation**
- [ ] *(à vérifier par l'auteur, avec LM Studio)* Avec le modèle local, la narration ne cite aucune porte absente du plan sur dix tours de test.

**Dépend de.** V3.2-125.

**Fait (6 décembre).** Noyau `src/core/ai/planDuRecit.ts` : `planPourLeRecit` (les repères, les sorties avec leur destination quand le personnage la connaît, la place du personnage et des présents, « près du comptoir, à 3 m ») et `jugerDetailDeLaPiece`. Le contexte du tour (`turnContext.ts`) le reçoit dans la balise `plan-de-la-piece`, avec `PLAN_INSTRUCTION` hors balise ; le plan est tiré des blocs que le contexte lisait déjà (« Plans des pièces » ajouté à la même requête). La narration signale un détail par `room_feature` (`exit` ou `object`) ; `detailsDeLaPiece.ts` le juge : une sortie qui nomme un côté ou une pièce absents du plan est refusée, un passage dérobé ou un escalier aussi (seul le wiki en crée), avec une ligne `ai_proposals` `rejected` ; un petit objet absent (pas une arme) est posé, un demi-mètre de côté, près du personnage, dans le bloc « Plans des pièces » (créé s'il manque), avec une ligne `update_block` appliquée d'office (ADR 0114). Rien n'est jugé quand la narration change de lieu ou de pièce. **Limite** : un refus ne réécrit pas la narration déjà montrée ; il empêche le détail de devenir vrai. **Coût** : aucune lecture de plus pour le contexte ; un détail signalé relit la scène et les blocs du lieu, puis écrit un refus, ou la retouche et sa ligne.

