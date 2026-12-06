# ☑ V3.2-11 — Le PNJ sait ce que tu as et ce que tu dois · `S` · **avec modèle IA** — **fait (Opus), à vérifier avec le fournisseur**

Thème : [04-commerce](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Trois blocs de plus dans le contexte du tour** (`buildTurnContext`) : la bourse en clair (« 12 pa, 3 pc », composée par le serveur, hors balise comme les faits), la carte du lieu (« Bière : 4 pc », encadrée) et l'ardoise du lieu (« « Bière », 4 pc, due à Mabelle », encadrée). Le fait d'un manque (V3.2-10) y arrive comme tout autre fait.

**L'ardoise** est tenue par le moteur dans `scene_states.state` (`SceneState.tabs`, facultatif, aucune migration ni changement de `__v`), indexée par lieu et par créancier pour survivre au changement de scène. Elle se remplit par « Mettre sur l'ardoise » sur la carte d'un achat consommé sur place, et se vide par « je règle l'ardoise » (ou « je paie ma note »), réglé par le moteur au total relu dans la scène. Annuler le tour la restaure avec la scène.

**Une consigne** hors balise (`MONEY_INSTRUCTION`) : un PNJ qui a servi quelque chose d'impayé peut le réclamer ; il ne fixe jamais un prix lui-même et cite ceux du contexte. Ce qu'il propose (rabais, troc) reste de la narration : rien n'est appliqué sans un nouvel échange réglé par le moteur.

**Livré** : `src/core/rules/tab.ts` (6 tests), direction `settle` dans `interpretTrade` (4 tests), `onTab` et `settle` dans `executeTrade`, `resolveMoney` dans `buildSoloTurnContext` (une lecture groupée de plus par tour narré : inventaire du personnage et carte du lieu), consigne et encadrement testés (`turnContext.test.ts`). Planche `Solo` §echange. Un objet de règle ne va pas sur l'ardoise : seul ce qui se consomme sur place.

**Critères d'acceptation**
- [ ] Après une bière mise sur l'ardoise, le PNJ la réclame dans les trois tours suivants (vérifié avec le fournisseur choisi). **À jouer par l'auteur** : ce conteneur n'a ni base ni modèle.
- [ ] Après un achat court, le PNJ réagit au manque sans inventer de nouveau prix. **À jouer par l'auteur**, même raison.
- [x] Aucun appel d'IA de plus ; `ai_usage_log` inchangé (le contexte grossit, le nombre d'appels ne bouge pas).

---

**Plus tard, hors de ces tickets** : marchander avec un jet de Persuasion (le moteur fixe le rabais par palier de réussite), et des PNJ qui achètent ou refusent selon leur bourse.
